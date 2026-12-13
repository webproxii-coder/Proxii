-- Proxii HUB hardened Supabase schema

create table if not exists public.websites (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  url text not null,
  description text not null check (char_length(description) between 1 and 1000),
  category text not null check (char_length(category) between 1 and 50),
  logo_url text,
  is_approved boolean not null default false,
  submitted_by text,
  created_at timestamptz not null default now()
);

alter table public.websites add column if not exists submitted_by text;
alter table public.websites enable row level security;

create table if not exists public.hub_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[a-zA-Z0-9_-]{3,30}$'),
  created_at timestamptz not null default now()
);

alter table public.hub_profiles enable row level security;

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.app_admins enable row level security;

create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $is_app_admin$
  select exists (
    select 1 from public.app_admins
    where user_id = auth.uid()
  );
$is_app_admin$;

create or replace function public.create_hub_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $create_hub_profile$
declare
  proposed_username text;
begin
  proposed_username := coalesce(nullif(trim(new.raw_user_meta_data->>'username'), ''), split_part(new.email, '@', 1));
  insert into public.hub_profiles (id, username)
  values (new.id, proposed_username)
  on conflict (id) do update set username = excluded.username;
  return new;
end;
$create_hub_profile$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.create_hub_profile();

create or replace function public.prepare_website_submission()
returns trigger
language plpgsql
security definer
set search_path = public
as $prepare_website_submission$
declare
  submitter text;
begin
  submitter := (
    select username from public.hub_profiles
    where id = auth.uid()
  );

  if public.is_app_admin() then
    new.is_approved := coalesce(new.is_approved, false);
    new.submitted_by := null;
  else
    new.is_approved := false;
    new.submitted_by := submitter;
  end if;
  return new;
end;
$prepare_website_submission$;

drop trigger if exists prepare_website_submission_trigger on public.websites;
create trigger prepare_website_submission_trigger
before insert or update on public.websites
for each row execute function public.prepare_website_submission();

create or replace function public.validate_website_url()
returns trigger
language plpgsql
immutable
as $validate_website_url$
begin
  if new.url !~ '^https?://' then
    raise exception 'Only HTTP and HTTPS URLs are allowed';
  end if;
  return new;
end;
$validate_website_url$;

drop trigger if exists validate_website_url_trigger on public.websites;
create trigger validate_website_url_trigger
before insert or update of url on public.websites
for each row execute function public.validate_website_url();

-- Remove legacy policies and account table left by earlier versions.
drop policy if exists "Anyone can read approved websites" on public.websites;
drop policy if exists "Anyone can submit pending websites" on public.websites;
drop policy if exists "Admin client can read all websites" on public.websites;
drop policy if exists "Admin client can approve and edit websites" on public.websites;
drop policy if exists "Admin client can insert approved websites" on public.websites;
drop policy if exists "Admin client can delete websites" on public.websites;

drop policy if exists "Public logo uploads" on storage.objects;
drop policy if exists "Public logo reads" on storage.objects;
drop policy if exists "Public logo updates" on storage.objects;
drop policy if exists "Public logo deletions" on storage.objects;

drop table if exists public.hub_users cascade;

drop policy if exists "Public can read approved websites" on public.websites;
create policy "Public can read approved websites"
on public.websites for select
using (is_approved = true);

drop policy if exists "Authenticated users can submit pending websites" on public.websites;
create policy "Authenticated users can submit pending websites"
on public.websites for insert
to authenticated
with check (auth.uid() is not null);

drop policy if exists "Admins can read all websites" on public.websites;
create policy "Admins can read all websites"
on public.websites for select
to authenticated
using (public.is_app_admin());

drop policy if exists "Admins can update websites" on public.websites;
create policy "Admins can update websites"
on public.websites for update
to authenticated
using (public.is_app_admin())
with check (public.is_app_admin());

drop policy if exists "Admins can delete websites" on public.websites;
create policy "Admins can delete websites"
on public.websites for delete
to authenticated
using (public.is_app_admin());

drop policy if exists "Admins can insert websites" on public.websites;
create policy "Admins can insert websites"
on public.websites for insert
to authenticated
with check (public.is_app_admin());

drop policy if exists "Users can read own profile" on public.hub_profiles;
create policy "Users can read own profile"
on public.hub_profiles for select
to authenticated
using (id = auth.uid());

drop policy if exists "Users can update own profile" on public.hub_profiles;
create policy "Users can update own profile"
on public.hub_profiles for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

drop policy if exists "No public access to app admins" on public.app_admins;
create policy "No public access to app admins"
on public.app_admins for select
to authenticated
using (public.is_app_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'website-logos',
  'website-logos',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public logo reads" on storage.objects;
create policy "Public logo reads"
on storage.objects for select
to public
using (bucket_id = 'website-logos');

drop policy if exists "Authenticated logo uploads in own folder" on storage.objects;
create policy "Authenticated logo uploads in own folder"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'website-logos'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Owner or admin can update logos" on storage.objects;
create policy "Owner or admin can update logos"
on storage.objects for update
to authenticated
using (
  bucket_id = 'website-logos'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_app_admin()
  )
)
with check (
  bucket_id = 'website-logos'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_app_admin()
  )
);

drop policy if exists "Owner or admin can delete logos" on storage.objects;
create policy "Owner or admin can delete logos"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'website-logos'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_app_admin()
  )
);

drop policy if exists "Admins can read all profiles" on public.hub_profiles;
create policy "Admins can read all profiles"
on public.hub_profiles for select
to authenticated
using (public.is_app_admin());
