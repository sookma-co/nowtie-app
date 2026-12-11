# Nowtie: go-live guide (about 20 minutes)

You need: the Sookma accounts for Supabase, Vercel and Hostinger, and the files in this folder.
Do the parts in order. Free plans are enough for all of it.

## Part 1. Supabase (database and staff login)

1. Go to https://supabase.com/dashboard and click **New project**.
   - Name: `nowtie`
   - Database password: click **Generate a password** and save it in your password manager.
   - Region: **Southeast Asia (Singapore)**, which is closest to Indonesia.
   - Click **Create new project** and wait about 2 minutes.
2. Left menu, **SQL Editor**, then **New query**. Open `supabase/migrations/20261211000000_init.sql`, copy all of it, paste it, and click **Run**. You should see "Success. No rows returned".
3. Left menu, **Authentication**:
   - **Sign In / Providers**: turn **off** "Allow new users to sign up". Staff accounts are only made by you.
   - **URL Configuration**: set Site URL to `https://nowtie.sookma.works` and save.
   - **Users**, **Add user**, **Create new user**: enter your email and a strong password, tick **Auto Confirm User**, and click Create.
4. Back in **SQL Editor**, open `3-first-store.sql`. Change the store name, the short name (lowercase, no spaces), the counter label and **your login email**. Then click **Run**.
5. Left menu, **Project Settings**, then **API Keys** (and **Data API** for the URL). Keep this tab open for Part 2. You need:
   - Project URL (looks like `https://abcd.supabase.co`)
   - **Publishable** key (or the legacy **anon** key)
   - **Secret** key (or the legacy **service_role** key). This one is secret.

## Part 2. Vercel (the website)

1. Go to https://vercel.com/new. Under "Import Git Repository" pick **sookma-co/nowtie-app**.
   If it isn't listed, click **Adjust GitHub App Permissions** and allow `nowtie-app`.
2. Leave Framework as **Next.js** and the build settings as they are.
3. Open **Environment Variables**. Open the secrets you generated with `npm run secrets` and copy the five lines without `#` (the two VAPID keys, VAPID_SUBJECT, CRON_SECRET and APP_URL). Paste them into the first Key box. Vercel splits them into rows by itself.
   Then add the three Supabase ones from Part 1:
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = Publishable (anon) key
   - `SUPABASE_SERVICE_ROLE_KEY` = Secret (service_role) key
   You should have **8 variables** in total.
4. Click **Deploy** and wait about 2 minutes. You'll get a `nowtie-app-xxxx.vercel.app` link, which already works.

## Part 3. The subdomain nowtie.sookma.works

1. In Vercel, open the project, then **Settings**, **Domains**. Type `nowtie.sookma.works` and click **Add**.
2. Vercel shows a **CNAME** record with a value (something like `xxxx.vercel-dns-017.com`). Copy that exact value.
3. In Hostinger hPanel, go to **Domains**, then **sookma.works**, then **DNS / Nameservers**, then **Manage DNS records**. Add:
   - Type: **CNAME**
   - Name: **nowtie**
   - Points to / Target: the value from Vercel
   - TTL: leave the default
   Click **Add record**.
   (If sookma.works's DNS is managed somewhere else, such as Cloudflare, add the same record there and set it to "DNS only".)
4. Back in Vercel, the domain turns to **Valid Configuration** within a few minutes (sometimes up to an hour). HTTPS is set up for you.

## Part 4. Background sender (after the domain works)

1. In Supabase **SQL Editor**, open `4-cron-SECRET-delete-after-use.sql`, paste it and click **Run**.
   This makes Supabase check for unsent notifications every minute and clean up old data every hour.

## Part 5. Try it

1. On your Android phone, open `https://nowtie.sookma.works/staff` and sign in with the login from Part 1.
2. Tap **QR poster untuk konter**, then print it or show it on another screen.
3. With a second phone (or the same one), scan the QR, type `123`, tap **Kabari saya**, then **Allow**, and lock the phone.
4. On the staff board tap **Siap** on 123. The notification should arrive in about 6 seconds.

## Part 6. Clean up

Delete the secrets you generated with `npm run secrets` and `4-cron-SECRET-delete-after-use.sql` from this folder once
everything works. The values are safe inside Vercel and Supabase.

### More staff or stores later
- New staff member: Supabase > Authentication > Add user, then in SQL Editor:
  `insert into tenant_members (tenant_id, user_id, role) select t.id, u.id, 'staff' from tenants t, auth.users u where t.slug = 'kopi-senja' and u.email = 'kasir@example.com';`
- New store: run `3-first-store.sql` again with new values.
