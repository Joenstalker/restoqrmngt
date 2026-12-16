begin;

create type public.payment_method as enum ('cash', 'card', 'gcash');

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  dining_session_id uuid not null unique references public.dining_sessions (id) on delete restrict,
  recorded_by uuid not null references public.user_profiles (id),
  method public.payment_method not null,
  amount_due_snapshot numeric(10, 2) not null check (amount_due_snapshot > 0),
  amount_received numeric(10, 2) not null check (amount_received >= amount_due_snapshot),
  change_given numeric(10, 2) not null default 0 check (change_given >= 0),
  reference_number text check (reference_number is null or char_length(btrim(reference_number)) <= 80),
  recorded_at timestamptz not null default now()
);

create index payments_recorded_at_idx
  on public.payments (recorded_at desc);

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users (id) on delete set null,
  actor_name text not null default 'System',
  action text not null,
  entity_type text not null,
  entity_id text,
  details text,
  created_at timestamptz not null default now()
);

create index audit_events_created_at_idx
  on public.audit_events (created_at desc);

create or replace function public.log_order_audit_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := (select auth.uid());
  v_actor_name text := 'Guest device';
  v_table_number text;
begin
  if v_actor_id is not null then
    select coalesce(p.full_name, 'Guest device')
      into v_actor_name
      from public.user_profiles as p
     where p.id = v_actor_id;
  end if;

  select t.table_number
    into v_table_number
    from public.dining_sessions as s
    join public.restaurant_tables as t on t.id = s.table_id
   where s.id = new.dining_session_id;

  if tg_op = 'INSERT' then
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
      coalesce(v_actor_name, 'Guest device'),
      'order.created',
      'order',
      new.id::text,
      coalesce('Table ' || v_table_number, 'Table') || ' placed a new order'
    );
  elsif tg_op = 'UPDATE' and old.status is distinct from new.status then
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
      'order.' || new.status::text,
      'order',
      new.id::text,
      coalesce('Table ' || v_table_number, 'Table') || ' order moved from ' || old.status::text || ' to ' || new.status::text
    );
  end if;

  return new;
end;
$$;

drop trigger if exists orders_audit_trigger on public.orders;

create trigger orders_audit_trigger
after insert or update on public.orders
for each row execute function public.log_order_audit_event();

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
    public.has_permission('manage_tables')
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

  select coalesce(sum(oi.line_subtotal), 0)
    into v_subtotal
    from public.orders as o
    join public.order_items as oi on oi.order_id = o.id
   where o.dining_session_id = p_session_id;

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
    'Recorded ' || p_method::text || ' payment of PHP ' || to_char(v_total_due, 'FM999999990.00') || ' for ' || coalesce(v_table_number, 'Table')
  );

  return v_payment_id;
end;
$$;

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
  from unnest(permissions || array['view_reports']::text[]) as perm
)
where role = 'admin';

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

alter table public.payments enable row level security;
alter table public.audit_events enable row level security;

create policy "Permitted staff can view payments"
on public.payments
for select to authenticated
using (
  public.has_permission('view_reports')
  or public.has_permission('manage_tables')
  or public.current_app_role() = 'admin'
);

create policy "Permitted staff can view audit events"
on public.audit_events
for select to authenticated
using (
  public.has_permission('view_reports')
  or public.current_app_role() = 'admin'
);

grant usage on type public.payment_method to authenticated;

grant select (
  id,
  dining_session_id,
  recorded_by,
  method,
  amount_due_snapshot,
  amount_received,
  change_given,
  reference_number,
  recorded_at
) on public.payments to authenticated;

grant select (
  id,
  actor_user_id,
  actor_name,
  action,
  entity_type,
  entity_id,
  details,
  created_at
) on public.audit_events to authenticated;

revoke all on function public.log_order_audit_event()
  from public, anon, authenticated;
revoke all on function public.record_session_payment(uuid, public.payment_method, numeric, text)
  from public, anon, authenticated;

grant execute on function public.record_session_payment(uuid, public.payment_method, numeric, text)
  to authenticated;

commit;
