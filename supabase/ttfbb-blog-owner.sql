-- Run after creating the single owner account in Supabase Auth.
-- Replace the UUID below with the owner's Auth user ID before running.
-- Existing Telegram posts are assigned to this account.

alter table public.ttfbb_blog_posts
  add column if not exists owner_id uuid references auth.users(id) on delete set null;
alter table public.ttfbb_blog_posts alter column telegram_chat_id drop not null;
alter table public.ttfbb_blog_posts alter column telegram_message_id drop not null;

create table if not exists public.ttfbb_blog_settings (
  singleton boolean primary key default true check (singleton = true),
  owner_id uuid not null references auth.users(id) on delete restrict
);
alter table public.ttfbb_blog_settings enable row level security;
revoke all on public.ttfbb_blog_settings from anon, authenticated;

insert into public.ttfbb_blog_settings(singleton, owner_id)
values (true, 'REPLACE_WITH_AUTH_USER_UUID')
on conflict (singleton) do update set owner_id = excluded.owner_id;

create or replace function public.is_ttfbb_blog_owner()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1 from public.ttfbb_blog_settings
    where singleton = true and owner_id = auth.uid()
  );
$$;
revoke all on function public.is_ttfbb_blog_owner() from public;
grant execute on function public.is_ttfbb_blog_owner() to authenticated;

update public.ttfbb_blog_posts
set owner_id = (select owner_id from public.ttfbb_blog_settings where singleton = true)
where owner_id is null;

create index if not exists ttfbb_blog_posts_owner_idx
  on public.ttfbb_blog_posts(owner_id, updated_at desc);

drop policy if exists "Blog owners can read their own posts" on public.ttfbb_blog_posts;
create policy "Blog owner can read private posts"
  on public.ttfbb_blog_posts for select to authenticated
  using (public.is_ttfbb_blog_owner());

drop policy if exists "Blog owners can create their own posts" on public.ttfbb_blog_posts;
create policy "Only blog owner can create posts"
  on public.ttfbb_blog_posts for insert to authenticated
  with check (public.is_ttfbb_blog_owner() and owner_id = (select auth.uid()));

drop policy if exists "Blog owners can update their own posts" on public.ttfbb_blog_posts;
create policy "Only blog owner can update posts"
  on public.ttfbb_blog_posts for update to authenticated
  using (public.is_ttfbb_blog_owner() and owner_id = (select auth.uid()))
  with check (public.is_ttfbb_blog_owner() and owner_id = (select auth.uid()));

drop policy if exists "Blog owners can delete their own posts" on public.ttfbb_blog_posts;
create policy "Only blog owner can delete posts"
  on public.ttfbb_blog_posts for delete to authenticated
  using (public.is_ttfbb_blog_owner() and owner_id = (select auth.uid()));

grant select, insert, update, delete on public.ttfbb_blog_posts to authenticated;

drop policy if exists "Blog owners upload media to their folder" on storage.objects;
create policy "Only blog owner uploads blog media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'ttfbb-blog-media'
    and public.is_ttfbb_blog_owner()
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Blog owners update media in their folder" on storage.objects;
create policy "Only blog owner updates blog media"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'ttfbb-blog-media'
    and public.is_ttfbb_blog_owner()
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id = 'ttfbb-blog-media'
    and public.is_ttfbb_blog_owner()
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Blog owners delete media in their folder" on storage.objects;
create policy "Only blog owner deletes blog media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'ttfbb-blog-media'
    and public.is_ttfbb_blog_owner()
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );
