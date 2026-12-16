-- Run after creating the author account in Supabase Auth.
-- Replace the UUID below with the author's Auth user ID.
-- This assigns existing Telegram-imported posts to the blog owner.
alter table public.ttfbb_blog_posts
  add column if not exists owner_id uuid references auth.users(id) on delete set null;

-- Manual editor-created posts do not have Telegram identifiers.
alter table public.ttfbb_blog_posts alter column telegram_chat_id drop not null;
alter table public.ttfbb_blog_posts alter column telegram_message_id drop not null;

-- Existing imported posts can be assigned to the owner once their Auth account exists:
-- update public.ttfbb_blog_posts
-- set owner_id = 'REPLACE_WITH_AUTH_USER_UUID'
-- where owner_id is null;

create index if not exists ttfbb_blog_posts_owner_idx
  on public.ttfbb_blog_posts(owner_id, updated_at desc);

drop policy if exists "Blog owners can read their own posts" on public.ttfbb_blog_posts;
create policy "Blog owners can read their own posts"
  on public.ttfbb_blog_posts for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "Blog owners can create their own posts" on public.ttfbb_blog_posts;
create policy "Blog owners can create their own posts"
  on public.ttfbb_blog_posts for insert to authenticated
  with check (owner_id = (select auth.uid()));

drop policy if exists "Blog owners can update their own posts" on public.ttfbb_blog_posts;
create policy "Blog owners can update their own posts"
  on public.ttfbb_blog_posts for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "Blog owners can delete their own posts" on public.ttfbb_blog_posts;
create policy "Blog owners can delete their own posts"
  on public.ttfbb_blog_posts for delete to authenticated
  using (owner_id = (select auth.uid()));

grant select, insert, update, delete on public.ttfbb_blog_posts to authenticated;

-- Files are stored in a folder named after the authenticated user's UUID.
drop policy if exists "Blog owners upload media to their folder" on storage.objects;
create policy "Blog owners upload media to their folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'ttfbb-blog-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Blog owners update media in their folder" on storage.objects;
create policy "Blog owners update media in their folder"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'ttfbb-blog-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id = 'ttfbb-blog-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Blog owners delete media in their folder" on storage.objects;
create policy "Blog owners delete media in their folder"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'ttfbb-blog-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );
