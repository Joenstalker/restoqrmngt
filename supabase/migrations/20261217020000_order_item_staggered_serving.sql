begin;

alter table public.order_items
  add column if not exists serve_timing text not null default 'now'
    check (serve_timing in ('now', 'later')),
  add column if not exists item_status public.order_status not null default 'pending';

update public.order_items as oi
   set item_status = o.status
  from public.orders as o
 where oi.order_id = o.id;

grant select (serve_timing, item_status) on public.order_items to authenticated;

create or replace function public.order_status_rank(p_status public.order_status)
returns integer
language sql
immutable
as $$
  select case p_status
    when 'pending' then 1
    when 'accepted' then 2
    when 'preparing' then 3
    when 'ready' then 4
    when 'served' then 5
    when 'completed' then 6
  end;
$$;

create or replace function public.create_guest_order(
  p_session_id uuid,
  p_client_submission_id uuid,
  p_items jsonb,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_session public.dining_sessions%rowtype;
  v_existing_order_id uuid;
  v_order_id uuid;
  v_elem jsonb;
  v_menu_item_id uuid;
  v_quantity integer;
  v_serve_timing text;
  v_item_name text;
  v_item_price numeric(10, 2);
  v_clean_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_inserted_count integer := 0;
  v_has_orders boolean := false;
begin
  if v_user_id is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Select at least one menu item'
      using errcode = '22023';
  end if;

  if v_clean_notes is not null and char_length(v_clean_notes) > 300 then
    raise exception 'Order notes must be 300 characters or fewer'
      using errcode = '22023';
  end if;

  select s.*
    into v_session
    from public.dining_sessions as s
    where s.id = p_session_id
    for update;

  if not found then
    raise exception 'Dining session not found'
      using errcode = 'P0002';
  end if;

  if v_session.status <> 'active' then
    raise exception 'This dining session is no longer accepting orders'
      using errcode = 'P0001';
  end if;

  select exists (
    select 1
    from public.orders as o
    where o.dining_session_id = p_session_id
  ) into v_has_orders;

  if not v_has_orders
     and v_session.idle_expires_at is not null
     and v_session.idle_expires_at < now() then
    update public.dining_sessions
       set status = 'closed',
           closed_at = now()
     where id = v_session.id;

    update public.dining_session_members
       set revoked_at = coalesce(revoked_at, now())
     where session_id = v_session.id
       and revoked_at is null;

    update public.restaurant_tables
       set status = 'available'
     where id = v_session.table_id;

    raise exception 'Your table QR session expired due to inactivity. Please scan the table QR again.'
      using errcode = 'P0001';
  end if;

  if not public.is_active_session_member(p_session_id) then
    raise exception 'Active table session membership required'
      using errcode = '42501';
  end if;

  select o.id
    into v_existing_order_id
    from public.orders as o
    where o.dining_session_id = p_session_id
      and o.client_submission_id = p_client_submission_id;

  if found then
    return v_existing_order_id;
  end if;

  insert into public.orders (
    dining_session_id,
    submitted_by_auth_user_id,
    status,
    client_submission_id,
    notes
  )
  values (
    p_session_id,
    v_user_id,
    'pending',
    p_client_submission_id,
    v_clean_notes
  )
  returning id into v_order_id;

  update public.dining_sessions
     set idle_expires_at = null
   where id = p_session_id
     and idle_expires_at is not null;

  for v_elem in select * from jsonb_array_elements(p_items)
  loop
    v_menu_item_id := (v_elem ->> 'menu_item_id')::uuid;
    v_quantity := (v_elem ->> 'quantity')::integer;
    v_serve_timing := case
      when coalesce(v_elem ->> 'serve_timing', 'now') = 'later' then 'later'
      else 'now'
    end;

    if v_menu_item_id is null or v_quantity is null or v_quantity <= 0 or v_quantity > 99 then
      raise exception 'Invalid menu item or quantity'
        using errcode = '22023';
    end if;

    select m.name, m.price
      into v_item_name, v_item_price
      from public.menu_items as m
      where m.id = v_menu_item_id
        and m.is_active = true
        and m.is_available = true;

    if not found then
      raise exception 'One or more selected items are unavailable'
        using errcode = 'P0001';
    end if;

    insert into public.order_items (
      order_id,
      menu_item_id,
      item_name_snapshot,
      unit_price_snapshot,
      quantity,
      line_subtotal,
      serve_timing,
      item_status
    )
    values (
      v_order_id,
      v_menu_item_id,
      v_item_name,
      v_item_price,
      v_quantity,
      round(v_item_price * v_quantity, 2),
      v_serve_timing,
      'pending'
    );

    v_inserted_count := v_inserted_count + 1;
  end loop;

  if v_inserted_count = 0 then
    raise exception 'Select at least one menu item'
      using errcode = '22023';
  end if;

  return v_order_id;
end;
$$;

create or replace function public.sync_order_status_and_release(p_order_id uuid)
returns public.order_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
  v_min_status public.order_status;
  v_has_open_orders boolean := false;
  v_table_id uuid;
begin
  select o.dining_session_id
    into v_session_id
    from public.orders as o
    where o.id = p_order_id
    for update;

  select oi.item_status
    into v_min_status
    from public.order_items as oi
    where oi.order_id = p_order_id
    order by public.order_status_rank(oi.item_status) asc
    limit 1;

  if v_min_status is null then
    return 'pending';
  end if;

  update public.orders
     set status = v_min_status
   where id = p_order_id
     and status is distinct from v_min_status;

  if v_min_status = 'completed' then
    select exists (
      select 1
      from public.orders as other
      where other.dining_session_id = v_session_id
        and other.status <> 'completed'
    )
    into v_has_open_orders;

    if not v_has_open_orders then
      select s.table_id
        into v_table_id
        from public.dining_sessions as s
        where s.id = v_session_id
        for update;

      update public.dining_sessions
         set status = 'closed',
             closed_at = coalesce(closed_at, now())
       where id = v_session_id
         and status = 'active';

      update public.dining_session_members
         set revoked_at = coalesce(revoked_at, now())
       where session_id = v_session_id
         and revoked_at is null;

      update public.session_access_tokens
         set revoked_at = coalesce(revoked_at, now())
       where session_id = v_session_id
         and revoked_at is null;

      if v_table_id is not null then
        update public.restaurant_tables
           set status = 'available'
         where id = v_table_id;
      end if;
    end if;
  end if;

  return v_min_status;
end;
$$;

create or replace function public.update_order_item_status(
  p_order_item_id uuid,
  p_next_status public.order_status
)
returns public.order_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.order_items%rowtype;
  v_required_permission text;
begin
  select oi.*
    into v_item
    from public.order_items as oi
    where oi.id = p_order_item_id
    for update;

  if not found then
    raise exception 'Order item not found'
      using errcode = 'P0002';
  end if;

  if v_item.item_status = 'pending' and p_next_status = 'accepted' then
    v_required_permission := 'order_confirm';
  elsif v_item.item_status = 'accepted' and p_next_status = 'preparing' then
    v_required_permission := 'order_prepare';
  elsif v_item.item_status = 'preparing' and p_next_status = 'ready' then
    v_required_permission := 'order_ready';
  elsif v_item.item_status = 'ready' and p_next_status = 'served' then
    v_required_permission := 'order_serve';
  elsif v_item.item_status = 'served' and p_next_status = 'completed' then
    v_required_permission := 'order_complete';
  else
    raise exception 'Dish was already updated or transition is not allowed'
      using errcode = 'P0001';
  end if;

  if not public.has_permission(v_required_permission) then
    raise exception 'You do not have permission for this order stage'
      using errcode = '42501';
  end if;

  update public.order_items
     set item_status = p_next_status
   where id = p_order_item_id;

  return public.sync_order_status_and_release(v_item.order_id);
end;
$$;

create or replace function public.update_order_status(
  p_order_id uuid,
  p_next_status public.order_status
)
returns public.order_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_required_permission text;
begin
  select o.*
    into v_order
    from public.orders as o
    where o.id = p_order_id
    for update;

  if not found then
    raise exception 'Order not found'
      using errcode = 'P0002';
  end if;

  if v_order.status = 'pending' and p_next_status = 'accepted' then
    v_required_permission := 'order_confirm';
  elsif v_order.status = 'accepted' and p_next_status = 'preparing' then
    v_required_permission := 'order_prepare';
  elsif v_order.status = 'preparing' and p_next_status = 'ready' then
    v_required_permission := 'order_ready';
  elsif v_order.status = 'ready' and p_next_status = 'served' then
    v_required_permission := 'order_serve';
  elsif v_order.status = 'served' and p_next_status = 'completed' then
    v_required_permission := 'order_complete';
  else
    raise exception 'Order was already updated or transition is not allowed'
      using errcode = 'P0001';
  end if;

  if not public.has_permission(v_required_permission) then
    raise exception 'You do not have permission for this order stage'
      using errcode = '42501';
  end if;

  update public.order_items
     set item_status = p_next_status
   where order_id = p_order_id
     and public.order_status_rank(item_status) < public.order_status_rank(p_next_status);

  return public.sync_order_status_and_release(p_order_id);
end;
$$;

revoke all on function public.order_status_rank(public.order_status)
  from public, anon, authenticated;
revoke all on function public.sync_order_status_and_release(uuid)
  from public, anon, authenticated;
revoke all on function public.update_order_item_status(uuid, public.order_status)
  from public, anon, authenticated;

grant execute on function public.update_order_item_status(uuid, public.order_status)
  to authenticated;

commit;
