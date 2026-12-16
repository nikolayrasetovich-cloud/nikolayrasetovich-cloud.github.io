-- TTFBB Blog owner/admin access. Run in Supabase SQL Editor.
-- First create the owner in Authentication -> Users.
-- Replace OWNER_AUTH_USER_UUID with that user's UUID before running.

create table if not exists public.ttfbb_blog_settings (
  singleton boolean primary key default true check (singleton),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  updated_at timestamptz not null default now()
);
alter table public.ttfbb_blog_settings enable row level security;
revoke all on public.ttfbb_blog_settings from anon, authenticated;

create or replace function public.is_ttfbb_blog_owner()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.ttfbb_blog_settings s
    where s.singleton = true and s.owner_user_id = (select auth.uid()));
$$;
revoke all on function public.is_ttfbb_blog_owner() from public;
grant execute on function public.is_ttfbb_blog_owner() to authenticated;

insert into public.ttfbb_blog_settings(singleton,owner_user_id)
values (true,'OWNER_AUTH_USER_UUID')
on conflict (singleton) do update set owner_user_id=excluded.owner_user_id,updated_at=now();

grant insert, update, delete on public.ttfbb_blog_posts to authenticated;

drop policy if exists "TTFBB owner can read all blog posts" on public.ttfbb_blog_posts;
create policy "TTFBB owner can read all blog posts" on public.ttfbb_blog_posts for select to authenticated using (public.is_ttfbb_blog_owner());
drop policy if exists "TTFBB owner can create blog posts" on public.ttfbb_blog_posts;
create policy "TTFBB owner can create blog posts" on public.ttfbb_blog_posts for insert to authenticated with check (public.is_ttfbb_blog_owner());
drop policy if exists "TTFBB owner can update blog posts" on public.ttfbb_blog_posts;
create policy "TTFBB owner can update blog posts" on public.ttfbb_blog_posts for update to authenticated using (public.is_ttfbb_blog_owner()) with check (public.is_ttfbb_blog_owner());
drop policy if exists "TTFBB owner can delete blog posts" on public.ttfbb_blog_posts;
create policy "TTFBB owner can delete blog posts" on public.ttfbb_blog_posts for delete to authenticated using (public.is_ttfbb_blog_owner());

drop policy if exists "TTFBB owner can upload blog media" on storage.objects;
create policy "TTFBB owner can upload blog media" on storage.objects for insert to authenticated with check (bucket_id='ttfbb-blog-media' and (storage.foldername(name))[1]=(select auth.uid())::text and public.is_ttfbb_blog_owner());
drop policy if exists "TTFBB owner can delete blog media" on storage.objects;
create policy "TTFBB owner can delete blog media" on storage.objects for delete to authenticated using (bucket_id='ttfbb-blog-media' and (storage.foldername(name))[1]=(select auth.uid())::text and public.is_ttfbb_blog_owner());

update storage.buckets set file_size_limit=20971520,allowed_mime_types=array['image/jpeg','image/png','image/webp','image/gif'] where id='ttfbb-blog-media';
