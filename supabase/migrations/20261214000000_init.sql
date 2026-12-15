-- TableBook schema: restaurants, floor plan tables, menu, reservations.
create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ───────────────────────── Restaurants ─────────────────────────
create table public.restaurants (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  cuisine            text,
  description        text,
  address            text,
  phone              text,
  image_url          text,
  accent_color       text not null default '#C2410C',
  -- Where booking requests are emailed (e.g. the restaurant's Gmail address)
  notify_email       text not null,
  timezone           text not null default 'Europe/Ljubljana',
  open_time          time not null default '12:00',
  close_time         time not null default '23:00',
  closed_weekdays    int[] not null default '{}',      -- 0 = Sunday … 6 = Saturday
  slot_minutes       int  not null default 30,
  booking_minutes    int  not null default 120,         -- how long a table is held
  max_days_ahead     int  not null default 30,
  -- Floor plan canvas size (abstract units) and decorative elements
  floor_width        int  not null default 1000,
  floor_height       int  not null default 700,
  floor_decor        jsonb not null default '[]'::jsonb, -- [{type,label,x,y,w,h}]
  is_active          boolean not null default true,
  created_at         timestamptz not null default now()
);

create table public.restaurant_tables (
  id             uuid primary key default gen_random_uuid(),
  restaurant_id  uuid not null references public.restaurants(id) on delete cascade,
  label          text not null,
  seats          int  not null check (seats > 0),
  min_party      int  not null default 1,
  shape          text not null default 'rect' check (shape in ('rect','round')),
  area           text,                    -- e.g. 'Terrace', 'Window'
  x int not null, y int not null, w int not null, h int not null,
  is_active      boolean not null default true,
  unique (restaurant_id, label)
);

-- ───────────────────────── Menu ─────────────────────────
create table public.menu_categories (
  id             uuid primary key default gen_random_uuid(),
  restaurant_id  uuid not null references public.restaurants(id) on delete cascade,
  name           text not null,
  position       int  not null default 0
);

create table public.menu_items (
  id             uuid primary key default gen_random_uuid(),
  restaurant_id  uuid not null references public.restaurants(id) on delete cascade,
  category_id    uuid not null references public.menu_categories(id) on delete cascade,
  name           text not null,
  description    text,
  price          numeric(10,2) not null,
  currency       text not null default 'EUR',
  tags           text[] not null default '{}',   -- 'vegetarian','vegan','spicy','gluten-free'
  is_available   boolean not null default true,
  position       int not null default 0
);

-- ───────────────────────── Reservations ─────────────────────────
create type public.reservation_status as enum ('pending','confirmed','rebook_proposed','cancelled');

create table public.reservations (
  id                  uuid primary key default gen_random_uuid(),
  restaurant_id       uuid not null references public.restaurants(id) on delete cascade,
  table_id            uuid not null references public.restaurant_tables(id),
  user_id             uuid not null references auth.users(id) on delete cascade,
  customer_name       text not null,
  customer_phone      text not null,
  customer_email      text,
  party_size          int  not null check (party_size > 0),
  starts_at           timestamptz not null,
  ends_at             timestamptz not null,
  note                text,
  status              public.reservation_status not null default 'pending',
  cancelled_by        text check (cancelled_by in ('guest','restaurant')),
  proposed_starts_at  timestamptz,
  proposed_table_id   uuid references public.restaurant_tables(id),
  restaurant_message  text,
  action_token_hash   text not null unique,   -- sha256 of the secret in the email links
  push_token          text,
  email_sent          boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (ends_at > starts_at),
  -- The database itself makes double-booking impossible:
  constraint no_double_booking exclude using gist (
    table_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status in ('pending','confirmed'))
);

create index reservations_user_idx on public.reservations(user_id, starts_at desc);
create index reservations_restaurant_idx on public.reservations(restaurant_id, starts_at);

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create trigger reservations_touch before update on public.reservations
for each row execute function public.touch_updated_at();

-- ───────────────────────── Availability (no personal data exposed) ─────────────────────────
create or replace function public.busy_tables(p_restaurant uuid, p_from timestamptz, p_to timestamptz)
returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct r.table_id
  from reservations r
  where r.restaurant_id = p_restaurant
    and r.status in ('pending','confirmed')
    and tstzrange(r.starts_at, r.ends_at) && tstzrange(p_from, p_to);
$$;
grant execute on function public.busy_tables(uuid, timestamptz, timestamptz) to anon, authenticated;

-- ───────────────────────── Row level security ─────────────────────────
alter table public.restaurants       enable row level security;
alter table public.restaurant_tables enable row level security;
alter table public.menu_categories   enable row level security;
alter table public.menu_items        enable row level security;
alter table public.reservations      enable row level security;

create policy "public read restaurants" on public.restaurants
  for select using (is_active);
create policy "public read tables" on public.restaurant_tables
  for select using (is_active);
create policy "public read menu categories" on public.menu_categories
  for select using (true);
create policy "public read menu items" on public.menu_items
  for select using (true);

-- Guests only see their own bookings. All writes go through Edge Functions (service role).
create policy "guests read own reservations" on public.reservations
  for select to authenticated using (user_id = auth.uid());

-- Hide notify_email from the public API (only Edge Functions need it)
-- (a column-level revoke is ignored while a table-level grant exists, so re-grant explicit columns)
revoke select on public.restaurants from anon, authenticated;
grant select (id, name, cuisine, description, address, phone, image_url, accent_color, timezone,
              open_time, close_time, closed_weekdays, slot_minutes, booking_minutes, max_days_ahead,
              floor_width, floor_height, floor_decor, is_active, created_at)
  on public.restaurants to anon, authenticated;

-- Live status updates in the app
alter publication supabase_realtime add table public.reservations;
