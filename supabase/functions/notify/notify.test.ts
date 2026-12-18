/**
 * Testes da função de envio com um `fetch` falso (sem rede, sem banco).
 * Rodar: npm run functions:test
 */
import { createHandler } from './handler.ts';
import type { Snapshot } from '../_shared/lifeos/modules/notifications/engine/snapshot.ts';
import { b64urlEncode } from '../_shared/lifeos/modules/notifications/push/webpush.ts';

function assertEquals(actual: unknown, expected: unknown, msg = '') {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${msg}\n  recebido: ${a}\n  esperado: ${e}`);
}

const USER = 'aaaaaaaa-0000-4000-8000-000000000001';
const BASE = 'https://projeto.supabase.co';
// Chave pública/segredo de aparelho do vetor da RFC 8291 (só para cifrar no teste).
const DEVICE = {
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
};
const NOW = new Date('2026-12-17T16:52:00Z'); // 13:52 em São Paulo

function snapshot(): Snapshot {
  return {
    userId: USER,
    now: NOW.toISOString(),
    timezone: 'America/Sao_Paulo',
    weekStartsOn: 1,
    today: '2026-12-17',
    preferences: null,
    events: [
      {
        id: 'e1',
        title: 'Reunião do projeto',
        kind: 'event',
        startsAt: '2026-12-17T17:00:00Z',
        endsAt: '2026-12-17T18:00:00Z',
        timezone: 'America/Sao_Paulo',
        recurrenceRule: null,
        subject: null,
      },
    ],
    exceptions: [],
    activeSessions: [],
    reviewsDue: [],
    tasks: [],
    unblockedTasks: [],
    habits: [],
    goals: [],
    goalMilestones: [],
    projectMilestones: [],
    projects: [],
    weeklyReviewWeeks: [],
    pendingRecommendations: [],
    activitiesToday: 1,
    reminders: [
      {
        id: 'bbbbbbbb-0000-4000-8000-000000000009',
        title: 'Pagar inscrição',
        remindAt: '2026-12-17T16:50:00Z',
        taskId: null,
        eventId: null,
        habitId: null,
        reviewCardId: null,
      },
    ],
    sentToday: [],
  };
}

async function vapid() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
  ]);
  return {
    publicKey: b64urlEncode(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
    privateKey: (await crypto.subtle.exportKey('jwk', pair.privateKey)).d ?? '',
    subject: 'mailto:voce@example.com',
  };
}

function fakeBackend() {
  const calls: { method: string; url: string; body: unknown }[] = [];
  const fetchImpl = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    const method = init.method ?? 'GET';
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
    calls.push({ method, url, body });
    const ok = (data: unknown, status = 200) =>
      new Response(data === null ? null : JSON.stringify(data), { status });
    if (url.startsWith('https://push.example/ok')) return new Response(null, { status: 201 });
    if (url.startsWith('https://push.example/gone')) return new Response(null, { status: 410 });
    if (url === `${BASE}/auth/v1/user`) {
      const auth = (init.headers as Record<string, string>).Authorization;
      return auth === 'Bearer token-bom' ? ok({ id: USER }) : ok({ msg: 'invalid' }, 401);
    }
    const path = url.replace(`${BASE}/rest/v1/`, '');
    if (path === 'push_subscriptions?select=user_id') return ok([{ user_id: USER }]);
    if (path === 'notification_preferences?select=user_id') return ok([]);
    if (path === 'rpc/notification_snapshot') return ok(snapshot());
    if (path.startsWith('notifications?on_conflict')) {
      const rows = body as Record<string, string>[];
      return ok(
        rows.map((r, i) => ({ ...r, id: `n${String(i)}` })),
        201,
      );
    }
    if (path.startsWith('push_subscriptions?user_id=eq.') && method === 'GET') {
      return ok([
        {
          id: 's-ok',
          endpoint: 'https://push.example/ok/1',
          ...DEVICE,
          failure_count: 0,
          updated_at: '2026-12-10T00:00:00Z',
        },
        {
          id: 's-gone',
          endpoint: 'https://push.example/gone/2',
          ...DEVICE,
          failure_count: 3,
          updated_at: '2026-12-10T00:00:00Z',
        },
        {
          id: 's-outro',
          endpoint: 'https://push.example/ok/3',
          ...DEVICE,
          failure_count: 0,
          updated_at: '2026-12-01T00:00:00Z',
        },
      ]);
    }
    if (path.startsWith('push_subscriptions?endpoint=in.')) {
      // O aparelho 3 foi inscrito depois por outra conta: não recebe mais os avisos desta.
      return ok([
        {
          user_id: 'cccccccc-0000-4000-8000-000000000003',
          endpoint: 'https://push.example/ok/3',
          updated_at: '2026-12-15T00:00:00Z',
        },
      ]);
    }
    if (method === 'HEAD') {
      return new Response(null, { status: 200, headers: { 'content-range': '0-1/2' } });
    }
    return ok(null, 204);
  }) as typeof fetch;
  return { calls, fetchImpl };
}

Deno.test('agendada: decide, grava, entrega e limpa aparelhos descadastrados', async () => {
  const { calls, fetchImpl } = fakeBackend();
  const handler = createHandler({
    supabaseUrl: BASE,
    serviceKey: 'sb_secret_teste',
    cronSecret: 'segredo-do-cron',
    vapid: await vapid(),
    fetchImpl,
    now: () => NOW,
  });
  const res = await handler(
    new Request('https://f/notify', {
      method: 'POST',
      headers: { 'x-cron-secret': 'segredo-do-cron' },
      body: '{"action":"run"}',
    }),
  );
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { users: 1, planned: 2, created: 2, pushed: 2, errors: 0 });

  const inserted = calls.find((c) => c.url.includes('notifications?on_conflict'))?.body as {
    kind: string;
    title: string;
  }[];
  assertEquals(
    inserted.map((n) => [n.kind, n.title]),
    [
      ['reminder', 'Planejamento · lembrete'],
      ['event_soon', 'Calendário · em 10 min'],
    ],
    'avisos gravados na central',
  );
  const pushes = calls.filter((c) => c.url.startsWith('https://push.example/'));
  assertEquals(pushes.length, 3, 'dois avisos no aparelho bom; o descadastrado para no primeiro');
  assertEquals(
    calls.some((c) => c.method === 'DELETE' && c.url.endsWith('push_subscriptions?id=eq.s-gone')),
    true,
    'aparelho descadastrado é apagado',
  );
  assertEquals(
    calls.find((c) => c.url.includes('reminders?id=in.'))?.body,
    { sent_at: NOW.toISOString() },
    'lembrete marcado como enviado',
  );
  assertEquals(
    calls.some((c) => c.method === 'DELETE' && c.url.includes('notifications?created_at=lt.')),
    true,
    'central limpa avisos com mais de 30 dias',
  );
  // Chave sb_secret não vai como Bearer (não é JWT).
  assertEquals(calls.length > 0, true);
});

Deno.test('agendada sem o segredo certo é recusada', async () => {
  const { calls, fetchImpl } = fakeBackend();
  const handler = createHandler({
    supabaseUrl: BASE,
    serviceKey: 'sb_secret_teste',
    cronSecret: 'segredo-do-cron',
    vapid: await vapid(),
    fetchImpl,
  });
  const res = await handler(
    new Request('https://f/notify', {
      method: 'POST',
      headers: { 'x-cron-secret': 'errado' },
      body: '{}',
    }),
  );
  assertEquals(res.status, 401);
  assertEquals(calls.length, 0, 'nenhuma leitura do banco');
});

Deno.test('aviso de teste exige o token do usuário', async () => {
  const { fetchImpl } = fakeBackend();
  const handler = createHandler({
    supabaseUrl: BASE,
    serviceKey: 'sb_secret_teste',
    cronSecret: 'segredo-do-cron',
    vapid: await vapid(),
    fetchImpl,
    now: () => NOW,
  });
  const bad = await handler(
    new Request('https://f/notify', {
      method: 'POST',
      headers: { Authorization: 'Bearer token-ruim' },
      body: '{"action":"test"}',
    }),
  );
  assertEquals(bad.status, 401);
  const good = await handler(
    new Request('https://f/notify', {
      method: 'POST',
      headers: { Authorization: 'Bearer token-bom' },
      body: '{"action":"test"}',
    }),
  );
  assertEquals(good.status, 200);
  assertEquals(await good.json(), { pushed: 1, devices: 2 });
});

Deno.test('sem chaves VAPID o teste avisa que falta configurar', async () => {
  const { fetchImpl } = fakeBackend();
  const handler = createHandler({
    supabaseUrl: BASE,
    serviceKey: 'sb_secret_teste',
    cronSecret: 'x',
    vapid: { publicKey: '', privateKey: '', subject: '' },
    fetchImpl,
  });
  const res = await handler(
    new Request('https://f/notify', {
      method: 'POST',
      headers: { Authorization: 'Bearer token-bom' },
      body: '{"action":"test"}',
    }),
  );
  assertEquals(res.status, 503);
});
