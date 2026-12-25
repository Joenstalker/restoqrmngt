begin;

-- 1. Automatically complete non-cancelled orders, end the customer's dining session,
--    revoke guest memberships/tokens, and release the table when payment is recorded.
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

  if exists (
    select 1
    from public.payments as pay
    where pay.dining_session_id = p_session_id
  ) then
    raise exception 'Payment has already been recorded for this session'
      using errcode = '23505';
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

  -- Complete all remaining non-cancelled items & orders for the paid session.
  update public.order_items as oi
     set item_status = 'completed'
    from public.orders as o
   where oi.order_id = o.id
     and o.dining_session_id = p_session_id
     and o.status not in ('completed', 'cancelled')
     and oi.item_status not in ('completed', 'cancelled');

  update public.orders
     set status = 'completed'
   where dining_session_id = p_session_id
     and status not in ('completed', 'cancelled');

  -- Close the dining session so the customer's session ends immediately.
  update public.dining_sessions
     set status = 'closed',
         closed_at = coalesce(closed_at, now()),
         idle_expires_at = null
   where id = p_session_id
     and status = 'active';

  -- Revoke guest memberships & join tokens (also reinforced by close trigger).
  update public.dining_session_members
     set revoked_at = coalesce(revoked_at, now())
   where session_id = p_session_id
     and revoked_at is null;

  update public.session_access_tokens
     set revoked_at = coalesce(revoked_at, now())
   where session_id = p_session_id
     and revoked_at is null;

  -- Auto-release the table so the printed QR code is immediately scannable again.
  if v_session.table_id is not null then
    update public.restaurant_tables as rt
       set status = 'available'
     where rt.id = v_session.table_id
       and not exists (
         select 1
         from public.dining_sessions as active_s
         where active_s.table_id = rt.id
           and active_s.status = 'active'
       );
  end if;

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
    coalesce(v_actor_name, 'Reception'),
    'payment.recorded',
    'payment',
    v_payment_id::text,
    'Recorded ' || p_method::text || ' payment (' || v_clean_ref || ') of PHP ' || to_char(v_total_due, 'FM999999990.00') || ' for ' || coalesce(v_table_number, 'Table') || ' — session closed and table released'
  );

  return v_payment_id;
end;
$$;

-- 2. Publish dining_sessions updates over Supabase Realtime so customer devices
--    detect session closure immediately even if no order row changed.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'dining_sessions'
  ) then
    alter publication supabase_realtime add table public.dining_sessions;
  end if;
end;
$$;

commit;
