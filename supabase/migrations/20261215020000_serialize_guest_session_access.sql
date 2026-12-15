begin;

create or replace function public.join_dining_session(p_join_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
  v_session_status public.dining_session_status;
  v_token_id uuid;
  v_user_id uuid := auth.uid();
  v_token_hash text;
begin
  if v_user_id is null
     or coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true' then
    raise exception 'Guest authentication required' using errcode = '42501';
  end if;

  if p_join_token is null or p_join_token !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid or expired session access token'
      using errcode = '22023';
  end if;

  v_token_hash :=
    encode(extensions.digest(convert_to(p_join_token, 'UTF8'), 'sha256'), 'hex');

  select access_token.id, access_token.session_id
    into v_token_id, v_session_id
    from public.session_access_tokens as access_token
    where access_token.token_hash = v_token_hash;

  if v_session_id is null then
    raise exception 'Invalid or expired session access token'
      using errcode = '42501';
  end if;

  select session.status
    into v_session_status
    from public.dining_sessions as session
    where session.id = v_session_id
    for update;

  if not found or v_session_status <> 'active' then
    raise exception 'Invalid or expired session access token'
      using errcode = '42501';
  end if;

  perform 1
    from public.session_access_tokens as access_token
    where access_token.id = v_token_id
      and access_token.session_id = v_session_id
      and access_token.token_hash = v_token_hash
      and access_token.revoked_at is null
      and access_token.expires_at > clock_timestamp()
    for update;

  if not found then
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

  perform 1
    from public.dining_sessions as session
    where session.id = p_session_id
    for update;

  if not found then
    return;
  end if;

  update public.session_access_tokens
    set revoked_at = coalesce(revoked_at, clock_timestamp())
    where session_access_tokens.session_id = p_session_id
      and session_access_tokens.revoked_at is null;

  update public.dining_session_members
    set revoked_at = coalesce(revoked_at, clock_timestamp())
    where dining_session_members.session_id = p_session_id
      and dining_session_members.revoked_at is null;
end;
$$;

create or replace function public.revoke_dining_session_access_on_close()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.session_access_tokens
    set revoked_at = coalesce(revoked_at, clock_timestamp())
    where session_access_tokens.session_id = new.id
      and session_access_tokens.revoked_at is null;

  update public.dining_session_members
    set revoked_at = coalesce(revoked_at, clock_timestamp())
    where dining_session_members.session_id = new.id
      and dining_session_members.revoked_at is null;

  return new;
end;
$$;

create trigger dining_sessions_revoke_access_on_close
after update of status on public.dining_sessions
for each row
when (old.status = 'active' and new.status = 'closed')
execute function public.revoke_dining_session_access_on_close();

revoke all on function public.revoke_dining_session_access_on_close()
  from public, anon, authenticated;

commit;
