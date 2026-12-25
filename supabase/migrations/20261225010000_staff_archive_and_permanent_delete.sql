begin;

-- 1. Add deactivated_at timestamp to track when staff accounts were archived
alter table public.user_profiles
  add column if not exists deactivated_at timestamptz;

update public.user_profiles
   set deactivated_at = coalesce(deactivated_at, updated_at, now())
 where is_active = false
   and deactivated_at is null;

grant select (deactivated_at) on public.user_profiles to authenticated;

-- 2. Allow permanent deletion of deactivated staff without breaking historical records.
--    Sessions, QR tokens, payments, and orders keep their rows with a NULL actor reference.
do $$
declare
  v_constraint_name text;
begin
  -- dining_sessions.assigned_by -> public.user_profiles(id) on delete set null
  alter table public.dining_sessions
    alter column assigned_by drop not null;

  for v_constraint_name in
    select c.conname
      from pg_constraint as c
     where c.conrelid = 'public.dining_sessions'::regclass
       and c.contype = 'f'
       and c.confrelid = 'public.user_profiles'::regclass
       and exists (
         select 1
           from unnest(c.conkey) as k
           join pg_attribute as a
             on a.attrelid = c.conrelid
            and a.attnum = k
          where a.attname = 'assigned_by'
       )
  loop
    execute format('alter table public.dining_sessions drop constraint %I', v_constraint_name);
  end loop;

  alter table public.dining_sessions
    add constraint dining_sessions_assigned_by_fkey
    foreign key (assigned_by) references public.user_profiles (id) on delete set null;

  -- session_access_tokens.created_by -> public.user_profiles(id) on delete set null
  alter table public.session_access_tokens
    alter column created_by drop not null;

  for v_constraint_name in
    select c.conname
      from pg_constraint as c
     where c.conrelid = 'public.session_access_tokens'::regclass
       and c.contype = 'f'
       and c.confrelid = 'public.user_profiles'::regclass
       and exists (
         select 1
           from unnest(c.conkey) as k
           join pg_attribute as a
             on a.attrelid = c.conrelid
            and a.attnum = k
          where a.attname = 'created_by'
       )
  loop
    execute format('alter table public.session_access_tokens drop constraint %I', v_constraint_name);
  end loop;

  alter table public.session_access_tokens
    add constraint session_access_tokens_created_by_fkey
    foreign key (created_by) references public.user_profiles (id) on delete set null;

  -- payments.recorded_by -> public.user_profiles(id) on delete set null
  alter table public.payments
    alter column recorded_by drop not null;

  for v_constraint_name in
    select c.conname
      from pg_constraint as c
     where c.conrelid = 'public.payments'::regclass
       and c.contype = 'f'
       and c.confrelid = 'public.user_profiles'::regclass
       and exists (
         select 1
           from unnest(c.conkey) as k
           join pg_attribute as a
             on a.attrelid = c.conrelid
            and a.attnum = k
          where a.attname = 'recorded_by'
       )
  loop
    execute format('alter table public.payments drop constraint %I', v_constraint_name);
  end loop;

  alter table public.payments
    add constraint payments_recorded_by_fkey
    foreign key (recorded_by) references public.user_profiles (id) on delete set null;

  -- orders.submitted_by_auth_user_id -> auth.users(id) on delete set null
  alter table public.orders
    alter column submitted_by_auth_user_id drop not null;

  for v_constraint_name in
    select c.conname
      from pg_constraint as c
     where c.conrelid = 'public.orders'::regclass
       and c.contype = 'f'
       and c.confrelid = 'auth.users'::regclass
       and exists (
         select 1
           from unnest(c.conkey) as k
           join pg_attribute as a
             on a.attrelid = c.conrelid
            and a.attnum = k
          where a.attname = 'submitted_by_auth_user_id'
       )
  loop
    execute format('alter table public.orders drop constraint %I', v_constraint_name);
  end loop;

  alter table public.orders
    add constraint orders_submitted_by_auth_user_id_fkey
    foreign key (submitted_by_auth_user_id) references auth.users (id) on delete set null;
end;
$$;

-- 3. Track deactivated_at in admin_update_user_profile while keeping role-permission sync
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
  v_next_deactivated_at timestamptz;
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

  if v_next_active then
    v_next_deactivated_at := null;
  elsif v_target.is_active then
    v_next_deactivated_at := now();
  else
    v_next_deactivated_at := coalesce(v_target.deactivated_at, now());
  end if;

  update public.user_profiles
    set role = v_next_role,
        is_active = v_next_active,
        permissions = v_next_permissions,
        deactivated_at = v_next_deactivated_at
    where id = p_target_id;
end;
$$;

-- 4. Direct RPC for authenticated admins to update role or active/archived status
--    without depending on the Edge Function for non-Auth-API updates.
create or replace function public.admin_manage_staff_status(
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
  v_actor_id uuid := (select auth.uid());
begin
  if v_actor_id is null or public.current_app_role() <> 'admin' then
    raise exception 'Administrator permission required'
      using errcode = '42501';
  end if;

  perform public.admin_update_user_profile(
    p_actor_id => v_actor_id,
    p_target_id => p_target_id,
    p_role => p_role,
    p_is_active => p_is_active
  );
end;
$$;

revoke all on function public.admin_manage_staff_status(uuid, public.app_role, boolean)
  from public, anon, authenticated;
grant execute on function public.admin_manage_staff_status(uuid, public.app_role, boolean)
  to authenticated;

commit;
