begin;

create type public.order_status as enum (
  'pending',
  'accepted',
  'preparing',
  'ready',
  'served',
  'completed'
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  dining_session_id uuid not null references public.dining_sessions (id) on delete cascade,
  submitted_by_auth_user_id uuid not null references auth.users (id),
  status public.order_status not null default 'pending',
  client_submission_id uuid not null,
  notes text check (notes is null or char_length(btrim(notes)) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dining_session_id, client_submission_id)
);

create index orders_session_created_idx
  on public.orders (dining_session_id, created_at desc);

create index orders_status_created_idx
  on public.orders (status, created_at asc);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  menu_item_id uuid not null references public.menu_items (id) on delete restrict,
  item_name_snapshot text not null,
  unit_price_snapshot numeric(10, 2) not null check (unit_price_snapshot > 0),
  quantity integer not null check (quantity > 0 and quantity <= 99),
  line_subtotal numeric(10, 2) not null check (line_subtotal > 0),
  created_at timestamptz not null default now()
);

create index order_items_order_id_idx
  on public.order_items (order_id);

create trigger orders_set_updated_at
before update on public.orders
for each row execute function public.set_updated_at();

create or replace function public.create_guest_order(
  p_session_id uuid,
  p_client_submission_id uuid,
  p_items jsonb,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_session_status public.dining_session_status;
  v_existing_order_id uuid;
  v_order_id uuid;
  v_elem jsonb;
  v_menu_item_id uuid;
  v_quantity integer;
  v_item_name text;
  v_item_price numeric(10, 2);
  v_clean_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_inserted_count integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Select at least one menu item'
      using errcode = '22023';
  end if;

  if v_clean_notes is not null and char_length(v_clean_notes) > 300 then
    raise exception 'Order notes must be 300 characters or fewer'
      using errcode = '22023';
  end if;

  select s.status
    into v_session_status
    from public.dining_sessions as s
    where s.id = p_session_id
    for update;

  if not found then
    raise exception 'Dining session not found'
      using errcode = 'P0002';
  end if;

  if v_session_status <> 'active' then
    raise exception 'This dining session is no longer accepting orders'
      using errcode = 'P0001';
  end if;

  if not public.is_active_session_member(p_session_id) then
    raise exception 'Active table session membership required'
      using errcode = '42501';
  end if;

  select o.id
    into v_existing_order_id
    from public.orders as o
    where o.dining_session_id = p_session_id
      and o.client_submission_id = p_client_submission_id;

  if found then
    return v_existing_order_id;
  end if;

  insert into public.orders (
    dining_session_id,
    submitted_by_auth_user_id,
    status,
    client_submission_id,
    notes
  )
  values (
    p_session_id,
    v_user_id,
    'pending',
    p_client_submission_id,
    v_clean_notes
  )
  returning id into v_order_id;

  for v_elem in select * from jsonb_array_elements(p_items)
  loop
    v_menu_item_id := (v_elem ->> 'menu_item_id')::uuid;
    v_quantity := (v_elem ->> 'quantity')::integer;

    if v_menu_item_id is null or v_quantity is null or v_quantity <= 0 or v_quantity > 99 then
      raise exception 'Invalid menu item or quantity'
        using errcode = '22023';
    end if;

    select m.name, m.price
      into v_item_name, v_item_price
      from public.menu_items as m
      where m.id = v_menu_item_id
        and m.is_active = true
        and m.is_available = true;

    if not found then
      raise exception 'One or more selected items are unavailable'
        using errcode = 'P0001';
    end if;

    insert into public.order_items (
      order_id,
      menu_item_id,
      item_name_snapshot,
      unit_price_snapshot,
      quantity,
      line_subtotal
    )
    values (
      v_order_id,
      v_menu_item_id,
      v_item_name,
      v_item_price,
      v_quantity,
      round(v_item_price * v_quantity, 2)
    );

    v_inserted_count := v_inserted_count + 1;
  end loop;

  if v_inserted_count = 0 then
    raise exception 'Select at least one menu item'
      using errcode = '22023';
  end if;

  return v_order_id;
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
  v_current_status public.order_status;
  v_allowed boolean := false;
begin
  if not (
    public.has_permission('view_kitchen')
    or public.current_app_role() = 'admin'
  ) then
    raise exception 'Kitchen permission required'
      using errcode = '42501';
  end if;

  select o.status
    into v_current_status
    from public.orders as o
    where o.id = p_order_id
    for update;

  if not found then
    raise exception 'Order not found'
      using errcode = 'P0002';
  end if;

  v_allowed :=
    (v_current_status = 'pending' and p_next_status = 'accepted')
    or (v_current_status = 'accepted' and p_next_status = 'preparing')
    or (v_current_status = 'preparing' and p_next_status = 'ready')
    or (v_current_status = 'ready' and p_next_status = 'served')
    or (v_current_status = 'served' and p_next_status = 'completed');

  if not v_allowed then
    raise exception 'Order status transition is not allowed'
      using errcode = 'P0001';
  end if;

  update public.orders
     set status = p_next_status
   where id = p_order_id;

  return p_next_status;
end;
$$;

alter table public.orders enable row level security;
alter table public.order_items enable row level security;

create policy "Session members and staff can view orders"
on public.orders
for select to authenticated
using (
  public.is_active_session_member(dining_session_id)
  or public.has_permission('view_kitchen')
  or public.has_permission('manage_tables')
  or public.current_app_role() = 'admin'
);

create policy "Session members and staff can view order items"
on public.order_items
for select to authenticated
using (
  exists (
    select 1
    from public.orders as o
    where o.id = order_id
      and (
        public.is_active_session_member(o.dining_session_id)
        or public.has_permission('view_kitchen')
        or public.has_permission('manage_tables')
        or public.current_app_role() = 'admin'
      )
  )
);

grant usage on type public.order_status to authenticated;

grant select (
  id,
  dining_session_id,
  submitted_by_auth_user_id,
  status,
  client_submission_id,
  notes,
  created_at,
  updated_at
) on public.orders to authenticated;

grant select (
  id,
  order_id,
  menu_item_id,
  item_name_snapshot,
  unit_price_snapshot,
  quantity,
  line_subtotal,
  created_at
) on public.order_items to authenticated;

revoke all on function public.create_guest_order(uuid, uuid, jsonb, text)
  from public, anon, authenticated;
revoke all on function public.update_order_status(uuid, public.order_status)
  from public, anon, authenticated;

grant execute on function public.create_guest_order(uuid, uuid, jsonb, text)
  to authenticated;
grant execute on function public.update_order_status(uuid, public.order_status)
  to authenticated;

alter publication supabase_realtime add table public.orders;
alter publication supabase_realtime add table public.order_items;

commit;
