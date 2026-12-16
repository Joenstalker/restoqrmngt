begin;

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
      'order_confirm',
      'order_prepare',
      'order_ready',
      'order_serve',
      'order_complete'
    ]::text[]
    when 'staff' then array[
      'manage_tables',
      'view_kitchen',
      'order_confirm',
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
  from unnest(permissions || public.default_role_permissions(role)) as perm
);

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
    'order_confirm',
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
    'order_confirm',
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
  v_has_open_orders boolean := false;
  v_table_id uuid;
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

  update public.orders
     set status = p_next_status
   where id = p_order_id;

  if p_next_status = 'completed' then
    select exists (
      select 1
      from public.orders as other
      where other.dining_session_id = v_order.dining_session_id
        and other.status <> 'completed'
    )
    into v_has_open_orders;

    if not v_has_open_orders then
      select s.table_id
        into v_table_id
        from public.dining_sessions as s
        where s.id = v_order.dining_session_id
        for update;

      update public.dining_sessions
         set status = 'closed',
             closed_at = coalesce(closed_at, now())
       where id = v_order.dining_session_id
         and status = 'active';

      update public.dining_session_members
         set revoked_at = coalesce(revoked_at, now())
       where session_id = v_order.dining_session_id
         and revoked_at is null;

      update public.session_access_tokens
         set revoked_at = coalesce(revoked_at, now())
       where session_id = v_order.dining_session_id
         and revoked_at is null;

      if v_table_id is not null then
        update public.restaurant_tables
           set status = 'available'
         where id = v_table_id;
      end if;
    end if;
  end if;

  return p_next_status;
end;
$$;

commit;
