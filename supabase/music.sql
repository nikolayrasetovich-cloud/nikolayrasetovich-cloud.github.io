-- T-MUSIC: каталог, лайки, плейлисты и история прослушивания.
-- Выполнить целиком в Supabase SQL Editor. Миграция не запускается из GitHub автоматически.

create table if not exists public.music_tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 160),
  artist text not null check (length(trim(artist)) between 1 and 160),
  album text,
  genre text,
  cover_url text,
  audio_url text not null,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists music_tracks_published_idx on public.music_tracks(is_published,created_at desc);
create index if not exists music_tracks_search_idx on public.music_tracks using gin (to_tsvector('simple',coalesce(title,'')||' '||coalesce(artist,'')||' '||coalesce(album,'')||' '||coalesce(genre,'')));

create table if not exists public.music_likes (
  user_id uuid not null references auth.users(id) on delete cascade,
  track_id uuid not null references public.music_tracks(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,track_id)
);
create index if not exists music_likes_track_idx on public.music_likes(track_id);

create table if not exists public.music_playlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 70),
  description text,
  is_public boolean not null default false,
  is_daily boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists music_playlists_owner_idx on public.music_playlists(owner_id,created_at desc);

create table if not exists public.music_playlist_tracks (
  playlist_id uuid not null references public.music_playlists(id) on delete cascade,
  track_id uuid not null references public.music_tracks(id) on delete cascade,
  position integer not null default 0,
  added_at timestamptz not null default now(),
  primary key(playlist_id,track_id)
);
create index if not exists music_playlist_tracks_order_idx on public.music_playlist_tracks(playlist_id,position,added_at);

create table if not exists public.music_play_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  track_id uuid not null references public.music_tracks(id) on delete cascade,
  played_at timestamptz not null default now(),
  progress_seconds integer not null default 0 check(progress_seconds>=0)
);
create index if not exists music_play_events_user_date_idx on public.music_play_events(user_id,played_at desc);

alter table public.music_tracks enable row level security;
alter table public.music_likes enable row level security;
alter table public.music_playlists enable row level security;
alter table public.music_playlist_tracks enable row level security;
alter table public.music_play_events enable row level security;

drop policy if exists "Public can read published music tracks" on public.music_tracks;
create policy "Public can read published music tracks" on public.music_tracks for select to anon,authenticated using(is_published=true);
drop policy if exists "Editors manage music tracks" on public.music_tracks;
create policy "Editors manage music tracks" on public.music_tracks for all to authenticated
using(exists(select 1 from public.user_roles ur where ur.user_id=auth.uid() and ur.role in ('admin','editor')))
with check(exists(select 1 from public.user_roles ur where ur.user_id=auth.uid() and ur.role in ('admin','editor')));

drop policy if exists "Users read own music likes" on public.music_likes;
create policy "Users read own music likes" on public.music_likes for select to authenticated using(user_id=auth.uid());
drop policy if exists "Users add own music likes" on public.music_likes;
create policy "Users add own music likes" on public.music_likes for insert to authenticated with check(user_id=auth.uid());
drop policy if exists "Users remove own music likes" on public.music_likes;
create policy "Users remove own music likes" on public.music_likes for delete to authenticated using(user_id=auth.uid());

drop policy if exists "Users read own or public music playlists" on public.music_playlists;
create policy "Users read own or public music playlists" on public.music_playlists for select to anon,authenticated using(is_public=true or owner_id=auth.uid());
drop policy if exists "Users create own music playlists" on public.music_playlists;
create policy "Users create own music playlists" on public.music_playlists for insert to authenticated with check(owner_id=auth.uid());
drop policy if exists "Users update own music playlists" on public.music_playlists;
create policy "Users update own music playlists" on public.music_playlists for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
drop policy if exists "Users delete own music playlists" on public.music_playlists;
create policy "Users delete own music playlists" on public.music_playlists for delete to authenticated using(owner_id=auth.uid());

drop policy if exists "Read tracks in visible playlists" on public.music_playlist_tracks;
create policy "Read tracks in visible playlists" on public.music_playlist_tracks for select to anon,authenticated
using(exists(select 1 from public.music_playlists p where p.id=playlist_id and (p.is_public=true or p.owner_id=auth.uid())));
drop policy if exists "Owners manage playlist tracks" on public.music_playlist_tracks;
create policy "Owners manage playlist tracks" on public.music_playlist_tracks for all to authenticated
using(exists(select 1 from public.music_playlists p where p.id=playlist_id and p.owner_id=auth.uid()))
with check(exists(select 1 from public.music_playlists p where p.id=playlist_id and p.owner_id=auth.uid()));

drop policy if exists "Users read own music history" on public.music_play_events;
create policy "Users read own music history" on public.music_play_events for select to authenticated using(user_id=auth.uid());
drop policy if exists "Users add own music history" on public.music_play_events;
create policy "Users add own music history" on public.music_play_events for insert to authenticated with check(user_id=auth.uid());

grant select on public.music_tracks to anon,authenticated;
grant insert,update,delete on public.music_tracks to authenticated;
grant select,insert,delete on public.music_likes to authenticated;
grant select,insert,update,delete on public.music_playlists to authenticated;
grant select,insert,delete on public.music_playlist_tracks to anon,authenticated;
grant select,insert on public.music_play_events to authenticated;

-- Каталог намеренно создаётся пустым: старый tracks.json больше не используется.
-- Добавляй только аудио, на которое у тебя есть права распространения/публичного воспроизведения.

-- Public audio delivery bucket; only editors/admins may upload or modify objects.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('tmusic','tmusic',true,52428800,array['audio/mpeg','audio/mp3','audio/mp4','audio/aac','audio/ogg','audio/wav','audio/x-wav','audio/flac','image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=52428800,
  allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "T-MUSIC editors upload files" on storage.objects;
create policy "T-MUSIC editors upload files" on storage.objects for insert to authenticated
with check(bucket_id='tmusic' and exists(select 1 from public.user_roles ur where ur.user_id=auth.uid() and ur.role in ('admin','editor')));
drop policy if exists "T-MUSIC editors update files" on storage.objects;
create policy "T-MUSIC editors update files" on storage.objects for update to authenticated
using(bucket_id='tmusic' and exists(select 1 from public.user_roles ur where ur.user_id=auth.uid() and ur.role in ('admin','editor')))
with check(bucket_id='tmusic' and exists(select 1 from public.user_roles ur where ur.user_id=auth.uid() and ur.role in ('admin','editor')));
drop policy if exists "T-MUSIC editors delete files" on storage.objects;
create policy "T-MUSIC editors delete files" on storage.objects for delete to authenticated
using(bucket_id='tmusic' and exists(select 1 from public.user_roles ur where ur.user_id=auth.uid() and ur.role in ('admin','editor')));

-- External catalog records stay with their provider. T-MUSIC stores only references and user activity.
create table if not exists public.music_external_likes (
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check(source in ('audius')),
  external_track_id text not null,
  created_at timestamptz not null default now(),
  primary key(user_id,source,external_track_id)
);
create table if not exists public.music_external_playlist_tracks (
  playlist_id uuid not null references public.music_playlists(id) on delete cascade,
  source text not null check(source in ('audius')),
  external_track_id text not null,
  track_data jsonb not null,
  position integer not null default 0,
  added_at timestamptz not null default now(),
  primary key(playlist_id,source,external_track_id)
);
create table if not exists public.music_external_play_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check(source in ('audius')),
  external_track_id text not null,
  played_at timestamptz not null default now()
);
create index if not exists music_external_history_user_date_idx on public.music_external_play_events(user_id,played_at desc);
 
-- Keep existing Audius references working and allow new YouTube video references.
alter table public.music_external_likes drop constraint if exists music_external_likes_source_check;
alter table public.music_external_likes add constraint music_external_likes_source_check check(source in ('audius','youtube'));
alter table public.music_external_playlist_tracks drop constraint if exists music_external_playlist_tracks_source_check;
alter table public.music_external_playlist_tracks add constraint music_external_playlist_tracks_source_check check(source in ('audius','youtube'));
alter table public.music_external_play_events drop constraint if exists music_external_play_events_source_check;
alter table public.music_external_play_events add constraint music_external_play_events_source_check check(source in ('audius','youtube'));

alter table public.music_external_likes enable row level security;
alter table public.music_external_playlist_tracks enable row level security;
alter table public.music_external_play_events enable row level security;

drop policy if exists "Users read own external music likes" on public.music_external_likes;
create policy "Users read own external music likes" on public.music_external_likes for select to authenticated using(user_id=auth.uid());
drop policy if exists "Users add own external music likes" on public.music_external_likes;
create policy "Users add own external music likes" on public.music_external_likes for insert to authenticated with check(user_id=auth.uid());
drop policy if exists "Users remove own external music likes" on public.music_external_likes;
create policy "Users remove own external music likes" on public.music_external_likes for delete to authenticated using(user_id=auth.uid());

drop policy if exists "Owners read external playlist tracks" on public.music_external_playlist_tracks;
create policy "Owners read external playlist tracks" on public.music_external_playlist_tracks for select to authenticated
using(exists(select 1 from public.music_playlists p where p.id=playlist_id and (p.owner_id=auth.uid() or p.is_public=true)));
drop policy if exists "Owners manage external playlist tracks" on public.music_external_playlist_tracks;
create policy "Owners manage external playlist tracks" on public.music_external_playlist_tracks for all to authenticated
using(exists(select 1 from public.music_playlists p where p.id=playlist_id and p.owner_id=auth.uid()))
with check(exists(select 1 from public.music_playlists p where p.id=playlist_id and p.owner_id=auth.uid()));

drop policy if exists "Users read own external music history" on public.music_external_play_events;
create policy "Users read own external music history" on public.music_external_play_events for select to authenticated using(user_id=auth.uid());
drop policy if exists "Users add own external music history" on public.music_external_play_events;
create policy "Users add own external music history" on public.music_external_play_events for insert to authenticated with check(user_id=auth.uid());

grant select,insert,delete on public.music_external_likes to authenticated;
grant select,insert,delete on public.music_external_playlist_tracks to authenticated;
grant select,insert on public.music_external_play_events to authenticated;
