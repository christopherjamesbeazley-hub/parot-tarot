create table if not exists public.tarot_orders (
 id uuid primary key, owner_hash text not null, spread text not null,
 amount integer not null, question text not null, deck jsonb not null,
 picks jsonb not null default '[]', paid boolean not null default false,
 revision integer not null default 0, lease_until bigint not null default 0,
 analysis jsonb
);
alter table public.tarot_orders enable row level security;
revoke all on public.tarot_orders from public, anon, authenticated;
grant select, insert, update on public.tarot_orders to service_role;
