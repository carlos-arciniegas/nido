-- Nido: Esquema inicial de inventario doméstico, facturas y seguimiento de precios
-- Ejecutar en Supabase SQL Editor o mediante Supabase CLI

create extension if not exists pgcrypto;

create schema if not exists private;
grant usage on schema private to authenticated;

-- 1. Hogares y miembros
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Mi Hogar',
  currency text not null default 'USD',
  invite_code text unique not null default encode(gen_random_bytes(6), 'hex'),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- 2. Inventario del hogar
create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  normalized_name text not null,
  category text not null default 'despensa',
  unit text not null default 'u',
  quantity numeric(10,2) not null default 0 check (quantity >= 0),
  min_quantity numeric(10,2) not null default 1 check (min_quantity >= 0),
  is_habitual boolean not null default false,
  needs_purchase boolean not null default false,
  last_price numeric(12,2),
  last_store text,
  last_purchased_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Facturas / Tickets escaneados
create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  store_name text not null,
  purchased_at date not null default current_date,
  total_amount numeric(12,2) not null default 0 check (total_amount >= 0),
  currency text not null default 'USD',
  raw_ocr_text text,
  source_type text not null default 'image' check (source_type in ('image', 'pdf', 'manual')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 4. Líneas de factura
create table if not exists public.receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  inventory_item_id uuid references public.inventory_items(id) on delete set null,
  raw_name text not null,
  quantity numeric(10,2) not null default 1 check (quantity > 0),
  unit text not null default 'u',
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0),
  total_price numeric(12,2) not null default 0 check (total_price >= 0),
  created_at timestamptz not null default now()
);

-- 5. Historial de precios por producto
create table if not exists public.price_history (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  inventory_item_id uuid not null references public.inventory_items(id) on delete cascade,
  receipt_id uuid references public.receipts(id) on delete set null,
  store_name text,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity numeric(10,2) not null default 1 check (quantity > 0),
  recorded_at date not null default current_date,
  created_at timestamptz not null default now()
);

-- Índices en llaves foráneas y columnas usadas en RLS/consultas frecuentes
create index if not exists households_created_by_idx on public.households (created_by);
create index if not exists household_members_user_id_idx on public.household_members (user_id);
create index if not exists inventory_items_household_id_idx on public.inventory_items (household_id);
create index if not exists inventory_items_household_category_idx on public.inventory_items (household_id, category);
create index if not exists inventory_items_household_norm_idx on public.inventory_items (household_id, normalized_name);
create index if not exists receipts_household_purchased_idx on public.receipts (household_id, purchased_at desc);
create index if not exists receipts_created_by_idx on public.receipts (created_by);
create index if not exists receipt_items_receipt_id_idx on public.receipt_items (receipt_id);
create index if not exists receipt_items_household_id_idx on public.receipt_items (household_id);
create index if not exists receipt_items_inventory_item_id_idx on public.receipt_items (inventory_item_id);
create index if not exists price_history_lookup_idx on public.price_history (household_id, inventory_item_id, recorded_at desc);
create index if not exists price_history_inventory_item_id_idx on public.price_history (inventory_item_id);
create index if not exists price_history_receipt_id_idx on public.price_history (receipt_id);

-- Funciones auxiliares privadas (evitan recursión RLS y validan auth.uid())
create or replace function private.user_household_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select household_id
  from public.household_members
  where user_id = (select auth.uid());
$$;

revoke all on function private.user_household_ids() from public, anon;
grant execute on function private.user_household_ids() to authenticated;

create or replace function private.handle_new_household()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.household_members (household_id, user_id, role)
  values (new.id, new.created_by, 'owner')
  on conflict (household_id, user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_household_created on public.households;
create trigger on_household_created
  after insert on public.households
  for each row execute function private.handle_new_household();

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists inventory_items_set_updated_at on public.inventory_items;
create trigger inventory_items_set_updated_at
  before update on public.inventory_items
  for each row execute function private.set_updated_at();

-- RPC controlada para unirse a un hogar mediante código de invitación
create or replace function public.join_household_by_code(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_household_id uuid;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'No autenticado';
  end if;

  select id into v_household_id
  from public.households
  where lower(invite_code) = lower(trim(p_code))
  limit 1;

  if v_household_id is null then
    raise exception 'Código de hogar no encontrado';
  end if;

  insert into public.household_members (household_id, user_id, role)
  values (v_household_id, v_user_id, 'member')
  on conflict (household_id, user_id) do nothing;

  return v_household_id;
end;
$$;

revoke all on function public.join_household_by_code(text) from public, anon;
grant execute on function public.join_household_by_code(text) to authenticated;

-- Permisos de API de datos para rol autenticado
grant select, insert, update, delete on public.households to authenticated;
grant select, insert, update, delete on public.household_members to authenticated;
grant select, insert, update, delete on public.inventory_items to authenticated;
grant select, insert, update, delete on public.receipts to authenticated;
grant select, insert, update, delete on public.receipt_items to authenticated;
grant select, insert, update, delete on public.price_history to authenticated;

-- Habilitar Row Level Security en todas las tablas
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.inventory_items enable row level security;
alter table public.receipts enable row level security;
alter table public.receipt_items enable row level security;
alter table public.price_history enable row level security;

-- Políticas: households
create policy "households_select"
  on public.households for select
  to authenticated
  using (
    id in (select private.user_household_ids())
    or created_by = (select auth.uid())
  );

create policy "households_insert"
  on public.households for insert
  to authenticated
  with check (created_by = (select auth.uid()));

create policy "households_update"
  on public.households for update
  to authenticated
  using (id in (select private.user_household_ids()))
  with check (id in (select private.user_household_ids()));

create policy "households_delete"
  on public.households for delete
  to authenticated
  using (created_by = (select auth.uid()));

-- Políticas: household_members
create policy "household_members_select"
  on public.household_members for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or household_id in (select private.user_household_ids())
  );

create policy "household_members_insert"
  on public.household_members for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.households h
      where h.id = household_id and h.created_by = (select auth.uid())
    )
  );

create policy "household_members_delete"
  on public.household_members for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- Políticas: inventory_items
create policy "inventory_items_select"
  on public.inventory_items for select
  to authenticated
  using (household_id in (select private.user_household_ids()));

create policy "inventory_items_insert"
  on public.inventory_items for insert
  to authenticated
  with check (household_id in (select private.user_household_ids()));

create policy "inventory_items_update"
  on public.inventory_items for update
  to authenticated
  using (household_id in (select private.user_household_ids()))
  with check (household_id in (select private.user_household_ids()));

create policy "inventory_items_delete"
  on public.inventory_items for delete
  to authenticated
  using (household_id in (select private.user_household_ids()));

-- Políticas: receipts
create policy "receipts_select"
  on public.receipts for select
  to authenticated
  using (household_id in (select private.user_household_ids()));

create policy "receipts_insert"
  on public.receipts for insert
  to authenticated
  with check (household_id in (select private.user_household_ids()));

create policy "receipts_update"
  on public.receipts for update
  to authenticated
  using (household_id in (select private.user_household_ids()))
  with check (household_id in (select private.user_household_ids()));

create policy "receipts_delete"
  on public.receipts for delete
  to authenticated
  using (household_id in (select private.user_household_ids()));

-- Políticas: receipt_items
create policy "receipt_items_select"
  on public.receipt_items for select
  to authenticated
  using (household_id in (select private.user_household_ids()));

create policy "receipt_items_insert"
  on public.receipt_items for insert
  to authenticated
  with check (household_id in (select private.user_household_ids()));

create policy "receipt_items_update"
  on public.receipt_items for update
  to authenticated
  using (household_id in (select private.user_household_ids()))
  with check (household_id in (select private.user_household_ids()));

create policy "receipt_items_delete"
  on public.receipt_items for delete
  to authenticated
  using (household_id in (select private.user_household_ids()));

-- Políticas: price_history
create policy "price_history_select"
  on public.price_history for select
  to authenticated
  using (household_id in (select private.user_household_ids()));

create policy "price_history_insert"
  on public.price_history for insert
  to authenticated
  with check (household_id in (select private.user_household_ids()));

create policy "price_history_update"
  on public.price_history for update
  to authenticated
  using (household_id in (select private.user_household_ids()))
  with check (household_id in (select private.user_household_ids()));

create policy "price_history_delete"
  on public.price_history for delete
  to authenticated
  using (household_id in (select private.user_household_ids()));
