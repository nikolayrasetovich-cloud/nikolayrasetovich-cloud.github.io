-- TTFBB: database-backed public transport timetable. Run in Supabase SQL Editor.
create table if not exists public.transport_departures (
 id uuid primary key default gen_random_uuid(),
 route_code text not null check (route_code in ('bus235','bus253','minibus114')),
 trip_number integer not null check (trip_number > 0),
 unique (route_code, trip_number),
 departure_time time not null,
 arrival_time time not null,
 vehicle text,
 note text,
 active boolean not null default true,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create index if not exists transport_departures_route_time_idx on public.transport_departures(route_code,departure_time);
alter table public.transport_departures enable row level security;
drop policy if exists "Public can read active transport departures" on public.transport_departures;
create policy "Public can read active transport departures" on public.transport_departures for select to anon,authenticated using(active=true);
drop policy if exists "Editors can insert transport departures" on public.transport_departures;
create policy "Editors can insert transport departures" on public.transport_departures for insert to authenticated with check(
 created_by=auth.uid() and exists(select 1 from public.user_roles ur where ur.user_id=auth.uid() and ur.role in ('admin','editor'))
);
drop policy if exists "Editors can update transport departures" on public.transport_departures;
create policy "Editors can update transport departures" on public.transport_departures
for update to authenticated
using (
 exists(
  select 1 from public.user_roles ur
  where ur.user_id=auth.uid() and ur.role in ('admin','editor')
 )
)
with check (
 exists(
  select 1 from public.user_roles ur
  where ur.user_id=auth.uid() and ur.role in ('admin','editor')
 )
);
drop policy if exists "Editors can delete transport departures" on public.transport_departures;
create policy "Editors can delete transport departures" on public.transport_departures for delete to authenticated using(
 exists(select 1 from public.user_roles ur where ur.user_id=auth.uid() and ur.role in ('admin','editor'))
);
grant select on public.transport_departures to anon,authenticated;
grant insert,update,delete on public.transport_departures to authenticated;
insert into public.transport_departures(route_code,trip_number,departure_time,arrival_time,vehicle) values
('bus235',1,'07:20','08:25','МАЗ 303/203/103'),('bus235',2,'11:15','12:20','МАЗ 303/203/103'),('bus235',3,'14:10','15:15','МАЗ 303/203/103'),('bus235',4,'17:20','18:25','МАЗ 303/203/103'),
('bus253',1,'06:25','07:50','МАЗ 303/203/103 (№252)'),('bus253',2,'13:00','14:30','МАЗ 303/203/103 (№253)'),('bus253',3,'17:10','18:55','МАЗ 303/203/103 (№252)'),
('minibus114',1,'06:40','07:00','MERCEDES-BENZ 223203'),('minibus114',2,'07:50','07:20','MERCEDES-BENZ 223203'),('minibus114',3,'08:50','08:30','MERCEDES-BENZ 223203'),('minibus114',4,'09:30','09:30','MERCEDES-BENZ 223203'),('minibus114',5,'10:30','10:20','MERCEDES-BENZ 223203'),('minibus114',6,'11:50','11:10','MERCEDES-BENZ 223203'),('minibus114',7,'13:50','12:30','MERCEDES-BENZ 223203'),('minibus114',8,'15:20','15:20','MERCEDES-BENZ 223203'),('minibus114',9,'16:10','16:10','MERCEDES-BENZ 223203'),('minibus114',10,'17:00','16:55','MERCEDES-BENZ 223203'),('minibus114',11,'17:50','17:50','MERCEDES-BENZ 223203'),('minibus114',12,'18:40','18:40','MERCEDES-BENZ 223203'),('minibus114',13,'20:10','19:20','MERCEDES-BENZ 223203')
on conflict do nothing;
