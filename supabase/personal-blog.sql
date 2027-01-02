-- PERSONAL BLOG: posts, multiple media attachments and 24-hour stories.
-- Run once in Supabase SQL Editor. Uses the existing has_site_access() access function.
create table if not exists public.personal_blog_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default 'Николай' check (char_length(author_name) between 1 and 80),
  body text not null default '' check (char_length(body) <= 3000),
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array'),
  created_at timestamptz not null default now(),
  constraint personal_blog_posts_nonempty check (char_length(trim(body)) > 0 or jsonb_array_length(media) > 0)
);
create index if not exists personal_blog_posts_created_idx on public.personal_blog_posts(created_at desc);
create index if not exists personal_blog_posts_user_idx on public.personal_blog_posts(user_id, created_at desc);

create table if not exists public.personal_blog_stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default 'Николай' check (char_length(author_name) between 1 and 80),
  caption text not null default '' check (char_length(caption) <= 180),
  media jsonb not null check (jsonb_typeof(media) = 'object'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);
create index if not exists personal_blog_stories_expires_idx on public.personal_blog_stories(expires_at);

alter table public.personal_blog_posts enable row level security;
alter table public.personal_blog_stories enable row level security;

drop policy if exists "Public can read blog posts" on public.personal_blog_posts;
create policy "Public can read blog posts" on public.personal_blog_posts for select using (true);
drop policy if exists "Site members publish blog posts" on public.personal_blog_posts;
create policy "Site members publish blog posts" on public.personal_blog_posts for insert to authenticated
with check (auth.uid() = user_id and public.has_site_access());
drop policy if exists "Authors update own blog posts" on public.personal_blog_posts;
create policy "Authors update own blog posts" on public.personal_blog_posts for update to authenticated
using (auth.uid() = user_id and public.has_site_access())
with check (auth.uid() = user_id and public.has_site_access());
drop policy if exists "Authors delete own blog posts" on public.personal_blog_posts;
create policy "Authors delete own blog posts" on public.personal_blog_posts for delete to authenticated
using (auth.uid() = user_id and public.has_site_access());

drop policy if exists "Public can read active blog stories" on public.personal_blog_stories;
create policy "Public can read active blog stories" on public.personal_blog_stories for select using (expires_at > now());
drop policy if exists "Site members publish blog stories" on public.personal_blog_stories;
create policy "Site members publish blog stories" on public.personal_blog_stories for insert to authenticated
with check (auth.uid() = user_id and public.has_site_access() and expires_at <= now() + interval '25 hours' and expires_at > now());
drop policy if exists "Authors delete own blog stories" on public.personal_blog_stories;
create policy "Authors delete own blog stories" on public.personal_blog_stories for delete to authenticated
using (auth.uid() = user_id and public.has_site_access());

grant select on public.personal_blog_posts, public.personal_blog_stories to anon, authenticated;
grant insert, update, delete on public.personal_blog_posts to authenticated;
grant insert, delete on public.personal_blog_stories to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values (
  'personal-blog-media',
  'personal-blog-media',
  true,
  104857600,
  array['image/jpeg','image/png','image/webp','image/gif','image/avif','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 104857600,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public reads personal blog media" on storage.objects;
create policy "Public reads personal blog media" on storage.objects for select
using (bucket_id = 'personal-blog-media');

drop policy if exists "Site members upload personal blog media" on storage.objects;
create policy "Site members upload personal blog media" on storage.objects for insert to authenticated
with check (
  bucket_id = 'personal-blog-media'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.has_site_access()
);

drop policy if exists "Site members update own blog media" on storage.objects;
create policy "Site members update own blog media" on storage.objects for update to authenticated
using (bucket_id = 'personal-blog-media' and (storage.foldername(name))[1] = auth.uid()::text and public.has_site_access())
with check (bucket_id = 'personal-blog-media' and (storage.foldername(name))[1] = auth.uid()::text and public.has_site_access());

drop policy if exists "Site members delete own blog media" on storage.objects;
create policy "Site members delete own blog media" on storage.objects for delete to authenticated
using (bucket_id = 'personal-blog-media' and (storage.foldername(name))[1] = auth.uid()::text and public.has_site_access());

-- Expired stories are hidden by RLS and the page query. Optional cleanup:
-- delete from public.personal_blog_stories where expires_at < now() - interval '7 days';
