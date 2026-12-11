-- Run ONCE in the Supabase SQL editor after the app is live.
-- Every minute: send any push that was not sent right away (safety net).
-- Every hour: delete expired order links and push data (UU PDP).
-- Replace the two values below first. The secret is stored in Supabase Vault, not in this file.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('https://nowtie.sookma.works', 'nowtie_app_url');
select vault.create_secret('<CRON_SECRET from Vercel>', 'nowtie_cron_secret');

create or replace function public.nowtie_call_jobs(p_cleanup boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'nowtie_app_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'nowtie_cron_secret');
begin
  perform net.http_post(
    url := v_url || '/api/jobs' || case when p_cleanup then '?cleanup=1' else '' end,
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret, 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$$;
revoke execute on function public.nowtie_call_jobs(boolean) from public, anon, authenticated;

select cron.schedule('nowtie-push', '* * * * *', $$ select public.nowtie_call_jobs(false) $$);
select cron.schedule('nowtie-cleanup', '7 * * * *', $$ select public.nowtie_call_jobs(true) $$);
