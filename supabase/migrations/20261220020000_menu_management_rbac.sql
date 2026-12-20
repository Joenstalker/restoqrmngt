begin;

-- 1. Expand default_role_permissions with granular menu management permissions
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
      'menu_view',
      'menu_create',
      'menu_edit',
      'menu_availability',
      'menu_delete',
      'manage_settings',
      'view_reports',
      'order_confirm',
      'order_cancel',
      'order_prepare',
      'order_ready',
      'order_serve',
      'order_payment',
      'order_complete'
    ]::text[]
    when 'staff' then array[
      'manage_tables',
      'view_kitchen',
      'order_confirm',
      'order_cancel',
      'order_serve',
      'order_payment',
      'order_complete'
    ]::text[]
    when 'kitchen' then array[
      'view_kitchen',
      'order_prepare',
      'order_ready'
    ]::text[]
  end;
$$;

-- Backfill any existing profile that already has manage_menu or is admin
update public.user_profiles
set permissions = (
  select coalesce(array_agg(distinct perm), '{}'::text[])
  from unnest(
    permissions || array[
      'menu_view',
      'menu_create',
      'menu_edit',
      'menu_availability',
      'menu_delete'
    ]::text[]
  ) as perm
)
where role = 'admin'
   or 'manage_menu' = any(permissions);

-- 2. Include granular menu permissions in RBAC admin RPCs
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
    'menu_view',
    'menu_create',
    'menu_edit',
    'menu_availability',
    'menu_delete',
    'manage_settings',
    'view_reports',
    'order_confirm',
    'order_cancel',
    'order_prepare',
    'order_ready',
    'order_serve',
    'order_payment',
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
    'menu_view',
    'menu_create',
    'menu_edit',
    'menu_availability',
    'menu_delete',
    'manage_settings',
    'view_reports',
    'order_confirm',
    'order_cancel',
    'order_prepare',
    'order_ready',
    'order_serve',
    'order_payment',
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

-- 3. Granular RLS policies for categories and menu_items
drop policy if exists "Active categories are publicly readable" on public.categories;
create policy "Active categories are publicly readable"
on public.categories
for select to anon, authenticated
using (
  is_active = true
  or public.has_permission('manage_menu')
  or public.has_permission('menu_view')
  or public.has_permission('menu_create')
  or public.has_permission('menu_edit')
  or public.has_permission('menu_availability')
  or public.has_permission('menu_delete')
);

drop policy if exists "Permitted staff can create categories" on public.categories;
create policy "Permitted staff can create categories"
on public.categories
for insert to authenticated
with check (
  public.has_permission('menu_create')
  or public.has_permission('manage_menu')
);

drop policy if exists "Permitted staff can update categories" on public.categories;
create policy "Permitted staff can update categories"
on public.categories
for update to authenticated
using (
  public.has_permission('menu_edit')
  or public.has_permission('manage_menu')
)
with check (
  public.has_permission('menu_edit')
  or public.has_permission('manage_menu')
);

grant delete on public.categories to authenticated;

drop policy if exists "Permitted staff can delete categories" on public.categories;
create policy "Permitted staff can delete categories"
on public.categories
for delete to authenticated
using (
  public.has_permission('menu_delete')
  or public.has_permission('manage_menu')
);

drop policy if exists "Available menu items are publicly readable" on public.menu_items;
create policy "Available menu items are publicly readable"
on public.menu_items
for select to anon, authenticated
using (
  (is_active = true and is_available = true)
  or public.has_permission('manage_menu')
  or public.has_permission('menu_view')
  or public.has_permission('menu_create')
  or public.has_permission('menu_edit')
  or public.has_permission('menu_availability')
  or public.has_permission('menu_delete')
);

drop policy if exists "Permitted staff can create menu items" on public.menu_items;
create policy "Permitted staff can create menu items"
on public.menu_items
for insert to authenticated
with check (
  public.has_permission('menu_create')
  or public.has_permission('manage_menu')
);

drop policy if exists "Permitted staff can update menu items" on public.menu_items;
create policy "Permitted staff can update menu items"
on public.menu_items
for update to authenticated
using (
  public.has_permission('menu_edit')
  or public.has_permission('menu_availability')
  or public.has_permission('manage_menu')
)
with check (
  public.has_permission('menu_edit')
  or public.has_permission('menu_availability')
  or public.has_permission('manage_menu')
);

grant delete on public.menu_items to authenticated;

drop policy if exists "Permitted staff can delete menu items" on public.menu_items;
create policy "Permitted staff can delete menu items"
on public.menu_items
for delete to authenticated
using (
  public.has_permission('menu_delete')
  or public.has_permission('manage_menu')
);

-- 4. Update menu-images storage policies for granular menu permissions
drop policy if exists "Permitted staff can upload menu images"
  on storage.objects;
create policy "Permitted staff can upload menu images"
on storage.objects
for insert to authenticated
with check (
  bucket_id = 'menu-images'
  and (
    public.has_permission('menu_create')
    or public.has_permission('menu_edit')
    or public.has_permission('manage_menu')
    or public.has_permission('manage_settings')
  )
);

drop policy if exists "Permitted staff can update menu images"
  on storage.objects;
create policy "Permitted staff can update menu images"
on storage.objects
for update to authenticated
using (
  bucket_id = 'menu-images'
  and (
    public.has_permission('menu_edit')
    or public.has_permission('manage_menu')
    or public.has_permission('manage_settings')
  )
)
with check (
  bucket_id = 'menu-images'
  and (
    public.has_permission('menu_edit')
    or public.has_permission('manage_menu')
    or public.has_permission('manage_settings')
  )
);

drop policy if exists "Permitted staff can delete menu images"
  on storage.objects;
create policy "Permitted staff can delete menu images"
on storage.objects
for delete to authenticated
using (
  bucket_id = 'menu-images'
  and (
    public.has_permission('menu_edit')
    or public.has_permission('menu_delete')
    or public.has_permission('manage_menu')
    or public.has_permission('manage_settings')
  )
);

commit;
