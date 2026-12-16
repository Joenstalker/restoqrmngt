begin;

alter table public.user_profiles
  add column if not exists permissions text[] not null default '{}'::text[];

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
      'manage_settings'
    ]::text[]
    when 'staff' then array[
      'manage_tables',
      'view_kitchen'
    ]::text[]
    when 'kitchen' then array[
      'view_kitchen'
    ]::text[]
  end;
$$;

update public.user_profiles
set permissions = public.default_role_permissions(role)
where coalesce(array_length(permissions, 1), 0) = 0;

create or replace function public.set_default_permissions_on_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(array_length(new.permissions, 1), 0) = 0 then
    new.permissions := public.default_role_permissions(new.role);
  end if;
  return new;
end;
$$;

drop trigger if exists user_profiles_set_default_permissions on public.user_profiles;

create trigger user_profiles_set_default_permissions
before insert on public.user_profiles
for each row execute function public.set_default_permissions_on_insert();

create or replace function public.has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_profiles as profile
    where profile.id = (select auth.uid())
      and profile.is_active
      and (
        profile.role = 'admin'
        or p_permission = any(profile.permissions)
      )
  );
$$;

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
    'manage_settings'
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
    'manage_settings'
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

grant select (permissions) on public.user_profiles to authenticated;

revoke all on function public.default_role_permissions(public.app_role)
  from public, anon, authenticated;
revoke all on function public.set_default_permissions_on_insert()
  from public, anon, authenticated;
revoke all on function public.has_permission(text)
  from public, anon, authenticated;
revoke all on function public.admin_set_user_permissions(uuid, text[])
  from public, anon, authenticated;
revoke all on function public.admin_grant_permission_to_all(text, boolean)
  from public, anon, authenticated;

grant execute on function public.has_permission(text) to authenticated;
grant execute on function public.admin_set_user_permissions(uuid, text[]) to authenticated;
grant execute on function public.admin_grant_permission_to_all(text, boolean) to authenticated;

commit;
