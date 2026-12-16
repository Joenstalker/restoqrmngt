begin;

alter table public.restaurant_settings
  add column if not exists qr_idle_expiry_minutes integer not null default 30
    check (qr_idle_expiry_minutes between 5 and 240);

grant select (qr_idle_expiry_minutes) on public.restaurant_settings to anon, authenticated;
grant update (qr_idle_expiry_minutes) on public.restaurant_settings to authenticated;

drop policy if exists "Permitted staff can update restaurant settings"
  on public.restaurant_settings;

create policy "Permitted staff can update restaurant settings"
on public.restaurant_settings
for update to authenticated
using (
  public.has_permission('manage_settings')
  or public.has_permission('manage_tables')
)
with check (
  public.has_permission('manage_settings')
  or public.has_permission('manage_tables')
);

alter table public.dining_sessions
  alter column assigned_by drop not null,
  add column if not exists idle_expires_at timestamptz;

grant select (idle_expires_at) on public.dining_sessions to authenticated;

create or replace function public.join_or_start_table_session(p_public_code uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_table public.restaurant_tables%rowtype;
  v_session public.dining_sessions%rowtype;
  v_expiry_minutes integer := 30;
  v_has_orders boolean := false;
  v_next_expiry timestamptz;
begin
  if v_user_id is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if exists (
    select 1
    from public.user_profiles as profile
    where profile.id = v_user_id
  ) then
    raise exception 'Staff accounts cannot join customer table sessions'
      using errcode = '42501';
  end if;

  select t.*
    into v_table
    from public.restaurant_tables as t
    where t.public_code = p_public_code
    for update;

  if not found then
    raise exception 'Table QR code not found'
      using errcode = 'P0002';
  end if;

  if v_table.status = 'cleaning' then
    raise exception 'This table is currently being cleaned'
      using errcode = 'P0001';
  end if;

  select coalesce(rs.qr_idle_expiry_minutes, 30)
    into v_expiry_minutes
    from public.restaurant_settings as rs
    where rs.id = 1;

  select s.*
    into v_session
    from public.dining_sessions as s
    where s.table_id = v_table.id
      and s.status = 'active'
    for update;

  if found then
    select exists (
      select 1
      from public.orders as o
      where o.dining_session_id = v_session.id
    )
    into v_has_orders;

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
       where id = v_table.id;

      v_table.status := 'available';
    else
      insert into public.dining_session_members (session_id, auth_user_id)
      values (v_session.id, v_user_id)
      on conflict (session_id, auth_user_id) do update
        set revoked_at = null,
            joined_at = now();

      return jsonb_build_object(
        'session_id', v_session.id,
        'table_number', v_table.table_number,
        'idle_expires_at', v_session.idle_expires_at
      );
    end if;
  end if;

  v_next_expiry := now() + make_interval(mins => v_expiry_minutes);

  insert into public.dining_sessions (
    table_id,
    status,
    assigned_by,
    idle_expires_at
  )
  values (
    v_table.id,
    'active',
    null,
    v_next_expiry
  )
  returning * into v_session;

  update public.restaurant_tables
     set status = 'occupied'
   where id = v_table.id;

  insert into public.dining_session_members (session_id, auth_user_id)
  values (v_session.id, v_user_id)
  on conflict (session_id, auth_user_id) do update
    set revoked_at = null,
        joined_at = now();

  return jsonb_build_object(
    'session_id', v_session.id,
    'table_number', v_table.table_number,
    'idle_expires_at', v_session.idle_expires_at
  );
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
      line_subtotal
    )
    values (
      v_order_id,
      v_menu_item_id,
      v_item_name,
      v_item_price,
      v_quantity,
      round(v_item_price * v_quantity, 2)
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
  v_current_status public.order_status;
  v_allowed boolean := false;
begin
  select o.status
    into v_current_status
    from public.orders as o
    where o.id = p_order_id
    for update;

  if not found then
    raise exception 'Order not found'
      using errcode = 'P0002';
  end if;

  if public.current_app_role() = 'admin' then
    v_allowed := true;
  elsif v_current_status = 'pending' and p_next_status = 'accepted' then
    v_allowed := public.has_permission('manage_tables');
  elsif v_current_status in ('accepted', 'preparing') and p_next_status in ('preparing', 'ready') then
    v_allowed := public.has_permission('view_kitchen');
  elsif v_current_status in ('ready', 'served') and p_next_status in ('served', 'completed') then
    v_allowed := public.has_permission('manage_tables') or public.has_permission('view_kitchen');
  end if;

  if not v_allowed then
    raise exception 'You do not have permission for this order transition'
      using errcode = '42501';
  end if;

  if not (
    (v_current_status = 'pending' and p_next_status = 'accepted')
    or (v_current_status = 'accepted' and p_next_status = 'preparing')
    or (v_current_status = 'preparing' and p_next_status = 'ready')
    or (v_current_status = 'ready' and p_next_status = 'served')
    or (v_current_status = 'served' and p_next_status = 'completed')
  ) then
    raise exception 'Order status transition is not allowed'
      using errcode = 'P0001';
  end if;

  update public.orders
     set status = p_next_status
   where id = p_order_id;

  return p_next_status;
end;
$$;

create or replace function public.release_table_session(p_table_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
begin
  if not (
    public.has_permission('manage_tables')
    or public.current_app_role() = 'admin'
  ) then
    raise exception 'Reception permission required'
      using errcode = '42501';
  end if;

  select s.id
    into v_session_id
    from public.dining_sessions as s
    where s.table_id = p_table_id
      and s.status = 'active'
    for update;

  if found then
    update public.dining_sessions
       set status = 'closed',
           closed_at = now()
     where id = v_session_id;

    update public.dining_session_members
       set revoked_at = coalesce(revoked_at, now())
     where session_id = v_session_id
       and revoked_at is null;

    update public.session_access_tokens
       set revoked_at = coalesce(revoked_at, now())
     where session_id = v_session_id
       and revoked_at is null;
  end if;

  update public.restaurant_tables
     set status = 'available'
   where id = p_table_id;
end;
$$;

revoke all on function public.join_or_start_table_session(uuid)
  from public, anon, authenticated;
revoke all on function public.release_table_session(uuid)
  from public, anon, authenticated;

grant execute on function public.join_or_start_table_session(uuid) to authenticated;
grant execute on function public.release_table_session(uuid) to authenticated;

commit;
