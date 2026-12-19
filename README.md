# QR Menu: Restaurant + Theatre demo

One ordering engine, two venues. The venue profile decides the words, screens and rules
(same idea as `architecture/multi_venue.sql`).

| | Restaurant (Ragam Kitchen) | Theatre (Ragam Cinemas) |
|---|---|---|
| Guest scans | Table QR (`#/q/r/5`) | Seat QR (`#/q/t/S2-F12`) |
| Ordering | Any time | 30 min before show → end of show |
| Payment | Pay at the end | Pay first |
| Delivery | Now | Now / interval / pickup |
| Staff screens | Kitchen, Bar, Waiter, Cashier, Menu, Today | Kitchen, Snack counter, Seat runner, Cashier, Menu, Shows, Today |

Plain HTML/CSS/JS. No build step, no npm install.

## Deploy to Vercel (5 minutes)

**Option A: GitHub (easiest to update later)**
1. Create a new GitHub repo and upload the files in this folder (index.html, app.js, styles.css, config.js, vercel.json, README.md).
2. On vercel.com, click **Add New… → Project**, then import the repo.
3. Framework preset: **Other**. Leave the build command and output directory empty. Click **Deploy**.

**Option B: Vercel CLI**
```bash
npm i -g vercel
cd qr-menu-demo
vercel          # first deploy (preview link)
vercel --prod   # production link
```

## How to demo

1. Open the home page. Click **Table 5** (opens the guest menu in a new tab).
2. Open **Kitchen** from the restaurant's staff screens in another window, side by side.
3. Order on the guest tab. The ticket appears in the kitchen instantly. Click Start → Done.
   Then use Bar, then Waiter → Served, then Cashier → Settle bill.
4. Theatre: tap any seat in **Screen 2** (a show is running). Screen 1 is closed, so ordering is blocked.
   Order, pick "At the interval", then pay (demo UPI button, or Cashier → Paid).
   Kitchen and Snack counter each finish their part, and the order moves to the Seat runner.
   On **Shows**, press "Interval now" to see the runner alert.
5. **Menu & stock**: mark a dish sold out and watch it grey out on the guest phone.
6. **Reset demo data** at the bottom of the home page clears everything.

## Local mode vs cloud sync

Out of the box the demo runs in **local mode**: data lives in the browser, and tabs of the
same browser stay in sync. That's enough for a laptop demo.

To make **a real phone scanning a QR show up on the laptop's kitchen screen**, turn on cloud
sync with a free Supabase project:

1. Create a project at supabase.com. In the **SQL editor**, run:
   ```sql
   create table demo_orders (id text primary key, data jsonb not null, created_at timestamptz default now());
   create table demo_kv (key text primary key, value jsonb);
   alter table demo_orders enable row level security;
   alter table demo_kv enable row level security;
   create policy demo_all on demo_orders for all using (true) with check (true);
   create policy demo_all on demo_kv for all using (true) with check (true);
   alter publication supabase_realtime add table demo_orders, demo_kv;
   ```
2. Go to Project Settings → API. Copy the **Project URL** and the **anon public key** into `config.js`.
3. Redeploy. The badge on the home page changes to "Cloud sync on". Use **Show QR** to scan with a phone.

⚠️ These demo tables are open to anyone with the link, which is fine for a demo but **not for real
customers**. The production version uses `saas_schema.sql` + `theatre_mode.sql` + `multi_venue.sql`
(tenant wall, QR tokens, server-side prices).

## Files
- `index.html`: shell
- `app.js`: everything (profiles, menu, store, guest + staff screens)
- `styles.css`: light restaurant theme, dark theatre theme, staff screens
- `config.js`: optional Supabase keys
