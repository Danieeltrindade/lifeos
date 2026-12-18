-- =============================================================================
-- Agenda a função de avisos (notify) para rodar a cada 5 minutos.
--
-- Rode UMA vez no SQL Editor do Supabase, DEPOIS de:
--   1. aplicar a migration 20261218120000_notifications.sql (npm run db:push);
--   2. publicar a função (npm run functions:deploy) e definir os segredos
--      (VAPID_* e NOTIFY_CRON_SECRET) — docs/notifications.md;
--   3. ligar as extensões pg_cron e pg_net (Database › Extensions).
--
-- Troque os dois valores entre < > antes de rodar. Eles ficam guardados no Vault do
-- Supabase (cifrados), não neste arquivo. NÃO salve este arquivo com os valores reais.
-- Não apaga nem altera dados: só cria dois segredos no Vault e um agendamento.
-- =============================================================================

select vault.create_secret('<URL DO PROJETO, ex.: https://abcdefgh.supabase.co>', 'lifeos_project_url');
select vault.create_secret('<O MESMO NOTIFY_CRON_SECRET definido na função>', 'lifeos_notify_cron_secret');

select cron.schedule(
  'lifeos-notify',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'lifeos_project_url')
           || '/functions/v1/notify',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'lifeos_notify_cron_secret')
    ),
    body := '{"action":"run"}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- Conferir:   select * from cron.job where jobname = 'lifeos-notify';
-- Execuções:  select * from cron.job_run_details order by start_time desc limit 10;
-- Respostas:  select status_code, content from net._http_response order by created desc limit 5;
-- Pausar:     select cron.unschedule('lifeos-notify');
