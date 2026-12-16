begin;

alter table public.orders
  add column if not exists cancel_reason text
    check (cancel_reason is null or char_length(btrim(cancel_reason)) <= 200);

grant select (cancel_reason) on public.orders to authenticated;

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
      'order_complete'
    ]::text[]
    when 'staff' then array[
      'manage_tables',
      'view_kitchen',
      'order_confirm',
      'order_cancel',
      'order_serve',
      'order_complete'
    ]::text[]
    when 'kitchen' then array[
      'view_kitchen',
      'order_prepare',
      'order_ready'
    ]::text[]
  end;
$$;

update public.user_profiles
set permissions = (
  select coalesce(array_agg(distinct perm), '{}'::text[])
  from unnest(permissions || array['order_cancel']::text[]) as perm
)
where role in ('admin', 'staff');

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
    when 'cancelled' then 7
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
        and other.status not in ('completed', 'cancelled')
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

create or replace function public.reception_cancel_order(
  p_order_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := (select auth.uid());
  v_actor_name text := 'Staff';
  v_order public.orders%rowtype;
  v_table_number text;
  v_clean_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public.has_permission('order_cancel') then
    raise exception 'Permission required to cancel pending orders'
      using errcode = '42501';
  end if;

  if v_clean_reason is not null and char_length(v_clean_reason) > 200 then
    raise exception 'Cancellation reason must be 200 characters or fewer'
      using errcode = '22023';
  end if;

  select o.*
    into v_order
    from public.orders as o
   where o.id = p_order_id
   for update;

  if not found then
    raise exception 'Order not found'
      using errcode = 'P0002';
  end if;

  if v_order.status <> 'pending' then
    raise exception 'Only pending orders before kitchen confirmation can be deleted'
      using errcode = 'P0001';
  end if;

  select coalesce(p.full_name, 'Staff')
    into v_actor_name
    from public.user_profiles as p
   where p.id = v_actor_id;

  select t.table_number
    into v_table_number
    from public.dining_sessions as s
    join public.restaurant_tables as t on t.id = s.table_id
   where s.id = v_order.dining_session_id;

  update public.order_items
     set item_status = 'cancelled'
   where order_id = p_order_id;

  update public.orders
     set status = 'cancelled',
         cancel_reason = coalesce(v_clean_reason, 'Cancelled by reception before kitchen preparation')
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
    v_actor_id,
    v_actor_name,
    'order.deleted_by_reception',
    'order',
    p_order_id::text,
    coalesce(v_table_number, 'Table') || ' order ' || v_order.order_ref || ' cancelled by reception'
  );
end;
$$;

revoke all on function public.reception_cancel_order(uuid, text)
  from public, anon, authenticated;

grant execute on function public.reception_cancel_order(uuid, text)
  to authenticated;

commit;
