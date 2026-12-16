begin;

alter table public.orders
  add column if not exists order_ref text;

update public.orders
   set order_ref = 'ORD-' || upper(substr(replace(id::text, '-', ''), 1, 6))
 where order_ref is null;

alter table public.orders
  alter column order_ref set not null;

create unique index if not exists orders_order_ref_key
  on public.orders (order_ref);

grant select (order_ref) on public.orders to authenticated;

create or replace function public.generate_order_ref()
returns text
language sql
volatile
as $$
  select 'ORD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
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
  v_order_ref text;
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

  v_order_ref := public.generate_order_ref();

  insert into public.orders (
    dining_session_id,
    submitted_by_auth_user_id,
    status,
    client_submission_id,
    notes,
    order_ref
  )
  values (
    p_session_id,
    v_user_id,
    'pending',
    p_client_submission_id,
    v_clean_notes,
    v_order_ref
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

create or replace function public.cancel_guest_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_table_number text;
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

  if not public.is_active_session_member(v_order.dining_session_id) then
    raise exception 'Active table session membership required'
      using errcode = '42501';
  end if;

  if v_order.status <> 'pending' then
    raise exception 'This order was already confirmed by reception and cannot be cancelled'
      using errcode = 'P0001';
  end if;

  select t.table_number
    into v_table_number
    from public.dining_sessions as s
    join public.restaurant_tables as t on t.id = s.table_id
   where s.id = v_order.dining_session_id;

  delete from public.orders
   where id = p_order_id;

  insert into public.audit_events (
    actor_user_id,
    actor_name,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    (select auth.uid()),
    'Guest device',
    'order.cancelled',
    'order',
    p_order_id::text,
    coalesce(v_table_number, 'Table') || ' cancelled pending order ' || v_order.order_ref
  );
end;
$$;

revoke all on function public.generate_order_ref()
  from public, anon, authenticated;
revoke all on function public.cancel_guest_order(uuid)
  from public, anon, authenticated;

grant execute on function public.cancel_guest_order(uuid) to authenticated;

commit;
