begin;

create type public.service_charge_type as enum ('none', 'percentage', 'fixed');

create table public.restaurant_settings (
  id smallint primary key default 1 check (id = 1),
  restaurant_name text not null default 'Restaurant'
    check (char_length(btrim(restaurant_name)) between 1 and 120),
  tagline text not null default 'Good food, one tap away.'
    check (char_length(btrim(tagline)) <= 200),
  logo_path text,
  address text not null default 'Malaybalay City, Bukidnon'
    check (char_length(btrim(address)) <= 240),
  contact_phone text,
  contact_email text,
  operating_hours text not null default 'Daily · 10:00 AM – 9:00 PM'
    check (char_length(btrim(operating_hours)) <= 160),
  currency text not null default 'PHP' check (currency = 'PHP'),
  timezone text not null default 'Asia/Manila',
  service_charge_type public.service_charge_type not null default 'none',
  service_charge_value numeric(10, 2) not null default 0
    check (service_charge_value >= 0),
  updated_by uuid references public.user_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.restaurant_settings (id)
values (1)
on conflict (id) do nothing;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text,
  price numeric(10, 2) not null check (price > 0),
  image_path text,
  is_available boolean not null default true,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index menu_items_category_available_idx
  on public.menu_items (category_id, is_active, is_available, sort_order);

create trigger restaurant_settings_set_updated_at
before update on public.restaurant_settings
for each row execute function public.set_updated_at();

create trigger categories_set_updated_at
before update on public.categories
for each row execute function public.set_updated_at();

create trigger menu_items_set_updated_at
before update on public.menu_items
for each row execute function public.set_updated_at();

alter table public.restaurant_settings enable row level security;
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;

create policy "Restaurant settings are publicly readable"
on public.restaurant_settings
for select to anon, authenticated
using (true);

create policy "Permitted staff can update restaurant settings"
on public.restaurant_settings
for update to authenticated
using (public.has_permission('manage_settings'))
with check (public.has_permission('manage_settings'));

create policy "Active categories are publicly readable"
on public.categories
for select to anon, authenticated
using (
  is_active = true
  or public.has_permission('manage_menu')
);

create policy "Permitted staff can create categories"
on public.categories
for insert to authenticated
with check (public.has_permission('manage_menu'));

create policy "Permitted staff can update categories"
on public.categories
for update to authenticated
using (public.has_permission('manage_menu'))
with check (public.has_permission('manage_menu'));

create policy "Available menu items are publicly readable"
on public.menu_items
for select to anon, authenticated
using (
  (is_active = true and is_available = true)
  or public.has_permission('manage_menu')
);

create policy "Permitted staff can create menu items"
on public.menu_items
for insert to authenticated
with check (public.has_permission('manage_menu'));

create policy "Permitted staff can update menu items"
on public.menu_items
for update to authenticated
using (public.has_permission('manage_menu'))
with check (public.has_permission('manage_menu'));

grant usage on type public.service_charge_type to anon, authenticated;

grant select (
  id,
  restaurant_name,
  tagline,
  logo_path,
  address,
  contact_phone,
  contact_email,
  operating_hours,
  currency,
  timezone,
  service_charge_type,
  service_charge_value
) on public.restaurant_settings to anon, authenticated;

grant update (
  restaurant_name,
  tagline,
  logo_path,
  address,
  contact_phone,
  contact_email,
  operating_hours,
  service_charge_type,
  service_charge_value,
  updated_by
) on public.restaurant_settings to authenticated;

grant select (id, name, slug, sort_order, is_active, created_at, updated_at)
  on public.categories to anon, authenticated;
grant insert (name, slug, sort_order, is_active)
  on public.categories to authenticated;
grant update (name, slug, sort_order, is_active)
  on public.categories to authenticated;

grant select (
  id,
  category_id,
  name,
  description,
  price,
  image_path,
  is_available,
  is_active,
  sort_order,
  created_at,
  updated_at
) on public.menu_items to anon, authenticated;

grant insert (
  category_id,
  name,
  description,
  price,
  image_path,
  is_available,
  is_active,
  sort_order
) on public.menu_items to authenticated;

grant update (
  category_id,
  name,
  description,
  price,
  image_path,
  is_available,
  is_active,
  sort_order
) on public.menu_items to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'menu-images',
  'menu-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Menu images are publicly readable"
  on storage.objects;

create policy "Menu images are publicly readable"
on storage.objects
for select to anon, authenticated
using (bucket_id = 'menu-images');

drop policy if exists "Permitted staff can upload menu images"
  on storage.objects;

create policy "Permitted staff can upload menu images"
on storage.objects
for insert to authenticated
with check (
  bucket_id = 'menu-images'
  and (
    public.has_permission('manage_menu')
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
    public.has_permission('manage_menu')
    or public.has_permission('manage_settings')
  )
)
with check (
  bucket_id = 'menu-images'
  and (
    public.has_permission('manage_menu')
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
    public.has_permission('manage_menu')
    or public.has_permission('manage_settings')
  )
);

commit;
