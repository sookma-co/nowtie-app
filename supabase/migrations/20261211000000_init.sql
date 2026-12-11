-- Nowtie: initial schema.
-- Security model:
--   * Customers are anonymous. They never talk to the database directly: every
--     customer action goes through the Next.js server using the service role.
--     So the anon role gets no table access at all.
--   * Staff sign in with Supabase Auth. Row-level security limits every staff
--     query to the tenants they are a member of.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- tenants
create table public.tenants (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  name          text not null check (char_length(name) between 1 and 80),
  counter_label text not null default '' check (char_length(counter_label) <= 40),
  -- Random code printed on the counter poster. Rotating it retires old posters.
  poster_code   text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  -- Ready for per-tenant subscriptions later.
  plan          text not null default 'free' check (plan in ('free', 'pro')),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);

create type public.member_role as enum ('owner', 'staff');

create table public.tenant_members (
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       public.member_role not null default 'staff',
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index on public.tenant_members (user_id);

-- ---------------------------------------------------------------- orders
create type public.order_status as enum ('preparing', 'ready', 'picked_up', 'cancelled');

create table public.orders (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants(id) on delete cascade,
  -- The number printed on the store's own receipt, e.g. "124" or "A12".
  number        text not null check (number ~ '^[A-Z0-9]{1,8}$'),
  status        public.order_status not null default 'preparing',
  created_by    text not null default 'customer' check (created_by in ('customer', 'staff')),
  reminders     smallint not null default 0,
  created_at    timestamptz not null default now(),
  ready_at      timestamptz,
  closed_at     timestamptz,
  -- After this the order link stops working and push data is deleted.
  expires_at    timestamptz not null default now() + interval '12 hours'
);
-- Only one open order per number per store at a time.
create unique index orders_open_number on public.orders (tenant_id, number)
  where status in ('preparing', 'ready');
create index orders_board on public.orders (tenant_id, status, created_at);

-- --------------------------------------------------- customer tickets + push
-- A ticket is one customer's link to one order (two friends = two tickets).
-- Only the SHA-256 hash of the ticket token is stored, so a database leak
-- does not expose working links.
create table public.tickets (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders(id) on delete cascade,
  token_hash  text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  push_endpoint text,
  push_p256dh   text,
  push_auth     text,
  push_enabled_at timestamptz,
  page_seen_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index on public.tickets (order_id);

-- --------------------------------------------------------------- push queue
create type public.push_kind as enum ('ready', 'reminder');
create type public.job_state as enum ('pending', 'sending', 'done', 'failed', 'cancelled');

create table public.push_jobs (
  id         bigint generated always as identity primary key,
  order_id   uuid not null references public.orders(id) on delete cascade,
  kind       public.push_kind not null,
  state      public.job_state not null default 'pending',
  attempts   smallint not null default 0,
  run_at     timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now()
);
create index push_jobs_due on public.push_jobs (run_at) where state = 'pending';

-- ------------------------------------------------------------ rate limiting
create table public.rate_limits (
  key          text primary key,
  window_start timestamptz not null,
  hits         integer not null
);

-- Returns true when the call is allowed. Fixed window, atomic upsert.
create or replace function public.rate_limit_hit(p_key text, p_max integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hits integer;
begin
  insert into rate_limits as r (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update
    set hits = case when r.window_start < now() - make_interval(secs => p_window_seconds)
                    then 1 else r.hits + 1 end,
        window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds)
                    then now() else r.window_start end
  returning hits into v_hits;
  return v_hits <= p_max;
end;
$$;

-- ------------------------------------------------------------------ helpers
create or replace function public.is_member(p_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from tenant_members
    where tenant_id = p_tenant and user_id = auth.uid()
  );
$$;

-- Status changes keep timestamps right and queue the push.
-- Ready pushes wait 6 seconds so staff can undo a wrong tap.
create or replace function public.orders_on_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = old.status then
    return new;
  end if;

  if new.status = 'ready' then
    new.ready_at := now();
    insert into push_jobs (order_id, kind, run_at)
    values (new.id, 'ready', now() + interval '6 seconds');
  elsif old.status = 'ready' and new.status = 'preparing' then
    -- Undo: drop the push if it has not gone out yet.
    new.ready_at := null;
    update push_jobs set state = 'cancelled'
      where order_id = new.id and state = 'pending';
  end if;

  if new.status in ('picked_up', 'cancelled') then
    new.closed_at := now();
    update push_jobs set state = 'cancelled'
      where order_id = new.id and state = 'pending';
  end if;

  return new;
end;
$$;

create trigger orders_status_change
  before update of status on public.orders
  for each row execute function public.orders_on_status_change();

-- Staff "Ingatkan lagi": at most 3 reminders per order.
create or replace function public.send_reminder(p_order uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant uuid;
begin
  select tenant_id into v_tenant from orders
    where id = p_order and status = 'ready' and reminders < 3
    for update;
  if v_tenant is null or not is_member(v_tenant) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update orders set reminders = reminders + 1 where id = p_order;
  insert into push_jobs (order_id, kind) values (p_order, 'reminder');
end;
$$;

-- Owner: retire the printed poster (e.g. a photo of it leaked online).
create or replace function public.rotate_poster_code(p_tenant uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if not exists (select 1 from tenant_members
                  where tenant_id = p_tenant and user_id = auth.uid() and role = 'owner') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update tenants set poster_code = encode(extensions.gen_random_bytes(12), 'hex')
   where id = p_tenant returning poster_code into v_code;
  return v_code;
end;
$$;

-- Worker: claim due jobs without two workers taking the same one.
create or replace function public.claim_push_jobs(p_limit integer default 50)
returns setof public.push_jobs
language sql
security definer
set search_path = public
as $$
  update push_jobs j
     set state = 'sending', attempts = attempts + 1
   where j.id in (
     select id from push_jobs
      where state = 'pending' and run_at <= now()
      order by run_at
      limit p_limit
      for update skip locked
   )
  returning j.*;
$$;

-- Housekeeping (UU PDP): forget push details once they are no longer needed,
-- close stale orders and drop old queue rows.
create or replace function public.cleanup_expired()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update orders set status = 'cancelled'
   where status in ('preparing', 'ready') and expires_at < now();

  delete from tickets t using orders o
   where t.order_id = o.id
     and (o.expires_at < now() or o.closed_at < now() - interval '30 minutes');

  delete from push_jobs where created_at < now() - interval '2 days';
  delete from orders where expires_at < now() - interval '30 days';
  delete from rate_limits where window_start < now() - interval '1 day';
end;
$$;

-- --------------------------------------------------------------------- RLS
alter table public.tenants        enable row level security;
alter table public.tenant_members enable row level security;
alter table public.orders         enable row level security;
alter table public.tickets        enable row level security;
alter table public.push_jobs      enable row level security;
alter table public.rate_limits    enable row level security;

create policy "members read their tenant" on public.tenants
  for select to authenticated using (is_member(id));

create policy "members read their memberships" on public.tenant_members
  for select to authenticated using (user_id = auth.uid());

create policy "members read orders" on public.orders
  for select to authenticated using (is_member(tenant_id));
create policy "members add orders" on public.orders
  for insert to authenticated with check (is_member(tenant_id) and created_by = 'staff');
create policy "members update orders" on public.orders
  for update to authenticated using (is_member(tenant_id)) with check (is_member(tenant_id));

-- Staff may see how many customers will get a push for each order, but never
-- the push keys. Tickets have no staff policy; this view (owner rights,
-- filtered by membership) exposes only counts.
create view public.order_reach as
  select o.id as order_id,
         count(t.id) filter (where t.push_endpoint is not null)::int as push_count,
         count(t.id)::int as ticket_count
    from public.orders o
    left join public.tickets t on t.order_id = o.id
   where public.is_member(o.tenant_id)
   group by o.id;

revoke all on public.tickets from anon, authenticated;
revoke all on public.order_reach from anon;
grant select on public.order_reach to authenticated;

-- Customers have no direct database access.
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, authenticated, public;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.send_reminder(uuid) to authenticated;
grant execute on function public.rotate_poster_code(uuid) to authenticated;
revoke all on public.push_jobs, public.rate_limits from authenticated;
-- Only these order columns can be changed by staff.
revoke update on public.orders from authenticated;
grant update (status) on public.orders to authenticated;

-- Live board for staff.
alter publication supabase_realtime add table public.orders;
