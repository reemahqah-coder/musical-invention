-- FASL (فَصْل) backend setup for Supabase.
-- Paste this whole file into Supabase > SQL Editor > New query, then press Run. Safe to run again.

-- 1) Profiles: one row per user
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  ui_language text not null default 'ar' check (ui_language in ('ar','en')),
  theme text not null default 'auto' check (theme in ('light','dark','auto')),
  pin_hash text,
  chapter_titles jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2) Entries: papers (text) and cassettes (audio)
create table if not exists public.entries (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  type text not null check (type in ('text','audio')),
  title text,
  body text,
  audio_path text,
  image_path text,
  duration_sec integer,
  is_favorite boolean not null default false,
  created_at timestamptz not null,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);
create index if not exists entries_user_updated on public.entries(user_id, updated_at);

-- 3) Row level security: each person sees only their own rows
alter table public.profiles enable row level security;
alter table public.entries enable row level security;

drop policy if exists "own profile read" on public.profiles;
drop policy if exists "own profile write" on public.profiles;
drop policy if exists "own profile insert" on public.profiles;
create policy "own profile read" on public.profiles for select using (auth.uid() = id);
create policy "own profile insert" on public.profiles for insert with check (auth.uid() = id);
create policy "own profile write" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "own entries" on public.entries;
create policy "own entries" on public.entries for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 4) Create the profile automatically on sign-up (name comes from the sign-up form)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, ui_language)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'display_name', ''),
          coalesce(nullif(new.raw_user_meta_data->>'ui_language',''), 'ar'))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5) Private storage bucket for recordings: path = {user_id}/{entry_id}.webm
insert into storage.buckets (id, name, public) values ('audio','audio', false)
  on conflict (id) do nothing;

drop policy if exists "audio own read" on storage.objects;
drop policy if exists "audio own insert" on storage.objects;
drop policy if exists "audio own update" on storage.objects;
drop policy if exists "audio own delete" on storage.objects;
create policy "audio own read" on storage.objects for select
  using (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "audio own insert" on storage.objects for insert
  with check (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "audio own update" on storage.objects for update
  using (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "audio own delete" on storage.objects for delete
  using (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text);

-- 5b) Images inside papers (also adds the column on older setups)
alter table public.entries add column if not exists image_path text;
insert into storage.buckets (id, name, public) values ('images','images', false)
  on conflict (id) do nothing;
drop policy if exists "images own read" on storage.objects;
drop policy if exists "images own insert" on storage.objects;
drop policy if exists "images own update" on storage.objects;
drop policy if exists "images own delete" on storage.objects;
create policy "images own read" on storage.objects for select
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "images own insert" on storage.objects for insert
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "images own update" on storage.objects for update
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "images own delete" on storage.objects for delete
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);

-- 6) Delete account: the app first removes the person's audio files and images, then calls this.
--    Deleting the auth user cascades to profiles and entries.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
