# FarmStock

A web-based farm inventory system for tools, feeds, seeds, fertilizers and other supplies.
Built with React (Vite), Tailwind CSS and Supabase.

| Use case | Where in the app | Who |
| --- | --- | --- |
| UC_1 Register Tool | Tools > + Add Tool | Worker, Foreman |
| UC_2 Update Tool Status | Tools > Update Status | Worker, Foreman |
| UC_3 Log Stock In | Inventory > Stock In | Worker, Foreman |
| UC_4 Log Stock Out | Inventory > Stock Out | Worker, Foreman |
| UC_5 Low Stock Alert | Inventory alert panel, header badge, Set Threshold | Everyone sees alerts; Foreman, Owner set thresholds |
| UC_6 Manage Supply Stock | Inventory > Fertilizer / Other Supply | Worker, Foreman |
| UC_7 View Dashboard | Dashboard | Foreman, Owner |
| UC_8 Weekly Report | Reports > Generate Report, Download PDF, Print | Foreman, Owner |

## 1. Requirements

- Node.js 22 or newer (`node -v` to check)
- A Supabase project

## 2. Database (Supabase)

1. Supabase Dashboard > SQL Editor > New query: run `supabase/01_schema.sql`.
2. Authentication > Users > Add user > Create new user: add the 4 test accounts
   (RTM sheet II-C), ticking **Auto Confirm User**.
3. SQL Editor: run `supabase/02_seed.sql` (loads the RTM sheet II-D test data).
   Run it again any time to reset the data before a demo.
4. Authentication > Sign In / Providers: turn off **Allow new users to sign up**.

## 3. Run the app

```bash
npm install
cp .env.example .env.local     # Windows: copy .env.example .env.local
# put your Project URL and publishable key in .env.local (Supabase > Connect)
npm run dev
```

Open http://localhost:5173 and log in with one of the test accounts.

## 4. Deploy (Vercel)

1. Vercel > Add New > Project: import this GitHub repository. Leave the build settings
   as they are, `vercel.json` already sets them.
2. Before clicking Deploy, open **Environment Variables** and add `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_PUBLISHABLE_KEY` (same values as `.env.local`).
3. Deploy. If a variable is missing, the build stops and names it. Variables are read at
   build time, so redeploy after changing one.

`vercel.json` also makes page refreshes work on every route.

## Project structure

```
supabase/01_schema.sql     tables, rules (RLS), views, weekly_report()
supabase/02_seed.sql       test dataset (RTM II-D)
src/lib/farmstockApi.js    every Supabase call, one function per use case
src/pages/                 Login, Dashboard, Tools, Inventory, Reports
src/components/            layout, forms, badges, modals
```

Business rules are enforced twice: in the forms (clear messages) and in the database
(constraints, triggers and Row Level Security), so they hold even if someone bypasses the app.
