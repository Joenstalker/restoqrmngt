begin;

-- 1. Add explicit order_payment permission to default role permissions
create or replace function public.default_role_permissions(p_role public.app_role)
returns text[]
language sql
immutable
as $$
  select case p_role
    when 'admin' then array[
      'view_overview',
      'manage_staff',
      'manage_tables',
      'view_kitchen',
      'manage_menu',
      'manage_settings',
      'view_reports',
      'order_confirm',
      'order_cancel',
      'order_prepare',
      'order_ready',
      'order_serve',
      'order_payment',
      'order_complete'
    ]::text[]
    when 'staff' then array[
      'manage_tables',
      'view_kitchen',
      'order_confirm',
      'order_cancel',
      'order_serve',
      'order_payment',
      'order_complete'
    ]::text[]
    when 'kitchen' then array[
      'view_kitchen',
      'order_prepare',
      'order_ready'
    ]::text[]
  end;
$$;

-- Backfill existing admin and staff accounts so reception functions are enabled
update public.user_profiles
set permissions = (
  select coalesce(array_agg(distinct perm), '{}'::text[])
  from unnest(permissions || public.default_role_permissions(role)) as perm
)
where role in ('admin', 'staff');

-- 2. Include order_payment in RBAC management RPCs
create or replace function public.admin_set_user_permissions(
  p_target_id uuid,
  p_permissions text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allowed constant text[] := array[
    'view_overview',
    'manage_staff',
    'manage_tables',
    'view_kitchen',
    'manage_menu',
    'manage_settings',
    'view_reports',
    'order_confirm',
    'order_cancel',
    'order_prepare',
    'order_ready',
    'order_serve',
    'order_payment',
    'order_complete'
  ];
  v_clean text[];
begin
  if public.current_app_role() <> 'admin' then
    raise exception 'Administrator permission required'
      using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct perm), '{}'::text[])
    into v_clean
    from unnest(coalesce(p_permissions, '{}'::text[])) as perm
    where perm = any(v_allowed);

  update public.user_profiles
     set permissions = v_clean
   where id = p_target_id;

  if not found then
    raise exception 'Staff profile not found'
      using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.admin_grant_permission_to_all(
  p_permission text,
  p_enabled boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allowed constant text[] := array[
    'view_overview',
    'manage_staff',
    'manage_tables',
    'view_kitchen',
    'manage_menu',
    'manage_settings',
    'view_reports',
    'order_confirm',
    'order_cancel',
    'order_prepare',
    'order_ready',
    'order_serve',
    'order_payment',
    'order_complete'
  ];
begin
  if public.current_app_role() <> 'admin' then
    raise exception 'Administrator permission required'
      using errcode = '42501';
  end if;

  if not (p_permission = any(v_allowed)) then
    raise exception 'Invalid permission key'
      using errcode = '22023';
  end if;

  if p_enabled then
    update public.user_profiles
       set permissions = (
         select coalesce(array_agg(distinct p), '{}'::text[])
         from unnest(permissions || array[p_permission]) as p
       )
     where is_active = true;
  else
    update public.user_profiles
       set permissions = array_remove(permissions, p_permission)
     where is_active = true
       and role <> 'admin';
  end if;
end;
$$;

-- 3. Sync default permissions when an admin changes a user's role
create or replace function public.admin_update_user_profile(
  p_actor_id uuid,
  p_target_id uuid,
  p_role public.app_role default null,
  p_is_active boolean default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.user_profiles%rowtype;
  v_admin_count bigint;
  v_next_role public.app_role;
  v_next_active boolean;
  v_next_permissions text[];
begin
  perform pg_catalog.pg_advisory_xact_lock(617284, 1);

  if not exists (
    select 1
    from public.user_profiles as actor
    where actor.id = p_actor_id
      and actor.role = 'admin'
      and actor.is_active
  ) then
    raise exception 'Administrator permission required'
      using errcode = '42501';
  end if;

  select profile.*
    into v_target
    from public.user_profiles as profile
    where profile.id = p_target_id
    for update;

  if not found then
    raise exception 'Staff profile not found' using errcode = 'P0002';
  end if;

  v_next_role := coalesce(p_role, v_target.role);
  v_next_active := coalesce(p_is_active, v_target.is_active);

  if p_actor_id = p_target_id
     and (v_next_role <> v_target.role or not v_next_active) then
    raise exception 'Administrators cannot change their own role or deactivate themselves'
      using errcode = '42501';
  end if;

  if v_target.role = 'admin'
     and v_target.is_active
     and (v_next_role <> 'admin' or not v_next_active) then
    select count(*)
      into v_admin_count
      from public.user_profiles as profile
      where profile.role = 'admin'
        and profile.is_active;

    if v_admin_count <= 1 then
      raise exception 'At least one active administrator must remain'
        using errcode = '23514';
    end if;
  end if;

  if v_next_role <> v_target.role then
    v_next_permissions := public.default_role_permissions(v_next_role);
  else
    v_next_permissions := v_target.permissions;
  end if;

  update public.user_profiles
    set role = v_next_role,
        is_active = v_next_active,
        permissions = v_next_permissions
    where id = p_target_id;
end;
$$;

-- 4. Allow order_payment (or manage_tables / admin) to record session payment
create or replace function public.record_session_payment(
  p_session_id uuid,
  p_method public.payment_method,
  p_amount_received numeric,
  p_reference_number text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := (select auth.uid());
  v_actor_name text;
  v_session public.dining_sessions%rowtype;
  v_table_number text;
  v_order_refs text;
  v_subtotal numeric(10, 2) := 0;
  v_charge_type public.service_charge_type := 'none';
  v_charge_value numeric(10, 2) := 0;
  v_service_charge numeric(10, 2) := 0;
  v_total_due numeric(10, 2) := 0;
  v_change numeric(10, 2) := 0;
  v_payment_id uuid;
  v_clean_ref text := nullif(btrim(coalesce(p_reference_number, '')), '');
begin
  if not (
    public.has_permission('order_payment')
    or public.has_permission('manage_tables')
    or public.current_app_role() = 'admin'
  ) then
    raise exception 'Reception permission required to record payment'
      using errcode = '42501';
  end if;

  select p.full_name
    into v_actor_name
    from public.user_profiles as p
   where p.id = v_actor_id;

  select s.*
    into v_session
    from public.dining_sessions as s
   where s.id = p_session_id
   for update;

  if not found then
    raise exception 'Dining session not found'
      using errcode = 'P0002';
  end if;

  select t.table_number
    into v_table_number
    from public.restaurant_tables as t
   where t.id = v_session.table_id;

  select coalesce(sum(oi.line_subtotal), 0),
         string_agg(distinct o.order_ref, ', ' order by o.order_ref)
    into v_subtotal, v_order_refs
    from public.orders as o
    join public.order_items as oi on oi.order_id = o.id
   where o.dining_session_id = p_session_id
     and o.status <> 'cancelled';

  if v_subtotal <= 0 then
    raise exception 'Cannot record payment for an empty session'
      using errcode = 'P0001';
  end if;

  select rs.service_charge_type, rs.service_charge_value
    into v_charge_type, v_charge_value
    from public.restaurant_settings as rs
   where rs.id = 1;

  if v_charge_type = 'percentage' then
    v_service_charge := round(v_subtotal * (v_charge_value / 100.0), 2);
  elsif v_charge_type = 'fixed' then
    v_service_charge := v_charge_value;
  end if;

  v_total_due := v_subtotal + v_service_charge;

  if p_amount_received is null or p_amount_received < v_total_due then
    raise exception 'Amount received must be at least the total due (%).', v_total_due
      using errcode = '22023';
  end if;

  v_change := round(p_amount_received - v_total_due, 2);

  if v_clean_ref is null then
    v_clean_ref := coalesce(v_order_refs, 'PAY-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)));
  end if;

  insert into public.payments (
    dining_session_id,
    recorded_by,
    method,
    amount_due_snapshot,
    amount_received,
    change_given,
    reference_number
  )
  values (
    p_session_id,
    v_actor_id,
    p_method,
    v_total_due,
    round(p_amount_received, 2),
    v_change,
    v_clean_ref
  )
  returning id into v_payment_id;

  insert into public.audit_events (
    actor_user_id,
    actor_name,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    v_actor_id,
    coalesce(v_actor_name, 'Staff'),
    'payment.recorded',
    'payment',
    v_payment_id::text,
    'Recorded ' || p_method::text || ' payment (' || v_clean_ref || ') of PHP ' || to_char(v_total_due, 'FM999999990.00') || ' for ' || coalesce(v_table_number, 'Table')
  );

  return v_payment_id;
end;
$$;

-- 5. Update assign_table to check manage_tables permission and set idle_expires_at
create or replace function public.assign_table(p_table_id uuid)
returns table (
  session_id uuid,
  join_token text,
  token_expires_at timestamptz,
  table_number text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_table public.restaurant_tables%rowtype;
  v_session_id uuid;
  v_join_token text;
  v_expires_at timestamptz := now() + interval '12 hours';
  v_expiry_minutes integer := 30;
  v_idle_expires_at timestamptz;
begin
  if not (
    public.has_permission('manage_tables')
    or coalesce(public.current_app_role()::text, '') in ('admin', 'staff')
  ) then
    raise exception 'Table assignment permission required'
      using errcode = '42501';
  end if;

  select coalesce(rs.qr_idle_expiry_minutes, 30)
    into v_expiry_minutes
    from public.restaurant_settings as rs
   where rs.id = 1;

  v_idle_expires_at := now() + make_interval(mins => v_expiry_minutes);

  select restaurant_table.*
    into v_table
    from public.restaurant_tables as restaurant_table
    where restaurant_table.id = p_table_id
    for update;

  if not found then
    raise exception 'Table not found' using errcode = 'P0002';
  end if;
  if v_table.status <> 'available' then
    raise exception 'Table is not available' using errcode = '23514';
  end if;

  v_join_token := encode(extensions.gen_random_bytes(32), 'hex');

  insert into public.dining_sessions (table_id, assigned_by, idle_expires_at)
  values (v_table.id, auth.uid(), v_idle_expires_at)
  returning dining_sessions.id into v_session_id;

  insert into public.session_access_tokens (
    session_id,
    token_hash,
    created_by,
    expires_at
  )
  values (
    v_session_id,
    encode(extensions.digest(convert_to(v_join_token, 'UTF8'), 'sha256'), 'hex'),
    auth.uid(),
    v_expires_at
  );

  update public.restaurant_tables
    set status = 'occupied'
    where restaurant_tables.id = v_table.id;

  return query
    select v_session_id, v_join_token, v_expires_at, v_table.table_number;
end;
$$;

-- 6. Allow reception (manage_tables) or settings admins to update QR idle expiry
create or replace function public.update_qr_idle_expiry(p_minutes integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (
    public.has_permission('manage_tables')
    or public.has_permission('manage_settings')
    or public.current_app_role() = 'admin'
  ) then
    raise exception 'Reception or settings permission required'
      using errcode = '42501';
  end if;

  if p_minutes is null or p_minutes < 5 or p_minutes > 240 then
    raise exception 'QR idle expiry must be between 5 and 240 minutes'
      using errcode = '22023';
  end if;

  update public.restaurant_settings
     set qr_idle_expiry_minutes = p_minutes
   where id = 1;

  return p_minutes;
end;
$$;

revoke all on function public.update_qr_idle_expiry(integer)
  from public, anon, authenticated;
grant execute on function public.update_qr_idle_expiry(integer)
  to authenticated;

-- 7. Auto-release expired dining sessions & occupied tables with no open orders
create or replace function public.release_expired_table_sessions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expiry_minutes integer := 30;
  v_released_count integer := 0;
begin
  select coalesce(rs.qr_idle_expiry_minutes, 30)
    into v_expiry_minutes
    from public.restaurant_settings as rs
   where rs.id = 1;

  with expired_sessions as (
    select s.id, s.table_id
      from public.dining_sessions as s
     where s.status = 'active'
       and not exists (
         select 1
           from public.orders as o
          where o.dining_session_id = s.id
            and o.status not in ('completed', 'cancelled')
       )
       and (
         (s.idle_expires_at is not null and s.idle_expires_at < now())
         or (
           exists (
             select 1
               from public.orders as o
              where o.dining_session_id = s.id
           )
           and s.started_at + make_interval(mins => v_expiry_minutes) < now()
         )
       )
    for update of s skip locked
  ),
  closed_sessions as (
    update public.dining_sessions as s
       set status = 'closed',
           closed_at = coalesce(s.closed_at, now())
      from expired_sessions as es
     where s.id = es.id
    returning es.id, es.table_id
  ),
  revoked_members as (
    update public.dining_session_members as m
       set revoked_at = coalesce(m.revoked_at, now())
      from closed_sessions as cs
     where m.session_id = cs.id
       and m.revoked_at is null
  ),
  revoked_tokens as (
    update public.session_access_tokens as t
       set revoked_at = coalesce(t.revoked_at, now())
      from closed_sessions as cs
     where t.session_id = cs.id
       and t.revoked_at is null
  ),
  released_tables as (
    update public.restaurant_tables as rt
       set status = 'available'
     where rt.id in (select distinct cs.table_id from closed_sessions as cs)
       and rt.status = 'occupied'
       and not exists (
         select 1
           from public.dining_sessions as active_s
          where active_s.table_id = rt.id
            and active_s.status = 'active'
       )
    returning rt.id
  )
  select count(*) into v_released_count from closed_sessions;

  return coalesce(v_released_count, 0);
end;
$$;

revoke all on function public.release_expired_table_sessions()
  from public, anon, authenticated;
grant execute on function public.release_expired_table_sessions()
  to anon, authenticated;

commit;
