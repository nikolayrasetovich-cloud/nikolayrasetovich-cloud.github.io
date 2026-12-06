-- BULBIE: профили, публикации, реакции, комментарии и подписки.
-- Выполнить целиком в Supabase SQL Editor. Используется существующий Supabase Auth.

create table if not exists public.bulbie_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text not null default 'Пользователь' check (char_length(display_name) between 1 and 60),
  bio text not null default '' check (char_length(bio) <= 240),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.bulbie_profiles add column if not exists cover_url text;

create table if not exists public.bulbie_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 2000),
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bulbie_posts_nonempty check (char_length(trim(body)) > 0 or image_url is not null)
);

create table if not exists public.bulbie_likes (
  post_id uuid not null references public.bulbie_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(post_id,user_id)
);

create table if not exists public.bulbie_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.bulbie_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table if not exists public.bulbie_follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(follower_id,following_id),
  constraint bulbie_no_self_follow check (follower_id <> following_id)
);

create index if not exists bulbie_posts_created_idx on public.bulbie_posts(created_at desc);
create index if not exists bulbie_posts_user_idx on public.bulbie_posts(user_id,created_at desc);
create index if not exists bulbie_comments_post_idx on public.bulbie_comments(post_id,created_at);
create index if not exists bulbie_follows_following_idx on public.bulbie_follows(following_id);

create or replace function public.bulbie_handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  chosen_name text;
begin
  chosen_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'),''),
    nullif(split_part(coalesce(new.email,''),'@',1),''),
    'Пользователь'
  );
  insert into public.bulbie_profiles(id,username,display_name)
  values (
    new.id,
    lower(regexp_replace(coalesce(split_part(coalesce(new.email,''),'@',1),'user') || '_' || substr(new.id::text,1,6),'[^a-zA-Z0-9_]+','','g')),
    left(chosen_name,60)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists bulbie_auth_user_created on auth.users;
create trigger bulbie_auth_user_created
after insert on auth.users
for each row execute procedure public.bulbie_handle_new_user();

alter table public.bulbie_profiles enable row level security;
alter table public.bulbie_posts enable row level security;
alter table public.bulbie_likes enable row level security;
alter table public.bulbie_comments enable row level security;
alter table public.bulbie_follows enable row level security;

drop policy if exists "Bulbie profiles are public" on public.bulbie_profiles;
create policy "Bulbie profiles are public" on public.bulbie_profiles for select using (true);
drop policy if exists "Users create own Bulbie profile" on public.bulbie_profiles;
create policy "Users create own Bulbie profile" on public.bulbie_profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists "Users update own Bulbie profile" on public.bulbie_profiles;
create policy "Users update own Bulbie profile" on public.bulbie_profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Bulbie posts are public" on public.bulbie_posts;
create policy "Bulbie posts are public" on public.bulbie_posts for select using (true);
drop policy if exists "Users create own Bulbie posts" on public.bulbie_posts;
create policy "Users create own Bulbie posts" on public.bulbie_posts for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users update own Bulbie posts" on public.bulbie_posts;
create policy "Users update own Bulbie posts" on public.bulbie_posts for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users delete own Bulbie posts" on public.bulbie_posts;
create policy "Users delete own Bulbie posts" on public.bulbie_posts for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Bulbie likes are public" on public.bulbie_likes;
create policy "Bulbie likes are public" on public.bulbie_likes for select using (true);
drop policy if exists "Users like as themselves" on public.bulbie_likes;
create policy "Users like as themselves" on public.bulbie_likes for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users remove own likes" on public.bulbie_likes;
create policy "Users remove own likes" on public.bulbie_likes for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Bulbie comments are public" on public.bulbie_comments;
create policy "Bulbie comments are public" on public.bulbie_comments for select using (true);
drop policy if exists "Users create own comments" on public.bulbie_comments;
create policy "Users create own comments" on public.bulbie_comments for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users delete own comments" on public.bulbie_comments;
create policy "Users delete own comments" on public.bulbie_comments for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Bulbie follows are public" on public.bulbie_follows;
create policy "Bulbie follows are public" on public.bulbie_follows for select using (true);
drop policy if exists "Users follow as themselves" on public.bulbie_follows;
create policy "Users follow as themselves" on public.bulbie_follows for insert to authenticated with check (auth.uid() = follower_id);
drop policy if exists "Users unfollow as themselves" on public.bulbie_follows;
create policy "Users unfollow as themselves" on public.bulbie_follows for delete to authenticated using (auth.uid() = follower_id);

grant select on public.bulbie_profiles,public.bulbie_posts,public.bulbie_likes,public.bulbie_comments,public.bulbie_follows to anon,authenticated;
grant insert,update on public.bulbie_profiles to authenticated;
grant insert,update,delete on public.bulbie_posts to authenticated;
grant insert,delete on public.bulbie_likes,public.bulbie_follows to authenticated;
grant insert,delete on public.bulbie_comments to authenticated;

-- Публичные изображения публикаций. Загрузка разрешена только в личную папку пользователя.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('bulbie-media','bulbie-media',true,5242880,array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public=true,file_size_limit=31457280,allowed_mime_types=array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'];

drop policy if exists "Bulbie images are publicly readable" on storage.objects;
create policy "Bulbie images are publicly readable" on storage.objects for select using (bucket_id='bulbie-media');
drop policy if exists "Users upload own Bulbie images" on storage.objects;
create policy "Users upload own Bulbie images" on storage.objects for insert to authenticated with check (bucket_id='bulbie-media' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Users update own Bulbie images" on storage.objects;
create policy "Users update own Bulbie images" on storage.objects for update to authenticated using (bucket_id='bulbie-media' and (storage.foldername(name))[1]=auth.uid()::text) with check (bucket_id='bulbie-media' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Users delete own Bulbie images" on storage.objects;
create policy "Users delete own Bulbie images" on storage.objects for delete to authenticated using (bucket_id='bulbie-media' and (storage.foldername(name))[1]=auth.uid()::text);


-- BULBIE DIRECT MESSAGES
create table if not exists public.bulbie_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint bulbie_messages_no_self check (sender_id <> recipient_id)
);
create index if not exists bulbie_messages_sender_created_idx on public.bulbie_messages(sender_id,created_at desc);
create index if not exists bulbie_messages_recipient_created_idx on public.bulbie_messages(recipient_id,created_at desc);
alter table public.bulbie_messages enable row level security;
drop policy if exists "Participants read Bulbie messages" on public.bulbie_messages;
create policy "Participants read Bulbie messages" on public.bulbie_messages for select to authenticated
using (auth.uid() = sender_id or auth.uid() = recipient_id);
drop policy if exists "Users send Bulbie messages" on public.bulbie_messages;
create policy "Users send Bulbie messages" on public.bulbie_messages for insert to authenticated
with check (auth.uid() = sender_id and sender_id <> recipient_id);
drop policy if exists "Recipients mark Bulbie messages read" on public.bulbie_messages;
create policy "Recipients mark Bulbie messages read" on public.bulbie_messages for update to authenticated
using (auth.uid() = recipient_id)
with check (auth.uid() = recipient_id);
grant select,insert on public.bulbie_messages to authenticated;
grant update (read_at) on public.bulbie_messages to authenticated;
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='bulbie_messages') then
    alter publication supabase_realtime add table public.bulbie_messages;
  end if;
end $$;


-- BULBIE NOTIFICATIONS
create table if not exists public.bulbie_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  notification_type text not null check (notification_type in ('like','comment','follow','message')),
  source_id uuid,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint bulbie_notifications_not_self check (recipient_id <> actor_id)
);
create index if not exists bulbie_notifications_recipient_created_idx on public.bulbie_notifications(recipient_id,created_at desc);
alter table public.bulbie_notifications enable row level security;
drop policy if exists "Users read own Bulbie notifications" on public.bulbie_notifications;
create policy "Users read own Bulbie notifications" on public.bulbie_notifications for select to authenticated using (auth.uid() = recipient_id);
drop policy if exists "Users update own Bulbie notifications" on public.bulbie_notifications;
create policy "Users update own Bulbie notifications" on public.bulbie_notifications for update to authenticated using (auth.uid() = recipient_id) with check (auth.uid() = recipient_id);
grant select on public.bulbie_notifications to authenticated;
grant update (read_at) on public.bulbie_notifications to authenticated;

create or replace function public.bulbie_create_notification()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  target_user uuid;
  source_uuid uuid;
  actor_uuid uuid;
  kind text;
begin
  if tg_table_name = 'bulbie_likes' then
    select user_id into target_user from public.bulbie_posts where id = new.post_id;
    source_uuid := new.post_id;
    actor_uuid := new.user_id;
    kind := 'like';
  elsif tg_table_name = 'bulbie_comments' then
    select user_id into target_user from public.bulbie_posts where id = new.post_id;
    source_uuid := new.post_id;
    actor_uuid := new.user_id;
    kind := 'comment';
  elsif tg_table_name = 'bulbie_follows' then
    target_user := new.following_id;
    source_uuid := new.follower_id;
    actor_uuid := new.follower_id;
    kind := 'follow';
  elsif tg_table_name = 'bulbie_messages' then
    target_user := new.recipient_id;
    source_uuid := new.id;
    actor_uuid := new.sender_id;
    kind := 'message';
  else
    return new;
  end if;
  if target_user is not null and actor_uuid is not null and target_user <> actor_uuid then
    insert into public.bulbie_notifications(recipient_id,actor_id,notification_type,source_id)
    values (target_user,actor_uuid,kind,source_uuid);
  end if;
  return new;
end;
$$;

drop trigger if exists bulbie_notify_like on public.bulbie_likes;
create trigger bulbie_notify_like after insert on public.bulbie_likes for each row execute function public.bulbie_create_notification();
drop trigger if exists bulbie_notify_comment on public.bulbie_comments;
create trigger bulbie_notify_comment after insert on public.bulbie_comments for each row execute function public.bulbie_create_notification();
drop trigger if exists bulbie_notify_follow on public.bulbie_follows;
create trigger bulbie_notify_follow after insert on public.bulbie_follows for each row execute function public.bulbie_create_notification();
drop trigger if exists bulbie_notify_message on public.bulbie_messages;
create trigger bulbie_notify_message after insert on public.bulbie_messages for each row execute function public.bulbie_create_notification();

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='bulbie_notifications') then
    alter publication supabase_realtime add table public.bulbie_notifications;
  end if;
end $$;


-- BULBIE STORIES (photo/video, automatically expires after 24 hours)
create table if not exists public.bulbie_stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  media_url text not null,
  media_type text not null check (media_type in ('image','video')),
  caption text not null default '' check (char_length(caption) <= 180),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint bulbie_story_expiry check (expires_at > created_at and expires_at <= created_at + interval '24 hours 5 minutes')
);
create index if not exists bulbie_stories_expiry_idx on public.bulbie_stories(expires_at);
create index if not exists bulbie_stories_user_idx on public.bulbie_stories(user_id,created_at desc);
alter table public.bulbie_stories enable row level security;
drop policy if exists "Users read active Bulbie stories" on public.bulbie_stories;
create policy "Users read active Bulbie stories" on public.bulbie_stories for select using (expires_at > now());
drop policy if exists "Users create own Bulbie stories" on public.bulbie_stories;
create policy "Users create own Bulbie stories" on public.bulbie_stories for insert to authenticated with check (auth.uid() = user_id and expires_at <= created_at + interval '24 hours 5 minutes');
drop policy if exists "Users delete own Bulbie stories" on public.bulbie_stories;
create policy "Users delete own Bulbie stories" on public.bulbie_stories for delete to authenticated using (auth.uid() = user_id);
grant select on public.bulbie_stories to anon,authenticated;
grant insert,delete on public.bulbie_stories to authenticated;

create table if not exists public.bulbie_story_views (
  story_id uuid not null references public.bulbie_stories(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key(story_id,viewer_id)
);
alter table public.bulbie_story_views enable row level security;
drop policy if exists "Users view own Bulbie story views" on public.bulbie_story_views;
create policy "Users view own Bulbie story views" on public.bulbie_story_views for select to authenticated
using (viewer_id = auth.uid() or exists (select 1 from public.bulbie_stories s where s.id=story_id and s.user_id=auth.uid()));
drop policy if exists "Users record own Bulbie story views" on public.bulbie_story_views;
create policy "Users record own Bulbie story views" on public.bulbie_story_views for insert to authenticated with check (viewer_id=auth.uid());
grant select,insert on public.bulbie_story_views to authenticated;

-- Allow short MP4/WebM story uploads in the existing personal media bucket.
update storage.buckets set file_size_limit=31457280,
  allowed_mime_types=array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm']
where id='bulbie-media';


-- BULBIE SAVED POSTS
create table if not exists public.bulbie_saved_posts (
  user_id uuid not null references auth.users(id) on delete cascade,
  post_id uuid not null references public.bulbie_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,post_id)
);
create index if not exists bulbie_saved_posts_created_idx on public.bulbie_saved_posts(user_id,created_at desc);
alter table public.bulbie_saved_posts enable row level security;
drop policy if exists "Users read own saved Bulbie posts" on public.bulbie_saved_posts;
create policy "Users read own saved Bulbie posts" on public.bulbie_saved_posts for select to authenticated using (auth.uid()=user_id);
drop policy if exists "Users save posts as themselves" on public.bulbie_saved_posts;
create policy "Users save posts as themselves" on public.bulbie_saved_posts for insert to authenticated with check (auth.uid()=user_id);
drop policy if exists "Users unsave own Bulbie posts" on public.bulbie_saved_posts;
create policy "Users unsave own Bulbie posts" on public.bulbie_saved_posts for delete to authenticated using (auth.uid()=user_id);
grant select,insert,delete on public.bulbie_saved_posts to authenticated;


-- BULBIE MEDIA EXTENSIONS / ACCESS HARDENING
-- A restrictive policy prevents older permissive UPDATE policies from granting access to other profiles.
drop policy if exists "Bulbie profiles update owner only (restrictive)" on public.bulbie_profiles;
create policy "Bulbie profiles update owner only (restrictive)" on public.bulbie_profiles
  as restrictive for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

alter table public.bulbie_posts add column if not exists media_type text;
alter table public.bulbie_posts drop constraint if exists bulbie_posts_media_type_check;
alter table public.bulbie_posts add constraint bulbie_posts_media_type_check
  check (media_type is null or media_type in ('image','video','file'));
update public.bulbie_posts set media_type='image' where image_url is not null and media_type is null;

-- Up to 200 MiB per object; Bulbie client limits photos to 50 MiB and videos to 200 MiB.
-- Null MIME allowlist permits uncommon image/video containers as well as browser-recognized types.
update storage.buckets set file_size_limit=209715200, allowed_mime_types=null, public=true
where id='bulbie-media';


-- BULBIE WEB PUSH SUBSCRIPTIONS (one row per browser/device)
create table if not exists public.bulbie_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  subscription jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bulbie_push_subscriptions_user_idx on public.bulbie_push_subscriptions(user_id);
alter table public.bulbie_push_subscriptions enable row level security;
drop policy if exists "Users manage own Bulbie push subscriptions" on public.bulbie_push_subscriptions;
create policy "Users manage own Bulbie push subscriptions" on public.bulbie_push_subscriptions
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select,insert,update,delete on public.bulbie_push_subscriptions to authenticated;
