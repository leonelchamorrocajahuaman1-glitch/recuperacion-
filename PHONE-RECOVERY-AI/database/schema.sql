-- ==========================================================================
-- PHONE RECOVERY AI — Esquema de la base de datos (Supabase / PostgreSQL)
-- Ya aplicado en el proyecto Supabase "phone-recovery-ai". Este archivo sirve
-- como documentación y para recrear la base de datos en otro proyecto
-- (Supabase → SQL Editor → pegar y ejecutar).
--
-- Solo datos ficticios. NO existe ninguna columna para contraseñas.
-- ==========================================================================

create table public.pra_devices (
  id          text primary key check (char_length(id) between 3 and 40),
  brand       text not null check (char_length(brand) between 1 and 30),
  model       text not null check (char_length(model) between 2 and 40),
  name        text not null check (char_length(name) between 3 and 30),
  imei        text not null check (imei ~ '^[0-9]{15}$'),
  email       text not null check (lower(email) ~ '^[a-z0-9._%+-]+@(demo\.pra|phonerecovery\.ai|example\.com)$'),
  last_status text not null default 'Protegido' check (last_status in ('Protegido','Localizado')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.pra_simulations (
  id            text primary key check (char_length(id) between 3 and 40),
  status        text not null default 'DISPOSITIVO LOCALIZADO (SIMULACIÓN)' check (char_length(status) <= 60),
  brand         text not null check (char_length(brand) between 1 and 30),
  model         text not null check (char_length(model) between 2 and 40),
  device_name   text not null check (char_length(device_name) between 3 and 30),
  imei_masked   text not null check (char_length(imei_masked) <= 20),
  email         text not null check (lower(email) ~ '^[a-z0-9._%+-]+@(demo\.pra|phonerecovery\.ai|example\.com)$'),
  location_name text not null check (char_length(location_name) <= 80),
  zone          text not null check (char_length(zone) <= 80),
  lat           double precision not null check (lat between -90 and 90),
  lng           double precision not null check (lng between -180 and 180),
  accuracy_m    integer not null check (accuracy_m between 1 and 1000),
  battery       integer not null check (battery between 0 and 100),
  signal_bars   integer not null check (signal_bars between 0 and 4),
  signal_dbm    integer not null check (signal_dbm between -140 and 0),
  network       text not null check (char_length(network) <= 20),
  operator      text not null check (char_length(operator) <= 40),
  last_seen     timestamptz not null,
  duration_ms   integer not null default 0 check (duration_ms between 0 and 600000),
  created_at    timestamptz not null default now()
);
create index pra_simulations_created_idx on public.pra_simulations (created_at desc);

create table public.pra_activity (
  id         text primary key check (char_length(id) between 3 and 40),
  text       text not null check (char_length(text) between 1 and 200),
  tone       text not null default 'info' check (tone in ('info','ok','warn','danger')),
  created_at timestamptz not null default now()
);
create index pra_activity_created_idx on public.pra_activity (created_at desc);

-- RLS: demo pública con datos ficticios; el rol anónimo solo accede a estas tablas.
alter table public.pra_devices     enable row level security;
alter table public.pra_simulations enable row level security;
alter table public.pra_activity    enable row level security;

create policy "demo read devices"   on public.pra_devices for select to anon using (true);
create policy "demo insert devices" on public.pra_devices for insert to anon with check (true);
create policy "demo update devices" on public.pra_devices for update to anon using (true) with check (true);
create policy "demo delete devices" on public.pra_devices for delete to anon using (true);

create policy "demo read simulations"   on public.pra_simulations for select to anon using (true);
create policy "demo insert simulations" on public.pra_simulations for insert to anon with check (true);
create policy "demo delete simulations" on public.pra_simulations for delete to anon using (true);

create policy "demo read activity"   on public.pra_activity for select to anon using (true);
create policy "demo insert activity" on public.pra_activity for insert to anon with check (true);
create policy "demo delete activity" on public.pra_activity for delete to anon using (true);

grant select, insert, update, delete on public.pra_devices     to anon;
grant select, insert, delete         on public.pra_simulations to anon;
grant select, insert, delete         on public.pra_activity    to anon;

create or replace function public.pra_touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger pra_devices_touch before update on public.pra_devices
  for each row execute function public.pra_touch_updated_at();
