-- Run ONCE in the Supabase project (scripts/apply-sql.mjs or the SQL editor), after deploying the
-- "tick" function. Replace the two placeholders first; they are stored encrypted in Vault.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('https://PROJECT_REF.supabase.co', 'leki_project_url');
select vault.create_secret('TICK_SECRET_VALUE', 'leki_tick_secret');

select cron.schedule('leki-tick', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'leki_project_url') || '/functions/v1/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-tick-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'leki_tick_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
$$);
