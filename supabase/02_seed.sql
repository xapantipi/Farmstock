-- =====================================================================
-- FarmStock: pre-migrated test dataset (sheet II-D of the RTM)
--
-- BEFORE RUNNING
--   1. 01_schema.sql has been run.
--   2. The 4 test accounts from sheet II-C exist:
--      Authentication > Users > Add user > Create new user,
--      tick "Auto Confirm User".
--
-- HOW TO RUN: SQL Editor > New query > paste this whole file > Run.
-- Running it again resets all tools, items and transactions to this seed
-- (use it before each full test run, E3-11). Login accounts are kept.
-- =====================================================================

-- Stop early if the test accounts are missing
do $$
begin
  if (select count(*) from public.profiles
      where email in ('worker1@farmstock.test', 'worker2@farmstock.test',
                      'foreman@farmstock.test', 'owner@farmstock.test')) < 4 then
    raise exception 'Create the 4 test accounts first (Authentication > Users > Add user, see sheet II-C), then run this file again';
  end if;
end $$;

-- Reset FarmStock data and ID counters
truncate public.stock_transactions, public.tool_status_history, public.tools, public.stock_items restart identity;

-- D.1 profiles: names and roles of the test accounts
update public.profiles p
set full_name = v.full_name, role = v.role::public.user_role, active = true
from (values
  ('worker1@farmstock.test', 'Worker One (Test)', 'worker'),
  ('worker2@farmstock.test', 'Worker Two (Test)', 'worker'),
  ('foreman@farmstock.test', 'Foreman (Test)',    'foreman'),
  ('owner@farmstock.test',   'Owner (Test)',      'owner')
) as v (email, full_name, role)
where p.email = v.email;

-- D.2 tools (all four statuses)
insert into public.tools (id, name, category, condition, status, holder_id, date_acquired, created_by)
select v.id, v.name, v.category, v.condition::public.tool_condition, v.status::public.tool_status,
       h.id, v.acquired::date, f.id
from (values
  ('T-0001', 'Shovel',           'Hand Tool',          'Good', 'Available',    null,                     '2026-08-03'),
  ('T-0002', 'Bolo (machete)',   'Hand Tool',          'Good', 'Available',    null,                     '2026-08-03'),
  ('T-0003', 'Wheelbarrow',      'Hauling',            'Fair', 'In Use',       'worker2@farmstock.test', '2026-08-10'),
  ('T-0004', 'Knapsack Sprayer', 'Spraying Equipment', 'Fair', 'Under Repair', null,                     '2026-08-10'),
  ('T-0005', 'Brush Cutter',     'Power Tool',         'Good', 'In Use',       'worker1@farmstock.test', '2026-08-17'),
  ('T-0006', 'Pickaxe',          'Hand Tool',          'Poor', 'Lost',         null,                     '2026-08-17'),
  ('T-0007', 'Water Pump',       'Irrigation',         'Good', 'Available',    null,                     '2026-08-24'),
  ('T-0008', 'Rake',             'Hand Tool',          'Good', 'Available',    null,                     '2026-08-24')
) as v (id, name, category, condition, status, holder_email, acquired)
left join public.profiles h on h.email = v.holder_email
cross join (select id from public.profiles where email = 'foreman@farmstock.test') f
order by v.id;

-- D.3 tool_status_history
insert into public.tool_status_history (id, tool_id, from_status, to_status, holder_id, remarks, changed_by, changed_at)
select v.id, v.tool_id, v.from_status::public.tool_status, v.to_status::public.tool_status,
       h.id, v.remarks, c.id, v.changed_at::timestamptz
from (values
  ('H-0001', 'T-0003', 'Available', 'In Use',       'worker2@farmstock.test', 'Hauling compost to Field 1',         'worker2@farmstock.test', '2026-12-01 07:30+08'),
  ('H-0002', 'T-0004', 'Available', 'Under Repair', null,                     'Nozzle leaking, sent to repair shop', 'foreman@farmstock.test', '2026-12-02 09:15+08'),
  ('H-0003', 'T-0005', 'Available', 'In Use',       'worker1@farmstock.test', 'Clearing grass along the fence',     'worker1@farmstock.test', '2026-12-03 08:00+08'),
  ('H-0004', 'T-0006', 'In Use',    'Lost',         null,                     'Not returned after work in Field 2', 'foreman@farmstock.test', '2026-12-05 16:45+08')
) as v (id, tool_id, from_status, to_status, holder_email, remarks, changed_by_email, changed_at)
left join public.profiles h on h.email = v.holder_email
join public.profiles c on c.email = v.changed_by_email
order by v.id;

-- D.4 stock_items (current_qty starts at 0 and is filled by the transactions below)
insert into public.stock_items (id, name, category, unit, low_stock_threshold)
values
  ('I-001', 'Hog Grower Feed',    'Feed',         'sack (50 kg)', 5),
  ('I-002', 'Chicken Layer Mash', 'Feed',         'sack (50 kg)', 5),
  ('I-003', 'Yellow Corn Seeds',  'Seed',         'kg',           10),
  ('I-004', 'Rice Seeds',         'Seed',         'kg',           10),
  ('I-005', 'Pechay Seeds',       'Seed',         'pack',         5),
  ('I-006', 'Urea 46-0-0',        'Fertilizer',   'sack (50 kg)', 4),
  ('I-007', 'Complete 14-14-14',  'Fertilizer',   'sack (50 kg)', 3),
  ('I-008', 'Nylon Twine',        'Other Supply', 'roll',         2),
  ('I-009', 'Goat Pellets',       'Feed',         'sack (25 kg)', 5);

-- D.5 stock_transactions: opening balances (2026-11-23), then the report week 2026-11-30 to 2026-12-06
insert into public.stock_transactions (id, txn_date, item_id, txn_type, quantity, supplier, purpose, recorded_by)
select v.id, v.txn_date::date, v.item_id, v.txn_type::public.txn_type, v.quantity, v.supplier, v.purpose, r.id
from (values
  ('TX-0001', '2026-11-23', 'I-001', 'IN',  10, 'Opening balance',       null,                          'foreman@farmstock.test'),
  ('TX-0002', '2026-11-23', 'I-002', 'IN',   8, 'Opening balance',       null,                          'foreman@farmstock.test'),
  ('TX-0003', '2026-11-23', 'I-003', 'IN',  50, 'Opening balance',       null,                          'foreman@farmstock.test'),
  ('TX-0004', '2026-11-23', 'I-004', 'IN',  20, 'Opening balance',       null,                          'foreman@farmstock.test'),
  ('TX-0005', '2026-11-23', 'I-005', 'IN',  10, 'Opening balance',       null,                          'foreman@farmstock.test'),
  ('TX-0006', '2026-11-23', 'I-006', 'IN',   4, 'Opening balance',       null,                          'foreman@farmstock.test'),
  ('TX-0007', '2026-11-23', 'I-007', 'IN',   5, 'Opening balance',       null,                          'foreman@farmstock.test'),
  ('TX-0008', '2026-11-23', 'I-008', 'IN',  10, 'Opening balance',       null,                          'foreman@farmstock.test'),
  ('TX-0009', '2026-11-23', 'I-009', 'IN',   7, 'Opening balance',       null,                          'foreman@farmstock.test'),
  ('TX-0010', '2026-12-01', 'I-001', 'IN',  10, 'Santos Agrivet Supply', null,                          'worker1@farmstock.test'),
  ('TX-0011', '2026-12-01', 'I-002', 'OUT',  3, null,                    'Layer house morning feeding', 'worker1@farmstock.test'),
  ('TX-0012', '2026-12-01', 'I-006', 'IN',   4, 'Santos Agrivet Supply', null,                          'worker2@farmstock.test'),
  ('TX-0013', '2026-12-02', 'I-001', 'OUT',  4, null,                    'Piggery feeding',             'worker1@farmstock.test'),
  ('TX-0014', '2026-12-02', 'I-003', 'OUT', 10, null,                    'Planting, Field 3',           'worker2@farmstock.test'),
  ('TX-0015', '2026-12-02', 'I-007', 'OUT',  3, null,                    'Side-dressing, Field 3 corn', 'worker2@farmstock.test'),
  ('TX-0016', '2026-12-03', 'I-002', 'OUT',  2, null,                    'Layer house morning feeding', 'worker1@farmstock.test'),
  ('TX-0017', '2026-12-03', 'I-004', 'OUT', 12, null,                    'Seedbed sowing, Field 1',     'worker2@farmstock.test'),
  ('TX-0018', '2026-12-04', 'I-001', 'OUT',  4, null,                    'Piggery feeding',             'worker1@farmstock.test'),
  ('TX-0019', '2026-12-04', 'I-005', 'IN',   5, 'Rural Seed Center',     null,                          'worker1@farmstock.test'),
  ('TX-0020', '2026-12-05', 'I-006', 'OUT',  2, null,                    'Basal application, Field 2',  'worker2@farmstock.test'),
  ('TX-0021', '2026-12-05', 'I-009', 'OUT',  2, null,                    'Goat pen feeding',            'worker1@farmstock.test')
) as v (id, txn_date, item_id, txn_type, quantity, supplier, purpose, recorded_by_email)
join public.profiles r on r.email = v.recorded_by_email
order by v.id;

-- Continue the ID counters after the seed rows (next tool = T-0009, next item = I-010, ...)
select setval('public.tools_id_seq',               (select max(substr(id, 3)::int) from public.tools));
select setval('public.tool_status_history_id_seq', (select max(substr(id, 3)::int) from public.tool_status_history));
select setval('public.stock_items_id_seq',         (select max(substr(id, 3)::int) from public.stock_items));
select setval('public.stock_transactions_id_seq',  (select max(substr(id, 4)::int) from public.stock_transactions));

-- Check: should match sheet II-D, D.4
-- I-001 12, I-002 3 LOW, I-003 40, I-004 8 LOW, I-005 15, I-006 6, I-007 2 LOW, I-008 10, I-009 5
select id, name, current_qty, low_stock_threshold, stock_status from public.v_inventory order by id;
