-- Bulbie privacy: private profiles, follow requests and blocking
alter table public.bulbie_profiles add column if not exists is_private boolean not null default false;

create table if not exists public.bulbie_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(blocker_id,blocked_id),
  constraint bulbie_blocks_no_self check(blocker_id <> blocked_id)
);
alter table public.bulbie_blocks enable row level security;
drop policy if exists "Users manage own Bulbie blocks" on public.bulbie_blocks;
create policy "Users manage own Bulbie blocks" on public.bulbie_blocks for all to authenticated
using(auth.uid()=blocker_id) with check(auth.uid()=blocker_id);
grant select,insert,delete on public.bulbie_blocks to authenticated;

create table if not exists public.bulbie_follow_requests (
  requester_id uuid not null references auth.users(id) on delete cascade,
  target_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(requester_id,target_id),
  constraint bulbie_follow_requests_no_self check(requester_id <> target_id)
);
alter table public.bulbie_follow_requests enable row level security;
drop policy if exists "Users read relevant Bulbie follow requests" on public.bulbie_follow_requests;
create policy "Users read relevant Bulbie follow requests" on public.bulbie_follow_requests for select to authenticated
using(auth.uid()=requester_id or auth.uid()=target_id);
drop policy if exists "Users send own Bulbie follow requests" on public.bulbie_follow_requests;
create policy "Users send own Bulbie follow requests" on public.bulbie_follow_requests for insert to authenticated
with check(auth.uid()=requester_id and exists(select 1 from public.bulbie_profiles p where p.id=target_id and p.is_private=true));
drop policy if exists "Users cancel or manage received Bulbie follow requests" on public.bulbie_follow_requests;
create policy "Users cancel or manage received Bulbie follow requests" on public.bulbie_follow_requests for delete to authenticated
using(auth.uid()=requester_id or auth.uid()=target_id);
grant select,insert,delete on public.bulbie_follow_requests to authenticated;

drop policy if exists "Users follow as themselves" on public.bulbie_follows;
drop policy if exists "Users follow as themselves or accept requests" on public.bulbie_follows;
create policy "Users follow as themselves or accept requests" on public.bulbie_follows for insert to authenticated with check (
  auth.uid() = follower_id
  or exists(select 1 from public.bulbie_follow_requests r where r.requester_id=follower_id and r.target_id=auth.uid())
);

create or replace function public.bulbie_can_view_user_content(owner_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$
  select
    auth.uid() = owner_id
    or (
      not exists (
        select 1 from public.bulbie_blocks b
        where (b.blocker_id=owner_id and b.blocked_id=auth.uid())
           or (b.blocker_id=auth.uid() and b.blocked_id=owner_id)
      )
      and (
        coalesce((select p.is_private from public.bulbie_profiles p where p.id=owner_id),false)=false
        or exists(select 1 from public.bulbie_follows f where f.follower_id=auth.uid() and f.following_id=owner_id)
      )
    );
$$;
grant execute on function public.bulbie_can_view_user_content(uuid) to anon,authenticated;

drop policy if exists "Bulbie posts are public" on public.bulbie_posts;
drop policy if exists "Bulbie posts visible by privacy settings" on public.bulbie_posts;
create policy "Bulbie posts visible by privacy settings" on public.bulbie_posts for select
using(public.bulbie_can_view_user_content(user_id));

drop policy if exists "Bulbie likes are public" on public.bulbie_likes;
drop policy if exists "Bulbie likes visible by post privacy" on public.bulbie_likes;
create policy "Bulbie likes visible by post privacy" on public.bulbie_likes for select
using(exists(select 1 from public.bulbie_posts p where p.id=post_id));

drop policy if exists "Bulbie comments are public" on public.bulbie_comments;
drop policy if exists "Bulbie comments visible by post privacy" on public.bulbie_comments;
create policy "Bulbie comments visible by post privacy" on public.bulbie_comments for select
using(exists(select 1 from public.bulbie_posts p where p.id=post_id));

drop policy if exists "Anyone can read Bulbie reactions" on public.bulbie_reactions;
drop policy if exists "Bulbie reactions visible by post privacy" on public.bulbie_reactions;
create policy "Bulbie reactions visible by post privacy" on public.bulbie_reactions for select
using(exists(select 1 from public.bulbie_posts p where p.id=post_id));

drop policy if exists "Users read active Bulbie stories" on public.bulbie_stories;
drop policy if exists "Bulbie stories visible by privacy settings" on public.bulbie_stories;
create policy "Bulbie stories visible by privacy settings" on public.bulbie_stories for select
using(expires_at>now() and public.bulbie_can_view_user_content(user_id));

drop policy if exists "Anyone can read Bulbie highlights" on public.bulbie_highlights;
drop policy if exists "Bulbie highlights visible by privacy settings" on public.bulbie_highlights;
create policy "Bulbie highlights visible by privacy settings" on public.bulbie_highlights for select
using(public.bulbie_can_view_user_content(user_id));

drop policy if exists "Anyone can read Bulbie highlight items" on public.bulbie_highlight_items;
drop policy if exists "Bulbie highlight items visible by privacy settings" on public.bulbie_highlight_items;
create policy "Bulbie highlight items visible by privacy settings" on public.bulbie_highlight_items for select
using(public.bulbie_can_view_user_content(user_id));

drop policy if exists "Participants read Bulbie messages" on public.bulbie_messages;
create policy "Participants read Bulbie messages" on public.bulbie_messages for select to authenticated
using((auth.uid()=sender_id or auth.uid()=recipient_id)
  and not exists(select 1 from public.bulbie_blocks b where (b.blocker_id=sender_id and b.blocked_id=recipient_id) or (b.blocker_id=recipient_id and b.blocked_id=sender_id)));
drop policy if exists "Users send Bulbie messages" on public.bulbie_messages;
create policy "Users send Bulbie messages" on public.bulbie_messages for insert to authenticated
with check(auth.uid()=sender_id and sender_id<>recipient_id
  and not exists(select 1 from public.bulbie_blocks b where (b.blocker_id=sender_id and b.blocked_id=recipient_id) or (b.blocker_id=recipient_id and b.blocked_id=sender_id)));
