-- Ejecutar tras desplegar las Edge Functions.
-- Requiere pg_cron y pg_net habilitados en Supabase.
-- Sustituye <PROJECT_REF> por el ref del proyecto si no ejecutas desde el SQL editor del proyecto.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.schedule(
  'send-weekly-summary',
  '0 10 * * 0',
  $$
  SELECT net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/send-weekly-summary',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer <SUPABASE_ANON_OR_SERVICE_KEY>"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);

SELECT cron.schedule(
  'send-monthly-summary',
  '0 9 1 * *',
  $$
  SELECT net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/send-monthly-summary',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer <SUPABASE_ANON_OR_SERVICE_KEY>"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
