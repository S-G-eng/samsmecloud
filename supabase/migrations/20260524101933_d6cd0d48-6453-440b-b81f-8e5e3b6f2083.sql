
-- Roles enum + table
create type public.app_role as enum ('super_admin', 'owner', 'manager', 'cashier', 'inventory_officer', 'accountant', 'staff');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  business_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

-- has_role helper (security definer to avoid RLS recursion)
create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role);
$$;

create or replace function public.has_any_role(_user_id uuid, _roles app_role[])
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = any(_roles));
$$;

-- Products
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sku text,
  category text,
  cost_price numeric(12,2) not null default 0,
  selling_price numeric(12,2) not null default 0,
  quantity integer not null default 0,
  low_stock_threshold integer not null default 5,
  barcode text,
  expiry_date date,
  image_url text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text,
  phone text,
  address text,
  loyalty_points integer not null default 0,
  balance numeric(12,2) not null default 0,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  customer_id uuid references public.customers(id) on delete set null,
  cashier_id uuid references auth.users(id),
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  tax numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  payment_method text not null default 'cash',
  status text not null default 'completed',
  created_at timestamptz not null default now()
);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit_price numeric(12,2) not null,
  quantity integer not null,
  line_total numeric(12,2) not null,
  created_at timestamptz not null default now()
);

create index on public.sale_items(sale_id);
create index on public.sales(created_at desc);
create index on public.products(name);

-- Updated_at trigger
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

create trigger trg_profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger trg_products_updated before update on public.products for each row execute function public.set_updated_at();
create trigger trg_customers_updated before update on public.customers for each row execute function public.set_updated_at();

-- Auto-create profile + assign role on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  user_count int;
  assigned_role app_role;
begin
  insert into public.profiles (id, full_name, business_name)
  values (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'business_name');

  select count(*) into user_count from auth.users;
  if user_count <= 1 then
    assigned_role := 'owner';
  else
    assigned_role := 'staff';
  end if;
  insert into public.user_roles (user_id, role) values (new.id, assigned_role);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- RLS
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;

-- Profiles
create policy "view own profile" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "update own profile" on public.profiles for update to authenticated using (auth.uid() = id);

-- user_roles: users can view their own; only super_admins manage
create policy "view own roles" on public.user_roles for select to authenticated using (auth.uid() = user_id);
create policy "super_admin manage roles" on public.user_roles for all to authenticated
  using (public.has_role(auth.uid(), 'super_admin'))
  with check (public.has_role(auth.uid(), 'super_admin'));

-- Products: authenticated view/insert; admin roles update/delete
create policy "view products" on public.products for select to authenticated using (true);
create policy "insert products" on public.products for insert to authenticated with check (auth.uid() = created_by);
create policy "update products" on public.products for update to authenticated
  using (public.has_any_role(auth.uid(), array['super_admin','owner','manager','inventory_officer']::app_role[]));
create policy "delete products" on public.products for delete to authenticated
  using (public.has_any_role(auth.uid(), array['super_admin','owner','manager']::app_role[]));

-- Customers
create policy "view customers" on public.customers for select to authenticated using (true);
create policy "insert customers" on public.customers for insert to authenticated with check (auth.uid() = created_by);
create policy "update customers" on public.customers for update to authenticated
  using (public.has_any_role(auth.uid(), array['super_admin','owner','manager','cashier']::app_role[]));
create policy "delete customers" on public.customers for delete to authenticated
  using (public.has_any_role(auth.uid(), array['super_admin','owner','manager']::app_role[]));

-- Sales (immutable)
create policy "view sales" on public.sales for select to authenticated using (true);
create policy "insert sales" on public.sales for insert to authenticated with check (auth.uid() = cashier_id);

create policy "view sale_items" on public.sale_items for select to authenticated using (true);
create policy "insert sale_items" on public.sale_items for insert to authenticated with check (true);
