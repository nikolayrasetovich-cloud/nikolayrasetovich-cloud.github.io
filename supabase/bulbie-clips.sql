-- BULBIE CLIPS: short vertical videos
-- Run once in Supabase SQL Editor after the existing Bulbie migrations.
-- Existing posts, stories, messages and user data are not changed.

create table if not exists public.bulbie_clips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  video_url text not null,
  caption text not null default '' check (char_length(caption) <= 500),
  duration_seconds integer not null check (duration_seconds between 3 and 180),
  views_count bigint not null default 0 check (views_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bulbie_clips_created_idx on public.bulbie_clips(created_at desc);
create index if not exists bulbie_clips_user_created_idx on public.bulbie_clips(user_id, created_at desc);

alter table public.bulbie_clips enable row level security;

drop policy if exists "Clips visible by profile privacy" on public.bulbie_clips;
create policy "Clips visible by profile privacy"
on public.bulbie_clips for select
using (public.bulbie_can_view_user_content(user_id));

drop policy if exists "Users publish own Clips" on public.bulbie_clips;
create policy "Users publish own Clips"
on public.bulbie_clips for insert to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users update own Clips" on public.bulbie_clips;
create policy "Users update own Clips"
on public.bulbie_clips for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users delete own Clips" on public.bulbie_clips;
create policy "Users delete own Clips"
on public.bulbie_clips for delete to authenticated
using (auth.uid() = user_id);

grant select on public.bulbie_clips to anon, authenticated;
grant insert, update, delete on public.bulbie_clips to authenticated;

-- Reuse the existing public media bucket and per-user folder policies.
update storage.buckets
set public = true, file_size_limit = 209715200, allowed_mime_types = null
where id = 'bulbie-media';

 
-- Unique authenticated viewer counts. Direct table access is blocked; counts go through RPC.
create table if not exists public.bulbie_clip_views (
  clip_id uuid not null references public.bulbie_clips(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (clip_id, viewer_id)
);
alter table public.bulbie_clip_views enable row level security;
revoke all on public.bulbie_clip_views from anon, authenticated;

create or replace function public.bulbie_record_clip_view(p_clip_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.bulbie_clip_views(clip_id, viewer_id)
  select c.id, auth.uid()
  from public.bulbie_clips c
  where c.id = p_clip_id
    and c.user_id <> auth.uid()
    and public.bulbie_can_view_user_content(c.user_id)
  on conflict (clip_id, viewer_id) do nothing;
  if found then
    update public.bulbie_clips
    set views_count = views_count + 1
    where id = p_clip_id;
  end if;
end;
$$;
revoke all on function public.bulbie_record_clip_view(uuid) from public;
grant execute on function public.bulbie_record_clip_view(uuid) to authenticated;
