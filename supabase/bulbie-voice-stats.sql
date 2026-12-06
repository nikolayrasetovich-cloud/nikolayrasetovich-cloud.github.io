-- BULBIE: voice messages and post statistics
-- Run after the core Bulbie schema and privacy migration.

-- Voice notes are stored in the existing bulbie-media bucket under the sender's own folder.
alter table public.bulbie_messages add column if not exists media_url text;
alter table public.bulbie_messages add column if not exists media_type text;
alter table public.bulbie_messages add column if not exists duration_seconds integer;
alter table public.bulbie_messages drop constraint if exists bulbie_messages_media_type_check;
alter table public.bulbie_messages add constraint bulbie_messages_media_type_check
  check (media_type is null or media_type = 'audio');
alter table public.bulbie_messages drop constraint if exists bulbie_messages_audio_duration_check;
alter table public.bulbie_messages add constraint bulbie_messages_audio_duration_check
  check (duration_seconds is null or duration_seconds between 1 and 600);
create index if not exists bulbie_messages_media_idx
  on public.bulbie_messages(sender_id, created_at desc) where media_type = 'audio';

-- Existing storage policies permit authenticated users to upload only into their own user-id folder.
-- Keep the bucket's existing public setting for post/story media and allow browser-recorded audio formats.
update storage.buckets
set file_size_limit = 209715200, allowed_mime_types = null, public = true
where id = 'bulbie-media';

-- A unique row per viewer/post means repeat visits from the same account do not inflate view counts.
create table if not exists public.bulbie_post_views (
  post_id uuid not null references public.bulbie_posts(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (post_id, viewer_id)
);
create index if not exists bulbie_post_views_post_idx
  on public.bulbie_post_views(post_id);
alter table public.bulbie_post_views enable row level security;
revoke all on public.bulbie_post_views from anon, authenticated;

-- Called when a post is actually visible in the feed. Owners do not count their own views.
create or replace function public.bulbie_record_post_views(p_post_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  insert into public.bulbie_post_views(post_id, viewer_id)
  select p.id, auth.uid()
  from public.bulbie_posts p
  where p.id = any(coalesce(p_post_ids, '{}'::uuid[]))
    and p.user_id <> auth.uid()
    and public.bulbie_can_view_user_content(p.user_id)
  on conflict (post_id, viewer_id) do nothing;
end;
$$;
revoke all on function public.bulbie_record_post_views(uuid[]) from public;
grant execute on function public.bulbie_record_post_views(uuid[]) to authenticated;

-- Only the owner can retrieve detailed metrics for their own posts.
create or replace function public.bulbie_get_my_post_stats(p_post_ids uuid[])
returns table(post_id uuid, views bigint, reactions bigint, comments bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    (select count(*) from public.bulbie_post_views v where v.post_id = p.id)::bigint,
    (select count(*) from public.bulbie_reactions r where r.post_id = p.id)::bigint,
    (select count(*) from public.bulbie_comments c where c.post_id = p.id)::bigint
  from public.bulbie_posts p
  where auth.uid() is not null
    and p.user_id = auth.uid()
    and p.id = any(coalesce(p_post_ids, '{}'::uuid[]));
$$;
revoke all on function public.bulbie_get_my_post_stats(uuid[]) from public;
grant execute on function public.bulbie_get_my_post_stats(uuid[]) to authenticated;
