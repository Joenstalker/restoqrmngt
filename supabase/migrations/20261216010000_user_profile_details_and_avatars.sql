begin;

alter table public.user_profiles
  add column if not exists phone text
    check (phone is null or char_length(btrim(phone)) between 5 and 30),
  add column if not exists bio text
    check (bio is null or char_length(btrim(bio)) <= 500),
  add column if not exists avatar_path text
    check (
      avatar_path is null
      or avatar_path ~ '^[0-9a-f-]{36}/[0-9a-f-]+\.(jpg|jpeg|png|webp)$'
    );

grant select (phone, bio, avatar_path, updated_at)
  on public.user_profiles to authenticated;

grant update (full_name, phone, bio, avatar_path)
  on public.user_profiles to authenticated;

drop policy if exists "Active staff can update their own profile details"
  on public.user_profiles;

create policy "Active staff can update their own profile details"
on public.user_profiles
for update to authenticated
using (
  id = (select auth.uid())
  and is_active = true
  and public.current_app_role() is not null
)
with check (
  id = (select auth.uid())
  and is_active = true
  and public.current_app_role() is not null
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-avatars',
  'profile-avatars',
  false,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Profile avatars are readable by owner or admin"
  on storage.objects;

create policy "Profile avatars are readable by owner or admin"
on storage.objects
for select to authenticated
using (
  bucket_id = 'profile-avatars'
  and public.current_app_role() is not null
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or public.current_app_role() = 'admin'
  )
);

drop policy if exists "Staff can upload their own profile avatar"
  on storage.objects;

create policy "Staff can upload their own profile avatar"
on storage.objects
for insert to authenticated
with check (
  bucket_id = 'profile-avatars'
  and public.current_app_role() is not null
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Staff can update their own profile avatar"
  on storage.objects;

create policy "Staff can update their own profile avatar"
on storage.objects
for update to authenticated
using (
  bucket_id = 'profile-avatars'
  and public.current_app_role() is not null
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'profile-avatars'
  and public.current_app_role() is not null
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Staff can delete their own profile avatar"
  on storage.objects;

create policy "Staff can delete their own profile avatar"
on storage.objects
for delete to authenticated
using (
  bucket_id = 'profile-avatars'
  and public.current_app_role() is not null
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

commit;
