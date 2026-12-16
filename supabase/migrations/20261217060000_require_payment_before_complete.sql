begin;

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
    'Recorded ' || p_method::text || ' payment (' || v_clean_ref || ') of PHP ' || to_char(v_total_due, 'FM999999990.00') || ' for ' || coalesce(v_table_number, 'Table')
  );

  return v_payment_id;
end;
$$;

create or replace function public.update_order_item_status(
  p_order_item_id uuid,
  p_next_status public.order_status
)
returns public.order_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.order_items%rowtype;
  v_session_id uuid;
  v_required_permission text;
begin
  select oi.*
    into v_item
    from public.order_items as oi
    where oi.id = p_order_item_id
    for update;

  if not found then
    raise exception 'Order item not found'
      using errcode = 'P0002';
  end if;

  if v_item.item_status = 'pending' and p_next_status = 'accepted' then
    v_required_permission := 'order_confirm';
  elsif v_item.item_status = 'accepted' and p_next_status = 'preparing' then
    v_required_permission := 'order_prepare';
  elsif v_item.item_status = 'preparing' and p_next_status = 'ready' then
    v_required_permission := 'order_ready';
  elsif v_item.item_status = 'ready' and p_next_status = 'served' then
    v_required_permission := 'order_serve';
  elsif v_item.item_status = 'served' and p_next_status = 'completed' then
    v_required_permission := 'order_complete';
  else
    raise exception 'Dish was already updated or transition is not allowed'
      using errcode = 'P0001';
  end if;

  if not public.has_permission(v_required_permission) then
    raise exception 'You do not have permission for this order stage'
      using errcode = '42501';
  end if;

  if p_next_status = 'completed' then
    select o.dining_session_id
      into v_session_id
      from public.orders as o
     where o.id = v_item.order_id;

    if not exists (
      select 1
      from public.payments as pay
      where pay.dining_session_id = v_session_id
    ) then
      raise exception 'Payment (Cash or Card) must be recorded before completing this order'
        using errcode = 'P0001';
    end if;
  end if;

  update public.order_items
     set item_status = p_next_status
   where id = p_order_item_id;

  return public.sync_order_status_and_release(v_item.order_id);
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

  if p_next_status = 'completed' then
    if not exists (
      select 1
      from public.payments as pay
      where pay.dining_session_id = v_order.dining_session_id
    ) then
      raise exception 'Payment (Cash or Card) must be recorded before completing this order'
        using errcode = 'P0001';
    end if;
  end if;

  update public.order_items
     set item_status = p_next_status
   where order_id = p_order_id
     and public.order_status_rank(item_status) < public.order_status_rank(p_next_status);

  return public.sync_order_status_and_release(p_order_id);
end;
$$;

commit;
