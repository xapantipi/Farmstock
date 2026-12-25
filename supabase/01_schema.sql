-- =====================================================================
-- FarmStock: database schema for Supabase
-- Author: Xanti Raphael Matira
--
-- HOW TO RUN: Supabase Dashboard > SQL Editor > New query > paste this
-- whole file > Run. Then run 02_seed.sql.
--
-- WARNING: this file drops and rebuilds every FarmStock table, so running
-- it again deletes all FarmStock data (login accounts in Authentication
-- are kept). Use it to set up or rebuild, not on live data.
--
-- What it creates
--   Tables : profiles, tools, tool_status_history, stock_items,
--            stock_transactions
--   Views  : v_inventory, v_low_stock_items, v_dashboard_tool_status,
--            v_dashboard_stock_by_category, v_recent_transactions
--   RPC    : weekly_report(p_week_start date)
--   Rules  : Row Level Security per sheet II-E (E.2), NFR01 and NFR03
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Clean slate
-- ---------------------------------------------------------------------
drop trigger if exists on_auth_user_created on auth.users;
drop view if exists public.v_recent_transactions, public.v_dashboard_stock_by_category,
  public.v_dashboard_tool_status, public.v_low_stock_items, public.v_inventory cascade;
drop table if exists public.stock_transactions, public.stock_items,
  public.tool_status_history, public.tools, public.profiles cascade;
drop function if exists public.weekly_report(date), public.apply_stock_transaction(),
  public.log_tool_status_change(), public.normalize_tool_holder(),
  public.handle_new_user(), public.my_role() cascade;
drop sequence if exists public.tools_id_seq, public.tool_status_history_id_seq,
  public.stock_items_id_seq, public.stock_transactions_id_seq;
drop type if exists public.user_role, public.tool_status, public.tool_condition,
  public.item_category, public.txn_type cascade;

-- ---------------------------------------------------------------------
-- 1. Fixed lists (enums)
-- ---------------------------------------------------------------------
create type public.user_role      as enum ('worker', 'foreman', 'owner');
create type public.tool_status    as enum ('Available', 'In Use', 'Under Repair', 'Lost');
create type public.tool_condition as enum ('Good', 'Fair', 'Poor');
create type public.item_category  as enum ('Feed', 'Seed', 'Fertilizer', 'Other Supply');
create type public.txn_type       as enum ('IN', 'OUT');

-- Readable IDs (T-0001, H-0001, I-001, TX-0001), same as sheet II-D
create sequence public.tools_id_seq;
create sequence public.tool_status_history_id_seq;
create sequence public.stock_items_id_seq;
create sequence public.stock_transactions_id_seq;

-- ---------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------

-- One row per login account (auth.users). Role decides what the user may do.
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null,
  email      text not null unique,
  role       public.user_role not null default 'worker',
  active     boolean not null default true,      -- set false instead of deleting (E3-13)
  created_at timestamptz not null default now()
);

-- UC_1 Register Tool, UC_2 Update Tool Status
create table public.tools (
  id            text primary key default 'T-' || lpad(nextval('public.tools_id_seq')::text, 4, '0'),
  name          text not null check (length(trim(name)) > 0),
  category      text not null check (length(trim(category)) > 0),
  condition     public.tool_condition not null,
  status        public.tool_status not null default 'Available',
  holder_id     uuid references public.profiles (id),
  remarks       text,                              -- latest remark, copied into the history
  date_acquired date not null default current_date,
  created_by    uuid references public.profiles (id) default auth.uid(),
  created_at    timestamptz not null default now(),
  constraint tools_holder_only_when_in_use check ((status = 'In Use') = (holder_id is not null))
);
alter sequence public.tools_id_seq owned by public.tools.id;

-- Audit trail of every status change (written by a trigger, never edited)
create table public.tool_status_history (
  id          text primary key default 'H-' || lpad(nextval('public.tool_status_history_id_seq')::text, 4, '0'),
  tool_id     text not null references public.tools (id),
  from_status public.tool_status,
  to_status   public.tool_status not null,
  holder_id   uuid references public.profiles (id),
  remarks     text,
  changed_by  uuid references public.profiles (id),  -- null only when changed by the admin in the SQL editor
  changed_at  timestamptz not null default now()
);
alter sequence public.tool_status_history_id_seq owned by public.tool_status_history.id;

-- UC_3 to UC_6: feeds, seeds, fertilizers, other supplies
create table public.stock_items (
  id                  text primary key default 'I-' || lpad(nextval('public.stock_items_id_seq')::text, 3, '0'),
  name                text not null unique check (length(trim(name)) > 0),
  category            public.item_category not null,
  unit                text not null check (length(trim(unit)) > 0),
  low_stock_threshold integer not null default 0 check (low_stock_threshold >= 0),
  current_qty         numeric(12, 2) not null default 0 check (current_qty >= 0),  -- NFR03
  active              boolean not null default true,
  created_at          timestamptz not null default now()
);
alter sequence public.stock_items_id_seq owned by public.stock_items.id;

-- Every stock-in and stock-out (append-only; corrections are new rows, E3-04)
create table public.stock_transactions (
  id          text primary key default 'TX-' || lpad(nextval('public.stock_transactions_id_seq')::text, 4, '0'),
  item_id     text not null references public.stock_items (id),
  txn_type    public.txn_type not null,
  quantity    numeric(12, 2) not null check (quantity > 0),                       -- NFR03
  txn_date    date not null default current_date check (txn_date <= current_date),
  supplier    text,
  purpose     text,
  recorded_by uuid references public.profiles (id) default auth.uid(),
  created_at  timestamptz not null default now(),
  constraint stock_in_needs_supplier check (txn_type <> 'IN'  or length(trim(coalesce(supplier, ''))) > 0),
  constraint stock_out_needs_purpose check (txn_type <> 'OUT' or length(trim(coalesce(purpose, ''))) > 0)
);
alter sequence public.stock_transactions_id_seq owned by public.stock_transactions.id;

create index on public.tools (status);
create index on public.tool_status_history (tool_id, changed_at desc);
create index on public.stock_transactions (item_id, txn_date);
create index on public.stock_transactions (txn_date desc);

-- ---------------------------------------------------------------------
-- 3. Functions and triggers
-- ---------------------------------------------------------------------

-- Role of the logged-in user (null if not logged in or deactivated)
create function public.my_role()
returns public.user_role
language sql stable security definer set search_path = ''
as $$
  select role from public.profiles where id = auth.uid() and active
$$;

-- New login account -> profile row (role defaults to worker)
create function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts that already existed before this file ran get a profile too
insert into public.profiles (id, email, full_name)
select u.id, u.email, coalesce(u.raw_user_meta_data ->> 'full_name', split_part(u.email, '@', 1))
from auth.users u
on conflict (id) do nothing;

-- UC_2 rules: holder required for In Use, cleared otherwise
create function public.normalize_tool_holder()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status = 'In Use' and new.holder_id is null then
    raise exception 'Holder is required when the status is In Use' using errcode = 'P0001';
  end if;
  if new.status <> 'In Use' then
    new.holder_id := null;
  end if;
  return new;
end;
$$;

create trigger tools_normalize_holder
  before update on public.tools
  for each row execute function public.normalize_tool_holder();

-- UC_2: every status or holder change is written to the history
create function public.log_tool_status_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status is distinct from old.status or new.holder_id is distinct from old.holder_id then
    insert into public.tool_status_history (tool_id, from_status, to_status, holder_id, remarks, changed_by)
    values (new.id, old.status, new.status, new.holder_id, new.remarks, auth.uid());
  end if;
  return new;
end;
$$;

create trigger tools_log_status_change
  after update on public.tools
  for each row execute function public.log_tool_status_change();

-- UC_3, UC_4, UC_6: a transaction updates the stock level in the same
-- database transaction; a stock-out larger than the balance is rejected (NFR03)
create function public.apply_stock_transaction()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_qty  numeric;
  v_name text;
  v_unit text;
begin
  select current_qty, name, unit into v_qty, v_name, v_unit
  from public.stock_items
  where id = new.item_id
  for update;                                     -- lock the row: two saves at once cannot oversell

  if not found then
    raise exception 'Item % does not exist', new.item_id using errcode = 'P0001';
  end if;

  if new.txn_type = 'OUT' and new.quantity > v_qty then
    raise exception 'Not enough stock for %: only % % available', v_name, trim_scale(v_qty), v_unit
      using errcode = 'P0001';
  end if;

  update public.stock_items
  set current_qty = current_qty + case when new.txn_type = 'IN' then new.quantity else -new.quantity end
  where id = new.item_id;

  return new;
end;
$$;

create trigger stock_transactions_apply
  before insert on public.stock_transactions
  for each row execute function public.apply_stock_transaction();

-- ---------------------------------------------------------------------
-- 4. Views (security_invoker = the caller's permissions apply)
-- ---------------------------------------------------------------------

-- Unified inventory view for every logged-in user (UC_6)
create view public.v_inventory with (security_invoker = true) as
select id, name, category, unit, current_qty, low_stock_threshold,
       case when current_qty < low_stock_threshold then 'LOW STOCK' else 'OK' end as stock_status
from public.stock_items
where active;

-- Low-stock alert panel for every logged-in user (UC_5)
create view public.v_low_stock_items with (security_invoker = true) as
select * from public.v_inventory where stock_status = 'LOW STOCK';

-- Dashboard views: Foreman and Owner only (UC_7, NFR01, NFR02)
create view public.v_dashboard_tool_status with (security_invoker = true) as
select s.status, count(t.id)::int as tool_count
from unnest(enum_range(null::public.tool_status)) as s (status)
left join public.tools t on t.status = s.status
where (select public.my_role()) in ('foreman', 'owner')
group by s.status
order by s.status;

create view public.v_dashboard_stock_by_category with (security_invoker = true) as
select c.category,
       count(i.id)::int as item_count,
       count(i.id) filter (where i.current_qty < i.low_stock_threshold)::int as low_stock_count
from unnest(enum_range(null::public.item_category)) as c (category)
left join public.stock_items i on i.category = c.category and i.active
where (select public.my_role()) in ('foreman', 'owner')
group by c.category
order by c.category;

create view public.v_recent_transactions with (security_invoker = true) as
select t.id, t.txn_date, t.txn_type, i.name as item_name, t.quantity, i.unit,
       coalesce(t.supplier, t.purpose) as supplier_or_purpose,
       p.full_name as recorded_by, t.created_at
from public.stock_transactions t
join public.stock_items i on i.id = t.item_id
left join public.profiles p on p.id = t.recorded_by
where (select public.my_role()) in ('foreman', 'owner')
order by t.created_at desc
limit 20;

-- ---------------------------------------------------------------------
-- 5. Weekly report (UC_8): supabase.rpc('weekly_report', { p_week_start: '2026-11-30' })
-- ---------------------------------------------------------------------
create function public.weekly_report(p_week_start date)
returns table (
  item_id text, item_name text, category public.item_category, unit text,
  stock_in numeric, stock_out numeric, end_qty numeric,
  low_stock_threshold integer, stock_status text
)
language plpgsql stable security invoker set search_path = ''
as $$
#variable_conflict use_column
begin
  if coalesce((select public.my_role())::text, '') not in ('foreman', 'owner') then
    raise exception 'Only the Foreman or the Owner can generate reports' using errcode = '42501';
  end if;
  if extract(isodow from p_week_start) <> 1 then
    raise exception 'A report week must start on a Monday' using errcode = 'P0001';
  end if;
  if p_week_start > current_date then
    raise exception 'Cannot generate a report for a future week' using errcode = 'P0001';
  end if;

  return query
  select i.id, i.name, i.category, i.unit,
         coalesce(sum(t.quantity) filter (where t.txn_type = 'IN'  and t.txn_date between p_week_start and p_week_start + 6), 0),
         coalesce(sum(t.quantity) filter (where t.txn_type = 'OUT' and t.txn_date between p_week_start and p_week_start + 6), 0),
         coalesce(sum(case when t.txn_type = 'IN' then t.quantity else -t.quantity end)
                  filter (where t.txn_date <= p_week_start + 6), 0),
         i.low_stock_threshold,
         case when coalesce(sum(case when t.txn_type = 'IN' then t.quantity else -t.quantity end)
                            filter (where t.txn_date <= p_week_start + 6), 0) < i.low_stock_threshold
              then 'LOW STOCK' else 'OK' end
  from public.stock_items i
  left join public.stock_transactions t on t.item_id = i.id
  where i.active
  group by i.id
  order by i.id;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Permissions: column grants + Row Level Security (II-E, E.2)
-- ---------------------------------------------------------------------
revoke all on public.profiles, public.tools, public.tool_status_history,
  public.stock_items, public.stock_transactions from anon, authenticated;
revoke all on public.v_inventory, public.v_low_stock_items, public.v_dashboard_tool_status,
  public.v_dashboard_stock_by_category, public.v_recent_transactions from anon, authenticated;

grant select on public.profiles, public.tools, public.tool_status_history,
  public.stock_items, public.stock_transactions to authenticated;
grant select on public.v_inventory, public.v_low_stock_items, public.v_dashboard_tool_status,
  public.v_dashboard_stock_by_category, public.v_recent_transactions to authenticated;

-- Only these columns can be written from the app (IDs, stock levels and audit fields cannot)
grant insert (name, category, condition, date_acquired)                  on public.tools to authenticated;
grant update (name, category, condition, status, holder_id, remarks)     on public.tools to authenticated;
grant insert (name, category, unit)                                      on public.stock_items to authenticated;
grant update (name, category, unit, low_stock_threshold, active)         on public.stock_items to authenticated;
grant insert (item_id, txn_type, quantity, txn_date, supplier, purpose)  on public.stock_transactions to authenticated;
grant usage on sequence public.tools_id_seq, public.stock_items_id_seq,
  public.stock_transactions_id_seq to authenticated;

revoke execute on function public.my_role(), public.weekly_report(date) from public, anon;
grant  execute on function public.my_role(), public.weekly_report(date) to authenticated;
revoke execute on function public.handle_new_user(), public.normalize_tool_holder(),
  public.log_tool_status_change(), public.apply_stock_transaction() from public, anon, authenticated;

alter table public.profiles            enable row level security;
alter table public.tools               enable row level security;
alter table public.tool_status_history enable row level security;
alter table public.stock_items         enable row level security;
alter table public.stock_transactions  enable row level security;

-- profiles: every active user can read staff names (needed to pick a tool holder)
create policy "Active users read profiles" on public.profiles
  for select to authenticated using ((select public.my_role()) is not null);

-- tools: everyone reads; workers and foreman register and update; nobody deletes
create policy "Active users read tools" on public.tools
  for select to authenticated using ((select public.my_role()) is not null);
create policy "Workers and foreman register tools" on public.tools
  for insert to authenticated
  with check ((select public.my_role()) in ('worker', 'foreman') and status = 'Available' and holder_id is null);
create policy "Workers and foreman update tools" on public.tools
  for update to authenticated
  using ((select public.my_role()) in ('worker', 'foreman'))
  with check ((select public.my_role()) in ('worker', 'foreman'));

-- tool_status_history: read-only for everyone (rows come from the trigger)
create policy "Active users read tool history" on public.tool_status_history
  for select to authenticated using ((select public.my_role()) is not null);

-- stock_items: everyone reads; workers and foreman add items; only foreman and owner change thresholds
create policy "Active users read items" on public.stock_items
  for select to authenticated using ((select public.my_role()) is not null);
create policy "Workers and foreman add items" on public.stock_items
  for insert to authenticated with check ((select public.my_role()) in ('worker', 'foreman'));
create policy "Foreman and owner edit items and thresholds" on public.stock_items
  for update to authenticated
  using ((select public.my_role()) in ('foreman', 'owner'))
  with check ((select public.my_role()) in ('foreman', 'owner'));

-- stock_transactions: everyone reads; workers and foreman log their own; nobody edits or deletes
create policy "Active users read transactions" on public.stock_transactions
  for select to authenticated using ((select public.my_role()) is not null);
create policy "Workers and foreman log transactions" on public.stock_transactions
  for insert to authenticated
  with check ((select public.my_role()) in ('worker', 'foreman') and recorded_by = (select auth.uid()));
