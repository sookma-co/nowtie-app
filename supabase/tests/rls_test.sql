-- Run after stub + migrations. Fails loudly (ON_ERROR_STOP) if a rule breaks.
\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-00000000000a','a@x'),('00000000-0000-0000-0000-00000000000b','b@x');
insert into tenants (id, slug, name) values
 ('10000000-0000-0000-0000-000000000001','kopi-senja','Kopi Senja'),
 ('10000000-0000-0000-0000-000000000002','mie-budi','Mie Budi');
insert into tenant_members values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','owner');
insert into tenant_members values ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000b','staff');
insert into orders (id, tenant_id, number) values
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','124'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','57');
insert into tickets (order_id, token_hash, push_endpoint) values ('20000000-0000-0000-0000-000000000001', repeat('a',64), 'https://push.example/1');

-- anon sees nothing and can do nothing
set role anon;
do $$ begin
  begin perform 1 from orders; raise exception 'anon read orders'; exception when insufficient_privilege then null; end;
  begin perform 1 from tickets; raise exception 'anon read tickets'; exception when insufficient_privilege then null; end;
  begin perform rate_limit_hit('x',1,1); raise exception 'anon ran rate_limit_hit'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- staff A sees only tenant 1
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ declare n int; begin
  select count(*) into n from orders; if n <> 1 then raise exception 'A sees % orders', n; end if;
  select count(*) into n from tenants; if n <> 1 then raise exception 'A sees % tenants', n; end if;
  select push_count into n from order_reach where order_id='20000000-0000-0000-0000-000000000001'; if n <> 1 then raise exception 'reach %', n; end if;
  select count(*) into n from order_reach; if n <> 1 then raise exception 'A sees % reach rows', n; end if;
  begin perform 1 from tickets; raise exception 'staff read tickets'; exception when insufficient_privilege then null; end;
  begin perform 1 from push_jobs; raise exception 'staff read jobs'; exception when insufficient_privilege then null; end;
  begin perform claim_push_jobs(1); raise exception 'staff claimed jobs'; exception when insufficient_privilege then null; end;
  begin perform cleanup_expired(); raise exception 'staff ran cleanup'; exception when insufficient_privilege then null; end;
  begin perform rate_limit_hit('x',1,1); raise exception 'staff ran rate limit'; exception when insufficient_privilege then null; end;
  update orders set status='ready' where id='20000000-0000-0000-0000-000000000002'; -- other tenant: no rows
  get diagnostics n = row_count; if n <> 0 then raise exception 'A updated other tenant'; end if;
  begin update orders set number='999' where id='20000000-0000-0000-0000-000000000001'; raise exception 'number changed'; exception when insufficient_privilege then null; end;
  begin insert into orders (tenant_id, number, created_by) values ('10000000-0000-0000-0000-000000000002','1','staff'); raise exception 'insert other tenant'; exception when insufficient_privilege then null; end;
  insert into orders (tenant_id, number, created_by) values ('10000000-0000-0000-0000-000000000001','125','staff');
  begin perform send_reminder('20000000-0000-0000-0000-000000000001'); raise exception 'reminder on non-ready'; exception when insufficient_privilege then null; end;
  update orders set status='ready' where id='20000000-0000-0000-0000-000000000001';
  perform send_reminder('20000000-0000-0000-0000-000000000001');
  begin perform send_reminder('20000000-0000-0000-0000-000000000002'); raise exception 'reminder other tenant'; exception when insufficient_privilege then null; end;
  perform rotate_poster_code('10000000-0000-0000-0000-000000000001');
  begin perform rotate_poster_code('10000000-0000-0000-0000-000000000002'); raise exception 'rotated other tenant'; exception when insufficient_privilege then null; end;
end $$;
reset role; reset request.jwt.claim.sub;
-- staff (non-owner) B cannot rotate their own poster
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  begin perform rotate_poster_code('10000000-0000-0000-0000-000000000002'); raise exception 'staff rotated'; exception when insufficient_privilege then null; end;
end $$;
reset role; reset request.jwt.claim.sub;

-- trigger queued a delayed ready push + reminder
do $$ declare n int; begin
  select count(*) into n from push_jobs where kind='ready' and state='pending' and run_at > now(); if n <> 1 then raise exception 'ready job %', n; end if;
  select count(*) into n from push_jobs where kind='reminder'; if n <> 1 then raise exception 'reminder job %', n; end if;
end $$;
-- undo cancels pending
update orders set status='preparing' where id='20000000-0000-0000-0000-000000000001';
do $$ declare n int; begin
  select count(*) into n from push_jobs where state='pending'; if n <> 0 then raise exception 'undo left % pending', n; end if;
end $$;
-- duplicate open number rejected
do $$ begin
  begin insert into orders (tenant_id, number) values ('10000000-0000-0000-0000-000000000001','124'); raise exception 'dup open number'; exception when unique_violation then null; end;
end $$;
-- rate limit
do $$ begin
  if not rate_limit_hit('k',2,60) then raise exception 'rl1'; end if;
  if not rate_limit_hit('k',2,60) then raise exception 'rl2'; end if;
  if rate_limit_hit('k',2,60) then raise exception 'rl3 should block'; end if;
end $$;
-- claim jobs
update push_jobs set state='pending', run_at=now() - interval '1 second';
do $$ declare n int; begin
  select count(*) into n from claim_push_jobs(10); if n <> 2 then raise exception 'claimed %', n; end if;
  select count(*) into n from claim_push_jobs(10); if n <> 0 then raise exception 'double claim %', n; end if;
end $$;
-- cleanup removes tickets of closed orders
update orders set status='picked_up' where id='20000000-0000-0000-0000-000000000001';
update orders set closed_at = now() - interval '1 hour' where id='20000000-0000-0000-0000-000000000001';
select cleanup_expired();
do $$ declare n int; begin
  select count(*) into n from tickets; if n <> 0 then raise exception 'tickets left %', n; end if;
end $$;
\echo ALL RLS TESTS PASSED
