begin;

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public;

create type public.app_role as enum ('admin', 'staff', 'kitchen');
create type public.table_status as enum ('available', 'occupied', 'cleaning');
create type public.dining_session_status as enum ('active', 'closed');

create table public.user_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 100),
  email text not null,
  role public.app_role not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index user_profiles_email_lower_key
  on public.user_profiles (lower(email));

create table public.restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  table_number text not null unique
    check (char_length(btrim(table_number)) between 1 and 20),
  public_code uuid not null unique default gen_random_uuid(),
  status public.table_status not null default 'available',
  created_by uuid references public.user_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.dining_sessions (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.restaurant_tables (id),
  status public.dining_session_status not null default 'active',
  assigned_by uuid not null references public.user_profiles (id),
  started_at timestamptz not null default now(),
  closed_at timestamptz,
  check ((status = 'active' and closed_at is null) or
         (status = 'closed' and closed_at is not null))
);

create unique index dining_sessions_one_active_per_table
  on public.dining_sessions (table_id)
  where status = 'active';

create index dining_sessions_assigned_by_idx
  on public.dining_sessions (assigned_by, started_at desc);

create table public.session_access_tokens (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.dining_sessions (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check (expires_at > created_at)
);

create index session_access_tokens_session_id_idx
  on public.session_access_tokens (session_id);

create table public.dining_session_members (
  session_id uuid not null references public.dining_sessions (id) on delete cascade,
  auth_user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (session_id, auth_user_id)
);

create index dining_session_members_user_idx
  on public.dining_session_members (auth_user_id, joined_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger user_profiles_set_updated_at
before update on public.user_profiles
for each row execute function public.set_updated_at();

create trigger restaurant_tables_set_updated_at
before update on public.restaurant_tables
for each row execute function public.set_updated_at();

create or replace function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select profile.role
  from public.user_profiles as profile
  where profile.id = (select auth.uid())
    and profile.is_active
  limit 1;
$$;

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

  update public.user_profiles
    set role = v_next_role,
        is_active = v_next_active
    where id = p_target_id;
end;
$$;

create or replace function public.is_active_session_member(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.dining_session_members as member
    join public.dining_sessions as session
      on session.id = member.session_id
    where member.session_id = p_session_id
      and member.auth_user_id = (select auth.uid())
      and member.revoked_at is null
      and session.status = 'active'
  );
$$;

create or replace function public.is_active_session_table_member(p_table_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.dining_sessions as session
    join public.dining_session_members as member
      on member.session_id = session.id
    where session.table_id = p_table_id
      and session.status = 'active'
      and member.auth_user_id = (select auth.uid())
      and member.revoked_at is null
  );
$$;

create or replace function public.create_restaurant_table(p_table_number text)
returns table (id uuid, table_number text, public_code uuid)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(public.current_app_role()::text, '') not in ('admin', 'staff') then
    raise exception 'Table management permission required'
      using errcode = '42501';
  end if;

  if p_table_number is null
     or char_length(btrim(p_table_number)) not between 1 and 20 then
    raise exception 'Table number must be between 1 and 20 characters'
      using errcode = '22023';
  end if;

  return query
    insert into public.restaurant_tables (table_number, created_by)
    values (btrim(p_table_number), auth.uid())
    returning restaurant_tables.id,
              restaurant_tables.table_number,
              restaurant_tables.public_code;
end;
$$;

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
begin
  if coalesce(public.current_app_role()::text, '') not in ('admin', 'staff') then
    raise exception 'Table assignment permission required'
      using errcode = '42501';
  end if;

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

  insert into public.dining_sessions (table_id, assigned_by)
  values (v_table.id, auth.uid())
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

create or replace function public.join_dining_session(p_join_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null
     or coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true' then
    raise exception 'Guest authentication required' using errcode = '42501';
  end if;

  if p_join_token is null or p_join_token !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid or expired session access token'
      using errcode = '22023';
  end if;

  select access_token.session_id
    into v_session_id
    from public.session_access_tokens as access_token
    join public.dining_sessions as session
      on session.id = access_token.session_id
    where access_token.token_hash =
        encode(extensions.digest(convert_to(p_join_token, 'UTF8'), 'sha256'), 'hex')
      and access_token.revoked_at is null
      and access_token.expires_at > now()
      and session.status = 'active'
    limit 1;

  if v_session_id is null then
    raise exception 'Invalid or expired session access token'
      using errcode = '42501';
  end if;

  if exists (
    select 1
    from public.dining_session_members as member
    where member.session_id = v_session_id
      and member.auth_user_id = v_user_id
      and member.revoked_at is not null
  ) then
    raise exception 'This device no longer has access to the dining session'
      using errcode = '42501';
  end if;

  insert into public.dining_session_members (session_id, auth_user_id)
  values (v_session_id, v_user_id)
  on conflict (session_id, auth_user_id) do nothing;

  return v_session_id;
end;
$$;

create or replace function public.revoke_session_access(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(public.current_app_role()::text, '') not in ('admin', 'staff') then
    raise exception 'Session management permission required'
      using errcode = '42501';
  end if;

  update public.session_access_tokens
    set revoked_at = coalesce(revoked_at, now())
    where session_access_tokens.session_id = p_session_id
      and session_access_tokens.revoked_at is null;
end;
$$;

create or replace function public.revoke_session_member(
  p_session_id uuid,
  p_auth_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(public.current_app_role()::text, '') not in ('admin', 'staff') then
    raise exception 'Session management permission required'
      using errcode = '42501';
  end if;

  update public.dining_session_members
    set revoked_at = coalesce(revoked_at, now())
    where session_id = p_session_id
      and auth_user_id = p_auth_user_id;

  if not found then
    raise exception 'Session member not found' using errcode = 'P0002';
  end if;
end;
$$;

alter table public.user_profiles enable row level security;
alter table public.restaurant_tables enable row level security;
alter table public.dining_sessions enable row level security;
alter table public.session_access_tokens enable row level security;
alter table public.dining_session_members enable row level security;

create policy "Profiles are visible to their owner or admins"
on public.user_profiles
for select to authenticated
using (id = (select auth.uid()) or public.current_app_role() = 'admin');

create policy "Available table numbers are public"
on public.restaurant_tables
for select to anon, authenticated
using (
  status = 'available'
  or public.current_app_role() in ('admin', 'staff')
  or public.is_active_session_table_member(id)
);

create policy "Staff can view all dining sessions"
on public.dining_sessions
for select to authenticated
using (
  public.current_app_role() in ('admin', 'staff')
  or public.is_active_session_member(id)
);

create policy "Devices can view their own active memberships"
on public.dining_session_members
for select to authenticated
using (
  auth_user_id = (select auth.uid())
  and revoked_at is null
);

create policy "Admins and staff can view session memberships"
on public.dining_session_members
for select to authenticated
using (public.current_app_role() in ('admin', 'staff'));

grant usage on schema public to anon, authenticated;
grant usage on type public.app_role to anon, authenticated, service_role;
grant usage on type public.table_status to anon, authenticated;
grant usage on type public.dining_session_status to authenticated;

grant select (id, table_number, public_code, status)
  on public.restaurant_tables to anon, authenticated;
grant select (id, full_name, email, role, is_active, created_at)
  on public.user_profiles to authenticated;
grant select (id, table_id, status, started_at)
  on public.dining_sessions to authenticated;
grant select (session_id, auth_user_id, joined_at, revoked_at)
  on public.dining_session_members to authenticated;

revoke all on public.session_access_tokens from anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.current_app_role() from public, anon, authenticated;
revoke all on function public.admin_update_user_profile(uuid, uuid, public.app_role, boolean)
  from public, anon, authenticated;
revoke all on function public.is_active_session_member(uuid) from public, anon, authenticated;
revoke all on function public.is_active_session_table_member(uuid) from public, anon, authenticated;
revoke all on function public.create_restaurant_table(text) from public, anon, authenticated;
revoke all on function public.assign_table(uuid) from public, anon, authenticated;
revoke all on function public.join_dining_session(text) from public, anon, authenticated;
revoke all on function public.revoke_session_access(uuid) from public, anon, authenticated;
revoke all on function public.revoke_session_member(uuid, uuid) from public, anon, authenticated;

grant execute on function public.current_app_role() to anon, authenticated;
grant execute on function public.admin_update_user_profile(uuid, uuid, public.app_role, boolean)
  to service_role;
grant execute on function public.is_active_session_member(uuid) to authenticated;
grant execute on function public.is_active_session_table_member(uuid) to anon, authenticated;
grant execute on function public.create_restaurant_table(text) to authenticated;
grant execute on function public.assign_table(uuid) to authenticated;
grant execute on function public.join_dining_session(text) to authenticated;
grant execute on function public.revoke_session_access(uuid) to authenticated;
grant execute on function public.revoke_session_member(uuid, uuid) to authenticated;

commit;
