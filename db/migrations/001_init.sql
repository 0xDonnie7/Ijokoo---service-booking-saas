-- Tables, tenant separation (Row-Level Security) and the double-booking rule.
-- This file runs as the database owner. The app itself connects as app_user,
-- which does not own the tables, so every policy below applies to it.

create extension if not exists btree_gist;

-- withTenant() and withUser() in server/db set these for one transaction only.
create function current_tenant() returns uuid language sql stable as
$$ select nullif(current_setting('app.tenant_id', true), '')::uuid $$;

create function current_app_user() returns uuid language sql stable as
$$ select nullif(current_setting('app.user_id', true), '')::uuid $$;

-- ---------- People and sign-in (shared by all salons) ----------

create table users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique check (email = lower(email)),
  name          text not null,
  password_hash text not null,
  created_at    timestamptz not null default now()
);

create table sessions (
  token_hash text primary key,
  user_id    uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create index on sessions (user_id);

create table password_resets (
  token_hash text primary key,
  user_id    uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null
);

create table rate_limits (
  key          text primary key,
  count        integer not null,
  window_ends  timestamptz not null
);

-- ---------- Salons ----------

create table tenants (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  slug       text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  timezone   text not null default 'Africa/Lagos',
  created_at timestamptz not null default now()
);

create table tenant_settings (
  tenant_id           uuid primary key references tenants(id) on delete cascade,
  paystack_subaccount text
);

create table memberships (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  user_id    uuid not null references users(id) on delete cascade,
  role       text not null check (role in ('owner', 'staff')),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, user_id),
  unique (tenant_id, id)
);
create index on memberships (user_id);

create table invites (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  email       text not null check (email = lower(email)),
  role        text not null check (role in ('owner', 'staff')),
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  accepted_at timestamptz,
  created_at  timestamptz not null default now()
);

create table staff_hours (
  tenant_id     uuid not null,
  membership_id uuid not null,
  weekday       smallint not null check (weekday between 0 and 6), -- 0 = Sunday
  opens         time not null,
  closes        time not null,
  primary key (membership_id, weekday),
  foreign key (tenant_id, membership_id) references memberships (tenant_id, id) on delete cascade,
  check (closes > opens)
);

create table services (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references tenants(id) on delete cascade,
  name         text not null,
  duration_min integer not null check (duration_min between 5 and 600),
  price_kobo   integer not null check (price_kobo >= 0),
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (tenant_id, id)
);

create table customers (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  name       text not null,
  email      text not null check (email = lower(email)),
  phone      text not null default '',
  created_at timestamptz not null default now(),
  unique (tenant_id, id)
);
create index on customers (tenant_id, email);

-- The two-column foreign keys (tenant_id, x_id) mean a booking can never
-- point at another salon's service, staff member or customer.
create table bookings (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references tenants(id) on delete cascade,
  service_id       uuid not null,
  staff_id         uuid not null,
  customer_id      uuid not null,
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  status           text not null check (status in
                     ('pending', 'confirmed', 'completed', 'cancelled', 'expired', 'no_show')),
  price_kobo       integer not null check (price_kobo >= 0),
  public_code      text not null unique,
  hold_expires_at  timestamptz,
  reminder_sent_at timestamptz,
  created_at       timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, service_id)  references services (tenant_id, id),
  foreign key (tenant_id, staff_id)    references memberships (tenant_id, id),
  foreign key (tenant_id, customer_id) references customers (tenant_id, id),
  check (ends_at > starts_at),
  check ((status = 'pending') = (hold_expires_at is not null)),

  -- Two live bookings for one staff member can never overlap,
  -- even if two customers press "Book" at the same instant.
  constraint no_double_booking exclude using gist (
    staff_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status in ('pending', 'confirmed'))
);
create index on bookings (tenant_id, starts_at);

create table payments (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  booking_id  uuid not null,
  reference   text not null unique,
  amount_kobo integer not null check (amount_kobo > 0),
  status      text not null default 'started' check (status in
                ('started', 'paid', 'needs_refund', 'refunded')),
  note        text,
  paid_at     timestamptz,
  created_at  timestamptz not null default now(),
  foreign key (tenant_id, booking_id) references bookings (tenant_id, id)
);
create index on payments (tenant_id, created_at);

-- ---------- What app_user may do ----------

grant usage on schema public to app_user;
grant select, insert, update, delete on all tables in schema public to app_user;

-- Salon names and links are public, because customers need them to book.
alter table tenants enable row level security;
create policy tenants_read   on tenants for select using (true);
create policy tenants_insert on tenants for insert with check (id = current_tenant());
create policy tenants_update on tenants for update using (id = current_tenant());

-- A signed-in person can also see their own memberships, to choose a salon.
alter table memberships enable row level security;
create policy memberships_own    on memberships for select using (user_id = current_app_user());
create policy memberships_tenant on memberships
  using (tenant_id = current_tenant()) with check (tenant_id = current_tenant());

-- Everything else is visible only inside its own salon.
do $$
declare t text;
begin
  foreach t in array array['tenant_settings', 'invites', 'staff_hours', 'services',
                           'customers', 'bookings', 'payments'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I using (tenant_id = current_tenant())
                    with check (tenant_id = current_tenant())', t || '_tenant', t);
  end loop;
end $$;
