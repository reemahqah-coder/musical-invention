-- FASL: images inside papers. Paste into Supabase > SQL Editor > New query, then press Run. Safe to run again.

-- 1) Each paper can hold one image (path in the private bucket)
alter table public.entries add column if not exists image_path text;

-- 2) Private storage bucket for images: path = {user_id}/{entry_id}-{stamp}.jpg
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

-- 3) Ask the API to notice the new column right away
notify pgrst, 'reload schema';
