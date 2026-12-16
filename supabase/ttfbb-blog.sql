-- TTFBB BLOG: Telegram -> Supabase -> public blog page
-- Run once in Supabase SQL Editor for project TTFBB.

create table if not exists public.ttfbb_blog_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Новая публикация' check (char_length(title) between 1 and 180),
  body text not null default '',
  excerpt text not null default '',
  cover_url text,
  media_urls jsonb not null default '[]'::jsonb,
  telegram_chat_id text not null,
  telegram_message_id bigint not null,
  telegram_media_group_id text,
  telegram_author text,
  telegram_message_date timestamptz,
  published_at timestamptz not null default now(),
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (telegram_chat_id, telegram_message_id)
);

create index if not exists ttfbb_blog_posts_published_idx
  on public.ttfbb_blog_posts (published_at desc)
  where is_published = true;

alter table public.ttfbb_blog_posts enable row level security;

drop policy if exists "Public can read published TTFBB blog posts" on public.ttfbb_blog_posts;
create policy "Public can read published TTFBB blog posts"
  on public.ttfbb_blog_posts for select to anon, authenticated
  using (is_published = true);

revoke all on public.ttfbb_blog_posts from anon, authenticated;
grant select on public.ttfbb_blog_posts to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ttfbb-blog-media','ttfbb-blog-media',true,20971520,
  array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public=true,file_size_limit=20971520,
  allowed_mime_types=array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "Public can view TTFBB blog media" on storage.objects;
create policy "Public can view TTFBB blog media"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'ttfbb-blog-media');

-- Writes are intentionally service-role only, performed by the Edge Function.
