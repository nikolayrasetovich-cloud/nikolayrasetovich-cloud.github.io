-- Bulbie profile highlights (saved story collections)
create table if not exists public.bulbie_highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 30),
  cover_url text,
  created_at timestamptz not null default now()
);
create index if not exists bulbie_highlights_user_idx on public.bulbie_highlights(user_id, created_at desc);
alter table public.bulbie_highlights enable row level security;
drop policy if exists "Anyone can read Bulbie highlights" on public.bulbie_highlights;
create policy "Anyone can read Bulbie highlights" on public.bulbie_highlights for select using (true);
drop policy if exists "Users create own Bulbie highlights" on public.bulbie_highlights;
create policy "Users create own Bulbie highlights" on public.bulbie_highlights for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users update own Bulbie highlights" on public.bulbie_highlights;
create policy "Users update own Bulbie highlights" on public.bulbie_highlights for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users delete own Bulbie highlights" on public.bulbie_highlights;
create policy "Users delete own Bulbie highlights" on public.bulbie_highlights for delete to authenticated using (auth.uid() = user_id);
grant select on public.bulbie_highlights to anon, authenticated;
grant insert, update, delete on public.bulbie_highlights to authenticated;

create table if not exists public.bulbie_highlight_items (
  id uuid primary key default gen_random_uuid(),
  highlight_id uuid not null references public.bulbie_highlights(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  media_url text not null,
  media_type text not null check (media_type in ('image','video')),
  caption text not null default '',
  story_created_at timestamptz not null,
  position integer not null default 0
);
create index if not exists bulbie_highlight_items_order_idx on public.bulbie_highlight_items(highlight_id, position);
create index if not exists bulbie_highlight_items_media_idx on public.bulbie_highlight_items(media_url);
alter table public.bulbie_highlight_items enable row level security;
drop policy if exists "Anyone can read Bulbie highlight items" on public.bulbie_highlight_items;
create policy "Anyone can read Bulbie highlight items" on public.bulbie_highlight_items for select using (true);
drop policy if exists "Users add own Bulbie highlight items" on public.bulbie_highlight_items;
create policy "Users add own Bulbie highlight items" on public.bulbie_highlight_items for insert to authenticated
with check (auth.uid() = user_id and exists (select 1 from public.bulbie_highlights h where h.id = highlight_id and h.user_id = auth.uid()));
drop policy if exists "Users delete own Bulbie highlight items" on public.bulbie_highlight_items;
create policy "Users delete own Bulbie highlight items" on public.bulbie_highlight_items for delete to authenticated using (auth.uid() = user_id);
grant select on public.bulbie_highlight_items to anon, authenticated;
grant insert, delete on public.bulbie_highlight_items to authenticated;
