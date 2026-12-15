create extension if not exists dblink with schema extensions;

select extensions.plan(24);

begin;

create role rbac_session_test login password 'rbac-local-test-only';
grant authenticated to rbac_session_test;

insert into auth.users (
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at
)
values
  ('20000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'concurrency-staff@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Concurrency Staff"}', now(), now()),
  ('20000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', null, '', now(), '{"provider":"anonymous","providers":["anonymous"]}', '{}', now(), now()),
  ('20000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', null, '', now(), '{"provider":"anonymous","providers":["anonymous"]}', '{}', now(), now()),
  ('20000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', null, '', now(), '{"provider":"anonymous","providers":["anonymous"]}', '{}', now(), now());

insert into public.user_profiles (id, full_name, email, role)
values (
  '20000000-0000-4000-8000-000000000001',
  'Concurrency Staff',
  'concurrency-staff@example.test',
  'staff'
);

insert into public.restaurant_tables (id, table_number)
values
  ('20000000-0000-4000-8000-000000000010', 'Concurrency A'),
  ('20000000-0000-4000-8000-000000000011', 'Concurrency B');

insert into public.dining_sessions (id, table_id, assigned_by)
values
  ('20000000-0000-4000-8000-000000000020', '20000000-0000-4000-8000-000000000010', '20000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000021', '20000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000001');

insert into public.session_access_tokens (
  session_id,
  token_hash,
  created_by,
  created_at,
  expires_at
)
values
  (
    '20000000-0000-4000-8000-000000000020',
    encode(extensions.digest(convert_to(repeat('a', 64), 'UTF8'), 'sha256'), 'hex'),
    '20000000-0000-4000-8000-000000000001',
    now(),
    now() + interval '12 hours'
  ),
  (
    '20000000-0000-4000-8000-000000000020',
    encode(extensions.digest(convert_to(repeat('b', 64), 'UTF8'), 'sha256'), 'hex'),
    '20000000-0000-4000-8000-000000000001',
    now() - interval '2 hours',
    now() - interval '1 hour'
  ),
  (
    '20000000-0000-4000-8000-000000000021',
    encode(extensions.digest(convert_to(repeat('c', 64), 'UTF8'), 'sha256'), 'hex'),
    '20000000-0000-4000-8000-000000000001',
    now(),
    now() + interval '12 hours'
  ),
  (
    '20000000-0000-4000-8000-000000000021',
    encode(extensions.digest(convert_to(repeat('d', 64), 'UTF8'), 'sha256'), 'hex'),
    '20000000-0000-4000-8000-000000000001',
    now(),
    now() + interval '12 hours'
  );

commit;

select extensions.dblink_connect(
  'rbac_guest_a',
  'host=host.docker.internal port=54322 dbname=' || current_database() ||
    ' user=rbac_session_test password=rbac-local-test-only application_name=rbac-guest-a'
);
select extensions.dblink_connect(
  'rbac_guest_b',
  'host=host.docker.internal port=54322 dbname=' || current_database() ||
    ' user=rbac_session_test password=rbac-local-test-only application_name=rbac-guest-b'
);
select extensions.dblink_connect(
  'rbac_guest_c',
  'host=host.docker.internal port=54322 dbname=' || current_database() ||
    ' user=rbac_session_test password=rbac-local-test-only application_name=rbac-guest-c'
);
select extensions.dblink_connect(
  'rbac_staff',
  'host=host.docker.internal port=54322 dbname=' || current_database() ||
    ' user=rbac_session_test password=rbac-local-test-only application_name=rbac-staff'
);

select extensions.dblink_exec('rbac_guest_a', 'set role authenticated');
select extensions.dblink_exec('rbac_guest_a', 'set request.jwt.claim.sub = ''20000000-0000-4000-8000-000000000002''');
select extensions.dblink_exec('rbac_guest_a', 'set request.jwt.claims = ''{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}''');
select extensions.dblink_exec('rbac_guest_b', 'set role authenticated');
select extensions.dblink_exec('rbac_guest_b', 'set request.jwt.claim.sub = ''20000000-0000-4000-8000-000000000003''');
select extensions.dblink_exec('rbac_guest_b', 'set request.jwt.claims = ''{"sub":"20000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":true}''');
select extensions.dblink_exec('rbac_guest_c', 'set role authenticated');
select extensions.dblink_exec('rbac_guest_c', 'set request.jwt.claim.sub = ''20000000-0000-4000-8000-000000000004''');
select extensions.dblink_exec('rbac_guest_c', 'set request.jwt.claims = ''{"sub":"20000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":true}''');
select extensions.dblink_exec('rbac_staff', 'set role authenticated');
select extensions.dblink_exec('rbac_staff', 'set request.jwt.claim.sub = ''20000000-0000-4000-8000-000000000001''');
select extensions.dblink_exec('rbac_staff', 'set request.jwt.claims = ''{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated"}''');

select extensions.dblink_exec('rbac_guest_a', 'begin');
select extensions.is(
  (
    select joined.session_id
    from extensions.dblink(
      'rbac_guest_a',
      'select public.join_dining_session(''' || repeat('a', 64) || ''')'
    ) as joined(session_id uuid)
  ),
  '20000000-0000-4000-8000-000000000020'::uuid,
  'the first authorized device redeems the reusable session QR'
);
select extensions.is(
  (
    select joined.session_id
    from extensions.dblink(
      'rbac_guest_a',
      'select public.join_dining_session(''' || repeat('a', 64) || ''')'
    ) as joined(session_id uuid)
  ),
  '20000000-0000-4000-8000-000000000020'::uuid,
  'repeated redemption by the same device remains idempotent'
);
select extensions.is(
  (
    select members.member_count
    from extensions.dblink(
      'rbac_guest_a',
      'select count(*)::bigint from public.dining_session_members'
    ) as members(member_count bigint)
  ),
  1::bigint,
  'repeated redemption does not create duplicate device grants'
);

select extensions.dblink_exec('rbac_guest_b', 'begin');
select extensions.is(
  extensions.dblink_send_query(
    'rbac_guest_b',
    'select public.join_dining_session(''' || repeat('a', 64) || ''')'
  ),
  1,
  'a second device can start redeeming the same QR concurrently'
);
do $$
declare
  v_attempt smallint := 0;
begin
  while v_attempt < 100 and not exists (
    select 1
    from pg_catalog.pg_stat_activity
    where application_name = 'rbac-guest-b'
      and wait_event_type = 'Lock'
  ) loop
    perform pg_sleep(0.02);
    v_attempt := v_attempt + 1;
  end loop;
end;
$$;
select extensions.is(
  (
    select count(*)
    from pg_catalog.pg_stat_activity
    where application_name = 'rbac-guest-b'
      and wait_event_type = 'Lock'
  ),
  1::bigint,
  'concurrent device redemption waits on the dining-session row lock'
);
select extensions.dblink_exec('rbac_guest_a', 'commit');
select extensions.is(
  (
    select joined.session_id
    from extensions.dblink_get_result('rbac_guest_b') as joined(session_id uuid)
  ),
  '20000000-0000-4000-8000-000000000020'::uuid,
  'the waiting device receives its own grant after the first redemption commits'
);
select count(*)
from extensions.dblink_get_result('rbac_guest_b') as completed(session_id uuid);
select extensions.dblink_exec('rbac_guest_b', 'commit');
select extensions.is(
  (
    select count(*)
    from public.dining_session_members as member
    where member.session_id = '20000000-0000-4000-8000-000000000020'
      and member.revoked_at is null
  ),
  2::bigint,
  'both devices retain independent active grants for the same session'
);

select extensions.dblink_exec('rbac_guest_c', 'begin');
select extensions.is(
  (
    select joined.session_id
    from extensions.dblink(
      'rbac_guest_c',
      'select public.join_dining_session(''' || repeat('a', 64) || ''')'
    ) as joined(session_id uuid)
  ),
  '20000000-0000-4000-8000-000000000020'::uuid,
  'a third device can join using the same QR before staff revokes it'
);
select extensions.is(
  extensions.dblink_send_query(
    'rbac_staff',
    'with revoked as materialized (select public.revoke_session_access(''20000000-0000-4000-8000-000000000020'')) select ''revoked''::text from revoked'
  ),
  1,
  'staff revocation starts while another device is redeeming'
);
do $$
declare
  v_attempt smallint := 0;
begin
  while v_attempt < 100 and not exists (
    select 1
    from pg_catalog.pg_stat_activity
    where application_name = 'rbac-staff'
      and wait_event_type = 'Lock'
  ) loop
    perform pg_sleep(0.02);
    v_attempt := v_attempt + 1;
  end loop;
end;
$$;
select extensions.is(
  (
    select count(*)
    from pg_catalog.pg_stat_activity
    where application_name = 'rbac-staff'
      and wait_event_type = 'Lock'
  ),
  1::bigint,
  'revocation waits for the in-flight redemption on the session row lock'
);
select extensions.dblink_exec('rbac_guest_c', 'commit');
select extensions.is(
  (
    select revoked.result
    from extensions.dblink_get_result('rbac_staff') as revoked(result text)
  ),
  'revoked',
  'revocation completes after the in-flight redemption commits'
);
select count(*)
from extensions.dblink_get_result('rbac_staff') as completed(result text);
select extensions.is(
  (
    select count(*)
    from public.dining_session_members as member
    where member.session_id = '20000000-0000-4000-8000-000000000020'
      and member.revoked_at is null
  ),
  0::bigint,
  'QR revocation immediately invalidates all existing device grants'
);
select extensions.is(
  (
    select visible.session_count
    from extensions.dblink(
      'rbac_guest_a',
      'select count(*)::bigint from public.dining_sessions'
    ) as visible(session_count bigint)
  ),
  0::bigint,
  'a previously authorized device cannot read the session after QR revocation'
);

select extensions.dblink_exec('rbac_staff', 'begin');
select extensions.is(
  (
    select revoked.result
    from extensions.dblink(
      'rbac_staff',
      'select ''revoke-held''::text from (select public.revoke_session_access(''20000000-0000-4000-8000-000000000021'')) as result'
    ) as revoked(result text)
  ),
  'revoke-held',
  'a revocation transaction acquires the session lock before redemption starts'
);
select extensions.dblink_exec('rbac_guest_b', 'begin');
select extensions.dblink_exec(
  'rbac_guest_b',
  $command$
    create function pg_temp.try_join(p_join_token text)
    returns text
    language plpgsql
    as $body$
    begin
      perform public.join_dining_session(p_join_token);
      return 'joined';
    exception
      when insufficient_privilege then
        return 'rejected';
    end
    $body$
  $command$
);
select extensions.is(
  extensions.dblink_send_query(
    'rbac_guest_b',
    'select pg_temp.try_join(''' || repeat('c', 64) || ''')'
  ),
  1,
  'a device attempts redemption while revocation holds the session lock'
);
do $$
declare
  v_attempt smallint := 0;
begin
  while v_attempt < 100 and not exists (
    select 1
    from pg_catalog.pg_stat_activity
    where application_name = 'rbac-guest-b'
      and wait_event_type = 'Lock'
  ) loop
    perform pg_sleep(0.02);
    v_attempt := v_attempt + 1;
  end loop;
end;
$$;
select extensions.is(
  (
    select count(*)
    from pg_catalog.pg_stat_activity
    where application_name = 'rbac-guest-b'
      and wait_event_type = 'Lock'
  ),
  1::bigint,
  'redemption waits while the prior revocation is uncommitted'
);
select extensions.dblink_exec('rbac_staff', 'commit');
select extensions.is(
  (
    select attempt.result
    from extensions.dblink_get_result('rbac_guest_b') as attempt(result text)
  ),
  'rejected',
  'revocation-first ordering rejects the waiting device deterministically'
);
select count(*)
from extensions.dblink_get_result('rbac_guest_b') as completed(result text);
select extensions.dblink_exec('rbac_guest_b', 'commit');
select extensions.is(
  (
    select count(*)
    from public.dining_session_members as member
    where member.session_id = '20000000-0000-4000-8000-000000000021'
      and member.revoked_at is null
  ),
  0::bigint,
  'revocation-first ordering creates no active membership grant'
);

begin;
set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}';
select extensions.throws_ok(
  $$select public.join_dining_session(repeat('a', 64))$$,
  '42501',
  'Invalid or expired session access token',
  'a revoked reusable QR cannot authorize another device'
);
select extensions.throws_ok(
  $$select public.join_dining_session(repeat('b', 64))$$,
  '42501',
  'Invalid or expired session access token',
  'an expired session token is rejected'
);
reset role;

insert into public.dining_session_members (session_id, auth_user_id)
values (
  '20000000-0000-4000-8000-000000000021',
  '20000000-0000-4000-8000-000000000004'
);
update public.dining_sessions
  set status = 'closed',
      closed_at = clock_timestamp()
  where id = '20000000-0000-4000-8000-000000000021';

select extensions.is(
  (
    select count(*)
    from public.session_access_tokens as access_token
    where access_token.session_id = '20000000-0000-4000-8000-000000000021'
      and access_token.revoked_at is not null
  ),
  2::bigint,
  'closing a session revokes every remaining QR token'
);
select extensions.is(
  (
    select count(*)
    from public.dining_session_members as member
    where member.session_id = '20000000-0000-4000-8000-000000000021'
      and member.revoked_at is not null
  ),
  1::bigint,
  'closing a session revokes existing device grants'
);
set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000004';
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":true}';
select extensions.throws_ok(
  $$select public.join_dining_session(repeat('d', 64))$$,
  '42501',
  'Invalid or expired session access token',
  'a closed dining session rejects a new device'
);
select extensions.is(
  (select count(id) from public.dining_sessions),
  0::bigint,
  'a previously joined device cannot read a closed dining session'
);
reset role;

select extensions.dblink_disconnect('rbac_guest_a');
select extensions.dblink_disconnect('rbac_guest_b');
select extensions.dblink_disconnect('rbac_guest_c');
select extensions.dblink_disconnect('rbac_staff');

delete from public.dining_sessions
where id in (
  '20000000-0000-4000-8000-000000000020',
  '20000000-0000-4000-8000-000000000021'
);
delete from public.restaurant_tables
where id in (
  '20000000-0000-4000-8000-000000000010',
  '20000000-0000-4000-8000-000000000011'
);
delete from auth.users
where id in (
  '20000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000003',
  '20000000-0000-4000-8000-000000000004'
);
revoke authenticated from rbac_session_test;
drop role rbac_session_test;

select * from extensions.finish();
commit;
