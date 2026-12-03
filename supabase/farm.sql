-- TTFBB FARM — run once in Supabase SQL Editor.
-- Uses existing public.game_profiles(user_id, coins). Never expose service_role in the browser.

create table if not exists public.farm_crops (
  id integer primary key,
  code text not null unique,
  name text not null,
  emoji text not null,
  seed_price integer not null check (seed_price >= 0),
  sell_price integer not null check (sell_price >= 0),
  growth_seconds integer not null check (growth_seconds > 0),
  is_active boolean not null default true
);

insert into public.farm_crops (id, code, name, emoji, seed_price, sell_price, growth_seconds)
values
  (1, 'wheat', 'Пшеница', '🌾', 15, 28, 60),
  (2, 'carrot', 'Морковь', '🥕', 35, 68, 180),
  (3, 'strawberry', 'Клубника', '🍓', 80, 155, 360),
  (4, 'pumpkin', 'Тыква', '🎃', 160, 310, 720)
on conflict (id) do update set
  code = excluded.code, name = excluded.name, emoji = excluded.emoji,
  seed_price = excluded.seed_price, sell_price = excluded.sell_price,
  growth_seconds = excluded.growth_seconds, is_active = true;

create table if not exists public.farm_plots (
  user_id uuid not null references auth.users(id) on delete cascade,
  plot_index integer not null check (plot_index between 1 and 36),
  crop_id integer references public.farm_crops(id),
  planted_at timestamptz,
  ready_at timestamptz,
  is_unlocked boolean not null default false,
  primary key (user_id, plot_index),
  constraint farm_plot_state_check check (
    (crop_id is null and planted_at is null and ready_at is null)
    or (crop_id is not null and planted_at is not null and ready_at is not null)
  )
);

create table if not exists public.farm_inventory (
  user_id uuid not null references auth.users(id) on delete cascade,
  crop_id integer not null references public.farm_crops(id),
  seeds integer not null default 0 check (seeds >= 0),
  harvest integer not null default 0 check (harvest >= 0),
  primary key (user_id, crop_id)
);

-- Lifetime farm statistics used by the public leaderboard.
create table if not exists public.farm_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  total_harvested bigint not null default 0 check (total_harvested >= 0),
  total_earned bigint not null default 0 check (total_earned >= 0),
  updated_at timestamptz not null default now()
);

alter table public.farm_crops enable row level security;
alter table public.farm_plots enable row level security;
alter table public.farm_inventory enable row level security;
alter table public.farm_stats enable row level security;

drop policy if exists "Farm crop catalog is readable" on public.farm_crops;
create policy "Farm crop catalog is readable" on public.farm_crops
  for select to authenticated using (is_active = true);

drop policy if exists "Players read own farm plots" on public.farm_plots;
create policy "Players read own farm plots" on public.farm_plots
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Players read own farm inventory" on public.farm_inventory;
create policy "Players read own farm inventory" on public.farm_inventory
  for select to authenticated using (auth.uid() = user_id);

revoke insert, update, delete on public.farm_plots from anon, authenticated;
revoke insert, update, delete on public.farm_inventory from anon, authenticated;
grant select on public.farm_crops, public.farm_plots, public.farm_inventory to authenticated;
revoke all on public.farm_stats from public, anon, authenticated;

create or replace function public.farm_initialize()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Требуется авторизация.'; end if;
  if not exists (select 1 from public.game_profiles where user_id = v_uid) then
    raise exception 'Игровой профиль не найден.';
  end if;
  insert into public.farm_plots(user_id, plot_index, is_unlocked)
  select v_uid, n, n <= 9 from generate_series(1,36) n
  on conflict (user_id, plot_index) do nothing;
  insert into public.farm_inventory(user_id, crop_id, seeds, harvest)
  select v_uid, id, case when id = 1 then 5 else 0 end, 0
  from public.farm_crops where is_active
  on conflict (user_id, crop_id) do nothing;
  insert into public.farm_stats(user_id) values (v_uid) on conflict (user_id) do nothing;
  return jsonb_build_object('success', true);
end; $$;

create or replace function public.farm_get_state()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_coins bigint; v_plots jsonb; v_inventory jsonb;
declare v_next integer; v_price integer;
begin
  if v_uid is null then raise exception 'Требуется авторизация.'; end if;
  select coins into v_coins from public.game_profiles where user_id = v_uid;
  if v_coins is null then raise exception 'Игровой профиль не найден.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'plot_index', p.plot_index, 'crop_id', p.crop_id, 'is_unlocked', p.is_unlocked,
    'planted_at', p.planted_at, 'ready_at', p.ready_at,
    'crop_name', c.name, 'emoji', c.emoji, 'growth_seconds', c.growth_seconds
  ) order by p.plot_index), '[]'::jsonb) into v_plots
  from public.farm_plots p left join public.farm_crops c on c.id = p.crop_id
  where p.user_id = v_uid;
  select coalesce(jsonb_agg(jsonb_build_object(
    'crop_id', c.id, 'crop_name', c.name, 'emoji', c.emoji,
    'seed_price', c.seed_price, 'sell_price', c.sell_price,
    'growth_seconds', c.growth_seconds, 'seeds', i.seeds, 'harvest', i.harvest
  ) order by c.id), '[]'::jsonb) into v_inventory
  from public.farm_crops c join public.farm_inventory i on i.crop_id = c.id
  where i.user_id = v_uid and c.is_active;
  select min(plot_index) into v_next from public.farm_plots
    where user_id = v_uid and not is_unlocked;
  v_price := case when v_next is null then null else 300 + ((v_next - 10) / 3) * 150 end;
  return jsonb_build_object('coins', v_coins, 'plots', v_plots, 'inventory', v_inventory,
    'next_plot_index', v_next, 'next_plot_price', v_price);
end; $$;

create or replace function public.farm_buy_seeds(p_crop_id integer, p_quantity integer default 1)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_price integer; v_cost bigint; v_balance bigint;
begin
  if v_uid is null then raise exception 'Требуется авторизация.'; end if;
  if p_quantity < 1 or p_quantity > 99 then raise exception 'Некорректное количество.'; end if;
  select seed_price into v_price from public.farm_crops where id = p_crop_id and is_active;
  if v_price is null then raise exception 'Такой культуры нет.'; end if;
  v_cost := v_price * p_quantity;
  update public.game_profiles set coins = coins - v_cost
    where user_id = v_uid and coins >= v_cost returning coins into v_balance;
  if not found then return jsonb_build_object('success', false, 'message', 'Недостаточно монет.'); end if;
  update public.farm_inventory set seeds = seeds + p_quantity
    where user_id = v_uid and crop_id = p_crop_id;
  return jsonb_build_object('success', true, 'coins', v_balance);
end; $$;

create or replace function public.farm_plant(p_plot_index integer, p_crop_id integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_seconds integer;
begin
  if v_uid is null then raise exception 'Требуется авторизация.'; end if;
  select growth_seconds into v_seconds from public.farm_crops where id = p_crop_id and is_active;
  if v_seconds is null then raise exception 'Культура недоступна.'; end if;
  update public.farm_inventory set seeds = seeds - 1
    where user_id = v_uid and crop_id = p_crop_id and seeds > 0;
  if not found then return jsonb_build_object('success', false, 'message', 'Нет семян этой культуры.'); end if;
  update public.farm_plots set crop_id = p_crop_id, planted_at = now(),
    ready_at = now() + make_interval(secs => v_seconds)
    where user_id = v_uid and plot_index = p_plot_index and is_unlocked and crop_id is null;
  if not found then
    update public.farm_inventory set seeds = seeds + 1 where user_id = v_uid and crop_id = p_crop_id;
    return jsonb_build_object('success', false, 'message', 'Грядка занята или закрыта.');
  end if;
  return jsonb_build_object('success', true);
end; $$;

create or replace function public.farm_harvest(p_plot_index integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_crop integer;
begin
  if v_uid is null then raise exception 'Требуется авторизация.'; end if;
  select crop_id into v_crop from public.farm_plots
    where user_id = v_uid and plot_index = p_plot_index and is_unlocked
      and crop_id is not null and ready_at <= now()
    for update;
  if not found then return jsonb_build_object('success', false, 'message', 'Урожай ещё не созрел.'); end if;
  update public.farm_plots set crop_id = null, planted_at = null, ready_at = null
    where user_id = v_uid and plot_index = p_plot_index;
  update public.farm_inventory set harvest = harvest + 1
    where user_id = v_uid and crop_id = v_crop;
  insert into public.farm_stats(user_id, total_harvested, updated_at)
    values (v_uid, 1, now())
    on conflict (user_id) do update set
      total_harvested = public.farm_stats.total_harvested + 1,
      updated_at = now();
  return jsonb_build_object('success', true, 'crop_id', v_crop);
end; $$;

drop function if exists public.farm_sell_crop(integer);
create or replace function public.farm_sell_crop(p_crop_id integer, p_quantity integer default 1)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_price integer; v_balance bigint;
begin
  if v_uid is null then raise exception 'Требуется авторизация.'; end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 1000000 then
    raise exception 'Укажи корректное количество для продажи.';
  end if;
  select sell_price into v_price from public.farm_crops where id = p_crop_id and is_active;
  if v_price is null then raise exception 'Такой культуры нет.'; end if;
  update public.farm_inventory set harvest = harvest - p_quantity
    where user_id = v_uid and crop_id = p_crop_id and harvest >= p_quantity;
  if not found then
    return jsonb_build_object('success', false, 'message', 'Недостаточно урожая для продажи. Продажа отменена.');
  end if;
  update public.game_profiles set coins = coins + (v_price::bigint * p_quantity)
    where user_id = v_uid returning coins into v_balance;
  if not found then raise exception 'Игровой профиль не найден.'; end if;
  insert into public.farm_stats(user_id, total_earned, updated_at)
    values (v_uid, v_price::bigint * p_quantity, now())
    on conflict (user_id) do update set
      total_earned = public.farm_stats.total_earned + (v_price::bigint * p_quantity),
      updated_at = now();
  return jsonb_build_object('success', true, 'quantity_sold', p_quantity,
    'coins_earned', v_price::bigint * p_quantity, 'coins', v_balance);
end; $$;

create or replace function public.farm_get_leaderboard()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_players jsonb;
begin
  if auth.uid() is null then raise exception 'Требуется авторизация.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', ranked.user_id,
    'display_name', ranked.display_name,
    'total_harvested', ranked.total_harvested,
    'total_earned', ranked.total_earned
  ) order by ranked.position), '[]'::jsonb)
  into v_players
  from (
    select row_number() over (order by s.total_harvested desc, s.total_earned desc, s.updated_at asc) as position,
      s.user_id, coalesce(nullif(p.display_name, ''), nullif(p.username, ''), 'Фермер') as display_name,
      s.total_harvested, s.total_earned
    from public.farm_stats s
    left join public.profiles p on p.id = s.user_id
    where s.total_harvested > 0
    order by s.total_harvested desc, s.total_earned desc, s.updated_at asc
    limit 10
  ) ranked;
  return jsonb_build_object('players', v_players);
end; $$;

create or replace function public.farm_expand_plot()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_next integer; v_cost integer;
begin
  if v_uid is null then raise exception 'Требуется авторизация.'; end if;
  select min(plot_index) into v_next from public.farm_plots
    where user_id = v_uid and not is_unlocked;
  if v_next is null then return jsonb_build_object('success', false, 'message', 'Ферма уже максимального размера.'); end if;
  v_cost := 300 + ((v_next - 10) / 3) * 150;
  update public.game_profiles set coins = coins - v_cost
    where user_id = v_uid and coins >= v_cost;
  if not found then return jsonb_build_object('success', false, 'message', 'Недостаточно монет для расширения.'); end if;
  update public.farm_plots set is_unlocked = true where user_id = v_uid and plot_index = v_next;
  return jsonb_build_object('success', true, 'plot_index', v_next);
end; $$;

revoke all on function public.farm_initialize() from public, anon;
revoke all on function public.farm_get_state() from public, anon;
revoke all on function public.farm_buy_seeds(integer, integer) from public, anon;
revoke all on function public.farm_plant(integer, integer) from public, anon;
revoke all on function public.farm_harvest(integer) from public, anon;
revoke all on function public.farm_sell_crop(integer, integer) from public, anon;
revoke all on function public.farm_get_leaderboard() from public, anon;
revoke all on function public.farm_expand_plot() from public, anon;
grant execute on function public.farm_initialize() to authenticated;
grant execute on function public.farm_get_state() to authenticated;
grant execute on function public.farm_buy_seeds(integer, integer) to authenticated;
grant execute on function public.farm_plant(integer, integer) to authenticated;
grant execute on function public.farm_harvest(integer) to authenticated;
grant execute on function public.farm_sell_crop(integer, integer) to authenticated;
grant execute on function public.farm_get_leaderboard() to authenticated;
grant execute on function public.farm_expand_plot() to authenticated;
