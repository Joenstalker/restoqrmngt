create extension if not exists pgtap with schema extensions;

begin;

select extensions.plan(32);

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
  ('00000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'rbac-admin@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Test Admin"}', now(), now()),
  ('00000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'rbac-staff@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Test Staff"}', now(), now()),
  ('00000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'rbac-kitchen@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Test Kitchen"}', now(), now()),
  ('00000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', null, '', now(), '{"provider":"anonymous","providers":["anonymous"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', null, '', now(), '{"provider":"anonymous","providers":["anonymous"]}', '{}', now(), now()),
  ('00000000-0000-4000-8000-000000000006', 'authenticated', 'authenticated', 'rbac-target@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Test Target"}', now(), now());

insert into public.user_profiles (id, full_name, email, role)
values
  ('00000000-0000-4000-8000-000000000001', 'Test Admin', 'rbac-admin@example.test', 'admin'),
  ('00000000-0000-4000-8000-000000000002', 'Test Staff', 'rbac-staff@example.test', 'staff'),
  ('00000000-0000-4000-8000-000000000003', 'Test Kitchen', 'rbac-kitchen@example.test', 'kitchen'),
  ('00000000-0000-4000-8000-000000000006', 'Test Target', 'rbac-target@example.test', 'staff');

insert into public.restaurant_tables (id, table_number)
values
  ('10000000-0000-4000-8000-000000000001', 'A'),
  ('10000000-0000-4000-8000-000000000002', 'B');

set local role anon;
select extensions.is(
  (select count(id) from public.restaurant_tables),
  2::bigint,
  'anonymous visitors can see available table numbers'
);
select extensions.throws_ok(
  $$select count(id) from public.dining_sessions$$,
  '42501',
  'permission denied for table dining_sessions',
  'anonymous visitors cannot read dining sessions'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}';
select extensions.is(
  public.current_app_role()::text,
  'staff',
  'staff role comes from the protected profile'
);
select extensions.is(
  (select count(id) from public.user_profiles),
  1::bigint,
  'staff can read only their own profile'
);

do $$
declare
  v_assignment record;
begin
  select * into v_assignment
  from public.assign_table('10000000-0000-4000-8000-000000000001');
  perform set_config('test.other_session_id', v_assignment.session_id::text, true);

  select * into v_assignment
  from public.assign_table('10000000-0000-4000-8000-000000000002');
  perform set_config('test.session_id', v_assignment.session_id::text, true);
  perform set_config('test.join_token', v_assignment.join_token, true);
end;
$$;
select extensions.ok(
  length(current_setting('test.join_token')) = 64,
  'table assignment returns a high-entropy join token to staff'
);
select extensions.is(
  (select count(id) from public.dining_sessions),
  2::bigint,
  'staff can read all dining sessions'
);
select extensions.throws_ok(
  $$select public.admin_update_user_profile(
    '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000006',
    'admin',
    true
  )$$,
  '42501',
  'permission denied for function admin_update_user_profile',
  'staff cannot invoke employee role or activation management'
);
select extensions.throws_ok(
  $$update public.user_profiles set role = 'admin'
    where id = '00000000-0000-4000-8000-000000000002'$$,
  '42501',
  'permission denied for table user_profiles',
  'staff cannot edit profiles or promote themselves'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000003';
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}';
select extensions.is(
  public.current_app_role()::text,
  'kitchen',
  'kitchen role comes from the protected profile'
);
select extensions.throws_ok(
  $$select * from public.assign_table('10000000-0000-4000-8000-000000000001')$$,
  '42501',
  'Table assignment permission required',
  'kitchen cannot assign tables'
);
select extensions.throws_ok(
  $$select public.admin_update_user_profile(
    '00000000-0000-4000-8000-000000000003',
    '00000000-0000-4000-8000-000000000006',
    'staff',
    false
  )$$,
  '42501',
  'permission denied for function admin_update_user_profile',
  'kitchen cannot invoke employee role or activation management'
);
select extensions.throws_ok(
  $$update public.user_profiles set role = 'admin'
    where id = '00000000-0000-4000-8000-000000000003'$$,
  '42501',
  'permission denied for table user_profiles',
  'kitchen cannot edit profiles or promote itself'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}';
select extensions.is(
  public.current_app_role()::text,
  'admin',
  'administrator role comes from the protected profile'
);
select extensions.is(
  (select count(id) from public.user_profiles),
  4::bigint,
  'administrators can read staff profiles'
);
reset role;

set local role service_role;
select extensions.throws_ok(
  $$select public.admin_update_user_profile(
    '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000006',
    'admin',
    true
  )$$,
  '42501',
  'Administrator permission required',
  'service-role employee updates still require an active admin actor'
);
select extensions.throws_ok(
  $$select public.admin_update_user_profile(
    '00000000-0000-4000-8000-000000000003',
    '00000000-0000-4000-8000-000000000006',
    'admin',
    true
  )$$,
  '42501',
  'Administrator permission required',
  'kitchen actor cannot use the service-role update path'
);
select extensions.lives_ok(
  $$select public.admin_update_user_profile(
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000006',
    'kitchen',
    false
  )$$,
  'an active administrator can change a staff role and deactivate the employee'
);
select extensions.is(
  (
    select profile.role::text || ':' || profile.is_active::text
    from public.user_profiles as profile
    where profile.id = '00000000-0000-4000-8000-000000000006'
  ),
  'kitchen:false',
  'the admin role and deactivation update is persisted'
);
select extensions.lives_ok(
  $$select public.admin_update_user_profile(
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000006',
    'staff',
    true
  )$$,
  'an active administrator can reactivate and restore an employee role'
);
select extensions.is(
  (
    select profile.role::text || ':' || profile.is_active::text
    from public.user_profiles as profile
    where profile.id = '00000000-0000-4000-8000-000000000006'
  ),
  'staff:true',
  'the admin role restoration and activation update is persisted'
);
select extensions.throws_ok(
  $$select public.admin_update_user_profile(
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000001',
    'staff',
    null
  )$$,
  '42501',
  'Administrators cannot change their own role or deactivate themselves',
  'an administrator cannot demote or deactivate their own account'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000004';
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":true}';
select extensions.is(
  public.join_dining_session(current_setting('test.join_token')),
  current_setting('test.session_id')::uuid,
  'a guest can join with a valid staff-issued token'
);
select extensions.is(
  (select count(id) from public.dining_sessions),
  1::bigint,
  'a guest can read only the session they joined'
);
select extensions.is(
  (select count(id) from public.restaurant_tables where table_number = 'A'),
  0::bigint,
  'a guest cannot read an unrelated occupied table'
);
select extensions.is(
  (select count(id) from public.restaurant_tables where table_number = 'B'),
  1::bigint,
  'a guest can read their own active table'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}';
select extensions.lives_ok(
  format(
    'select public.revoke_session_member(%L::uuid, %L::uuid)',
    current_setting('test.session_id'),
    '00000000-0000-4000-8000-000000000004'
  ),
  'staff can revoke an individual guest device'
);
select extensions.lives_ok(
  format(
    'select public.revoke_session_access(%L::uuid)',
    current_setting('test.session_id')
  ),
  'staff can revoke future joins to a session'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000004';
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated","is_anonymous":true}';
select extensions.is(
  (select count(id) from public.dining_sessions),
  0::bigint,
  'revoking a device removes its session access'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000005';
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":true}';
select extensions.is(
  (select count(id) from public.dining_sessions),
  0::bigint,
  'an unjoined guest cannot read any dining session'
);
select extensions.is(
  (select count(id) from public.restaurant_tables where table_number = 'B'),
  0::bigint,
  'knowing a table number does not grant guest access'
);
select extensions.throws_ok(
  $$select * from public.create_restaurant_table('Guest table')$$,
  '42501',
  'Table management permission required',
  'guests cannot create or assign tables'
);
select extensions.throws_ok(
  $$select public.join_dining_session(current_setting('test.join_token'))$$,
  '42501',
  'Invalid or expired session access token',
  'a revoked session token cannot authorize a new device'
);
reset role;

select * from extensions.finish();
rollback;
