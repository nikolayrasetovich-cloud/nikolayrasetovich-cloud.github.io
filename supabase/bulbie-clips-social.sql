-- BULBIE CLIPS SOCIAL LAYER
-- Run after supabase/bulbie-clips.sql.
-- Adds likes, comments and saved Clips; follows reuse existing Bulbie tables.

create table if not exists public.bulbie_clip_likes (
  clip_id uuid not null references public.bulbie_clips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (clip_id,user_id)
);
create index if not exists bulbie_clip_likes_user_idx on public.bulbie_clip_likes(user_id,created_at desc);
alter table public.bulbie_clip_likes enable row level security;
drop policy if exists "Clip likes visible by privacy" on public.bulbie_clip_likes;
create policy "Clip likes visible by privacy" on public.bulbie_clip_likes for select
using (exists(select 1 from public.bulbie_clips c where c.id=clip_id and public.bulbie_can_view_user_content(c.user_id)));
drop policy if exists "Users like visible Clips" on public.bulbie_clip_likes;
create policy "Users like visible Clips" on public.bulbie_clip_likes for insert to authenticated
with check (auth.uid()=user_id and exists(select 1 from public.bulbie_clips c where c.id=clip_id and public.bulbie_can_view_user_content(c.user_id)));
drop policy if exists "Users remove own Clip likes" on public.bulbie_clip_likes;
create policy "Users remove own Clip likes" on public.bulbie_clip_likes for delete to authenticated
using (auth.uid()=user_id);
grant select on public.bulbie_clip_likes to anon,authenticated;
grant insert,delete on public.bulbie_clip_likes to authenticated;

create table if not exists public.bulbie_clip_comments (
  id uuid primary key default gen_random_uuid(),
  clip_id uuid not null references public.bulbie_clips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists bulbie_clip_comments_clip_idx on public.bulbie_clip_comments(clip_id,created_at);
alter table public.bulbie_clip_comments enable row level security;
drop policy if exists "Clip comments visible by privacy" on public.bulbie_clip_comments;
create policy "Clip comments visible by privacy" on public.bulbie_clip_comments for select
using (exists(select 1 from public.bulbie_clips c where c.id=clip_id and public.bulbie_can_view_user_content(c.user_id)));
drop policy if exists "Users comment on visible Clips" on public.bulbie_clip_comments;
create policy "Users comment on visible Clips" on public.bulbie_clip_comments for insert to authenticated
with check (auth.uid()=user_id and exists(select 1 from public.bulbie_clips c where c.id=clip_id and public.bulbie_can_view_user_content(c.user_id)));
drop policy if exists "Users delete own Clip comments" on public.bulbie_clip_comments;
create policy "Users delete own Clip comments" on public.bulbie_clip_comments for delete to authenticated
using (auth.uid()=user_id);
grant select on public.bulbie_clip_comments to anon,authenticated;
grant insert,delete on public.bulbie_clip_comments to authenticated;

create table if not exists public.bulbie_clip_saves (
  clip_id uuid not null references public.bulbie_clips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (clip_id,user_id)
);
create index if not exists bulbie_clip_saves_user_idx on public.bulbie_clip_saves(user_id,created_at desc);
alter table public.bulbie_clip_saves enable row level security;
drop policy if exists "Users read own Clip saves" on public.bulbie_clip_saves;
create policy "Users read own Clip saves" on public.bulbie_clip_saves for select to authenticated
using (auth.uid()=user_id);
drop policy if exists "Users save visible Clips" on public.bulbie_clip_saves;
create policy "Users save visible Clips" on public.bulbie_clip_saves for insert to authenticated
with check (auth.uid()=user_id and exists(select 1 from public.bulbie_clips c where c.id=clip_id and public.bulbie_can_view_user_content(c.user_id)));
drop policy if exists "Users unsave own Clips" on public.bulbie_clip_saves;
create policy "Users unsave own Clips" on public.bulbie_clip_saves for delete to authenticated
using (auth.uid()=user_id);
grant select,insert,delete on public.bulbie_clip_saves to authenticated;
