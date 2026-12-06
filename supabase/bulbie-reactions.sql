-- Bulbie reactions: one reaction per user per post
create table if not exists public.bulbie_reactions (
  post_id uuid not null references public.bulbie_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null check (reaction in ('❤️','😂','🔥','😮')),
  created_at timestamptz not null default now(),
  primary key (post_id,user_id)
);
create index if not exists bulbie_reactions_post_idx on public.bulbie_reactions(post_id);
alter table public.bulbie_reactions enable row level security;
drop policy if exists "Anyone can read Bulbie reactions" on public.bulbie_reactions;
create policy "Anyone can read Bulbie reactions" on public.bulbie_reactions for select using (true);
drop policy if exists "Users manage own Bulbie reactions" on public.bulbie_reactions;
create policy "Users manage own Bulbie reactions" on public.bulbie_reactions for all to authenticated
using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select on public.bulbie_reactions to anon, authenticated;
grant insert, update, delete on public.bulbie_reactions to authenticated;
insert into public.bulbie_reactions(post_id,user_id,reaction)
select post_id,user_id,'❤️' from public.bulbie_likes
on conflict(post_id,user_id) do nothing;
