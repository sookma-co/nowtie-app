# Nowtie

Customers scan a QR poster at a store's counter, type the number on their receipt, and get a
Web Push notification on their Android phone when the order is ready. No app, no sign-up.
Staff use a live board on any phone or tablet and tap **Siap** when an order is ready.

Live at **https://nowtie.sookma.works** (Next.js on Vercel, Supabase for database and staff login).

## How it works

```
Customer phone (Chrome)                Nowtie (Vercel)                     Supabase
───────────────────────                ───────────────                     ────────
scan poster /s/<poster code>   ──►     joinOrder: rate limit, find or      orders, tickets
type "124"                             open order 124, issue ticket token  (service role)
/t/<ticket token>              ◄──     status page (polls every 4 s)
"Kabari saya" → Allow          ──►     save push subscription on ticket

Staff board /staff             ──►     markReady (RLS as staff user)  ──►  trigger queues push job
                                       after 6 s undo window:              (push_jobs table)
lock-screen notification       ◄──     worker claims jobs, sends Web Push
                                       Supabase cron calls /api/jobs every minute as a safety net
```

### Code layout

| Path | What lives there |
| --- | --- |
| `src/app` | Routes only: pages and API handlers, kept thin |
| `src/features/customer`, `src/features/staff` | UI components and server actions for each side |
| `src/server` | Server-only logic: customer access, push worker, staff session gate, rate limits, Supabase clients |
| `src/lib` | Pure shared code (order numbers, browser detection, push text), unit tested |
| `supabase/migrations` | Database schema, row-level security, triggers and queue functions |
| `supabase/tests` | SQL tests that prove one store can never touch another store's data |
| `scripts` | Admin scripts: create a store, add staff, generate keys |

### Security

- **Tenant isolation in the database.** Staff queries run as the signed-in user, and row-level
  security limits them to their own store. Staff cannot read customer push keys, the queue or
  rate-limit tables. `npm run test:db` checks all of this.
- **Customers never touch the database.** Their requests go through the server, which proves
  access with the poster code (to join) or a 256-bit ticket token (to see one order). Only the
  SHA-256 hash of a ticket token is stored.
- **Secrets stay on the server.** The service role key, VAPID private key and cron secret are
  only read in `src/server/env.ts`, which cannot be imported by browser code.
- **Abuse limits.** Join and push-subscribe are rate limited per IP (hashed, never stored raw)
  and per store. At most 10 phones per order and 3 reminders per order.
- **Browser hardening.** Strict CSP, HSTS, no framing, `Referrer-Policy: no-referrer` (order
  links are secret), same-origin checks on JSON endpoints, Server Actions' built-in origin check.
- **Minimal personal data (UU PDP).** No names or phone numbers. Push details are deleted 30
  minutes after pickup and every order link expires after 12 hours.
- **Known trade-off:** anyone standing at the counter can follow any order number's status.
  It reveals only "preparing/ready" for that number. Owners can rotate the poster QR if a
  photo of it leaks.

## Run it locally

```bash
npm install
cp .env.example .env.local      # fill in Supabase keys
npm run secrets                 # paste the output into .env.local
npm run dev
npm run check                   # lint + types + unit tests
npm run test:db                 # needs a scratch Postgres (PGHOST etc.)
```

## Deploy (first time)

1. **Supabase**: create a project (region: Singapore). In SQL Editor, run
   `supabase/migrations/20261211000000_init.sql`. Copy the URL, anon key and service role key
   from Project Settings > API.
2. **Vercel**: import this GitHub repo. Add every variable from `.env.example`
   (generate VAPID keys and `CRON_SECRET` with `npm run secrets`). Deploy.
3. **Domain**: in Vercel > Domains add `nowtie.sookma.works`, then add the DNS record Vercel shows
   (a `CNAME` for `nowtie` pointing to Vercel) at the sookma.works DNS provider.
4. **Supabase Auth**: Authentication > URL Configuration, set Site URL to
   `https://nowtie.sookma.works`. Turn off public sign-ups (staff accounts are created by script).
5. **Cron**: in Supabase SQL Editor run `supabase/cron.sql` after putting in the real
   `CRON_SECRET`.
6. **First store**:
   `npm run tenant:create -- --name "Kopi Senja" --slug kopi-senja --counter "Konter 3" --owner you@example.com`
   then sign in at `/staff`, open **QR poster untuk konter** and print it.

## Later

Designed for: ordering (orders already carry their own id and status), per-store plans
(`tenants.plan`), WhatsApp as a paid add-on (another job kind in `push_jobs`), iPhone via App Clip.
