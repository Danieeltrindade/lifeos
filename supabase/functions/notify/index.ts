/**
 * Função de envio dos avisos do LifeOS (Supabase Edge Function, Deno). A lógica fica em
 * handler.ts; aqui só a leitura dos segredos.
 *
 * Segredos (npx supabase@2 secrets set …): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY,
 * VAPID_SUBJECT e NOTIFY_CRON_SECRET. SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem
 * em toda função do Supabase. Passo a passo: docs/notifications.md.
 */
import { createHandler } from './handler.ts';

Deno.serve(
  createHandler({
    supabaseUrl: Deno.env.get('SUPABASE_URL') ?? '',
    serviceKey:
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('LIFEOS_SERVICE_KEY') ?? '',
    cronSecret: Deno.env.get('NOTIFY_CRON_SECRET') ?? '',
    vapid: {
      publicKey: Deno.env.get('VAPID_PUBLIC_KEY') ?? '',
      privateKey: Deno.env.get('VAPID_PRIVATE_KEY') ?? '',
      subject: Deno.env.get('VAPID_SUBJECT') ?? '',
    },
  }),
);
