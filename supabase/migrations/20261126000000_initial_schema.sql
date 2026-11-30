-- Initial schema for Frugio (Phase 1, Nr. 15): users, purchases, products.
-- Columns in snake_case, mapped to src/domain/types.ts. Row Level Security: everyone sees only their own data.
-- DRAFT: written mock-first, not yet run against a Supabase project. See docs/supabase-handover.md.

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  email text not null,
  reminder_time text not null default '18:00' check (reminder_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  created_at timestamptz not null default now()
);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  date date not null,
  capture_method text not null check (capture_method in ('photo', 'voice', 'manual')),
  status text not null default 'saved' check (status in ('inReview', 'saved')),
  retailer text check (retailer in ('coop', 'migros', 'denner', 'other')),
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  purchase_id uuid references public.purchases (id) on delete set null,
  name text not null,
  quantity integer not null default 1 check (quantity > 0),
  category text not null check (category in ('meat', 'fish', 'dairy', 'readyMeals', 'vegetables', 'fruit', 'sauces', 'drinks', 'other')),
  storage_location text not null check (storage_location in ('fridge', 'freezer', 'pantry')),
  status text not null default 'inStock' check (status in ('inStock', 'eaten', 'discarded')),
  expiry_date date not null,
  expiry_type text not null check (expiry_type in ('useBy', 'bestBefore')),
  expiry_source text not null check (expiry_source in ('estimate', 'label', 'manual')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index products_user_status_expiry on public.products (user_id, status, expiry_date);
create index purchases_user on public.purchases (user_id);

-- Row Level Security: each user only reads and writes their own rows.
alter table public.users enable row level security;
alter table public.purchases enable row level security;
alter table public.products enable row level security;

create policy "users: own row" on public.users
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "purchases: own rows" on public.purchases
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "products: own rows" on public.products
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Create the profile row when someone signs up. The name comes from signUp options.data.name.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, email, name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger products_touch_updated_at
  before update on public.products
  for each row execute function public.touch_updated_at();
