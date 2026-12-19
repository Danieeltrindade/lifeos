/**
 * Lógica da função de envio dos avisos (separada de index.ts para ser testada com um
 * `fetch` falso: notify.test.ts).
 *
 * Dois usos:
 *  1. Agendada (pg_cron, a cada 5 min) com o cabeçalho `x-cron-secret`: para cada usuário com
 *     aparelho inscrito ou preferências salvas, lê o snapshot (com o RLS do usuário), decide
 *     os avisos com o MESMO motor testado no app (src/modules/notifications/engine), grava na
 *     central de avisos e entrega por Web Push.
 *  2. Chamada pelo app com o token do usuário, body {"action":"test"}: envia o aviso de teste
 *     para os aparelhos dessa conta.
 */
import {
  buildTestNotification,
  planNotifications,
  type PlannedNotification,
} from '../_shared/lifeos/modules/notifications/engine/engine.ts';
import type { Snapshot } from '../_shared/lifeos/modules/notifications/engine/snapshot.ts';
import {
  sendWebPush,
  type VapidKeys,
} from '../_shared/lifeos/modules/notifications/push/webpush.ts';

export interface NotifyConfig {
  supabaseUrl: string;
  /** Chave de serviço: a JWT antiga (service_role) ou a nova sb_secret_…. */
  serviceKey: string;
  cronSecret: string;
  vapid: VapidKeys;
  fetchImpl?: typeof fetch;
  /** Relógio (testes). */
  now?: () => Date;
}

const RETENTION_DAYS = 30;
const URGENT = new Set(['event_soon', 'study_block', 'focus_done', 'reminder', 'test']);

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

/** Comparação em tempo constante (o segredo do agendamento). */
export function safeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

interface Subscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  failure_count: number;
  updated_at: string;
}

interface NotificationRow {
  id: string;
  kind: string;
  area: string;
  title: string;
  body: string;
  url: string;
  dedupe_key: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createHandler(config: NotifyConfig): (req: Request) => Promise<Response> {
  const base = config.supabaseUrl.replace(/\/$/, '');
  const doFetch = config.fetchImpl ?? fetch;
  const clock = config.now ?? (() => new Date());
  const vapidReady = Boolean(
    config.vapid.publicKey && config.vapid.privateKey && config.vapid.subject,
  );

  function serviceHeaders(extra: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = {
      apikey: config.serviceKey,
      'Content-Type': 'application/json',
      ...extra,
    };
    if (config.serviceKey.startsWith('eyJ')) headers.Authorization = `Bearer ${config.serviceKey}`;
    return headers;
  }

  async function rest<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await doFetch(`${base}/rest/v1/${path}`, {
      ...init,
      headers: serviceHeaders((init.headers as Record<string, string> | undefined) ?? {}),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      throw new Error(`API ${String(response.status)} em ${path.split('?')[0] ?? path}: ${detail}`);
    }
    const text = await response.text();
    return (text ? JSON.parse(text) : null) as T;
  }

  /**
   * Aparelhos da conta. Se o mesmo aparelho foi inscrito depois por OUTRA conta (troca de
   * usuário no mesmo celular), ele passa a ser só da conta mais recente.
   */
  async function subscriptionsOf(userId: string): Promise<Subscription[]> {
    const own = await rest<Subscription[]>(
      `push_subscriptions?user_id=eq.${userId}&select=id,endpoint,p256dh,auth,failure_count,updated_at`,
    );
    if (own.length === 0) return own;
    const list = own.map((s) => encodeURIComponent(`"${s.endpoint.replace(/"/g, '')}"`)).join(',');
    const shared = await rest<{ user_id: string; endpoint: string; updated_at: string }[]>(
      `push_subscriptions?endpoint=in.(${list})&user_id=neq.${userId}&select=user_id,endpoint,updated_at`,
    );
    return own.filter(
      (s) => !shared.some((o) => o.endpoint === s.endpoint && o.updated_at > s.updated_at),
    );
  }

  async function unreadCount(userId: string): Promise<number> {
    const response = await doFetch(
      `${base}/rest/v1/notifications?user_id=eq.${userId}&read_at=is.null&select=id`,
      { method: 'HEAD', headers: serviceHeaders({ Prefer: 'count=exact' }) },
    );
    const range = response.headers.get('content-range') ?? '';
    return Number(range.split('/')[1] ?? 0) || 0;
  }

  /** Grava na central; devolve só os NOVOS (repetidos são ignorados pelo banco). */
  function insertNotifications(
    userId: string,
    planned: PlannedNotification[],
  ): Promise<NotificationRow[]> {
    if (planned.length === 0) return Promise.resolve([]);
    return rest<NotificationRow[]>(
      'notifications?on_conflict=user_id,dedupe_key&select=id,kind,area,title,body,url,dedupe_key',
      {
        method: 'POST',
        headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
        body: JSON.stringify(
          planned.map((n) => ({
            user_id: userId,
            kind: n.kind,
            area: n.area,
            title: n.title,
            body: n.body,
            url: n.url,
            dedupe_key: n.dedupeKey,
          })),
        ),
      },
    );
  }

  /** Entrega os avisos em todos os aparelhos da conta. */
  async function deliver(
    userId: string,
    rows: NotificationRow[],
  ): Promise<{ pushed: number; devices: number }> {
    const subs = await subscriptionsOf(userId);
    if (rows.length === 0 || subs.length === 0 || !vapidReady) {
      return { pushed: 0, devices: subs.length };
    }
    const badge = await unreadCount(userId);
    const delivered = new Set<string>();
    const now = clock().toISOString();
    for (const sub of subs) {
      let ok = 0;
      let failed = false;
      let gone = false;
      for (const row of rows) {
        const payload = JSON.stringify({
          id: row.id,
          kind: row.kind,
          area: row.area,
          title: row.title,
          body: row.body,
          url: row.url,
          tag: row.dedupe_key,
          badge,
        });
        try {
          const result = await sendWebPush(sub, payload, config.vapid, {
            urgency: URGENT.has(row.kind) ? 'high' : 'normal',
            ttl: row.kind === 'event_soon' || row.kind === 'study_block' ? 30 * 60 : 6 * 3600,
            fetchImpl: doFetch,
            nowSeconds: Math.floor(clock().getTime() / 1000),
          });
          if (result.gone) {
            gone = true;
            break;
          }
          if (result.ok) {
            ok += 1;
            delivered.add(row.id);
          } else {
            failed = true;
            console.warn(`Push recusado (${String(result.status)}) para o aparelho ${sub.id}`);
          }
        } catch (error) {
          failed = true;
          console.warn(`Falha ao enviar para o aparelho ${sub.id}:`, message(error));
        }
      }
      if (gone) {
        // O aparelho cancelou a inscrição: não adianta tentar de novo.
        await rest(`push_subscriptions?id=eq.${sub.id}`, { method: 'DELETE' });
      } else if (ok > 0 || failed) {
        await rest(`push_subscriptions?id=eq.${sub.id}`, {
          method: 'PATCH',
          body: JSON.stringify(
            ok > 0
              ? { last_success_at: now, failure_count: 0 }
              : { failure_count: sub.failure_count + 1 },
          ),
        }).catch(() => undefined);
      }
    }
    if (delivered.size > 0) {
      await rest(`notifications?id=in.(${[...delivered].join(',')})`, {
        method: 'PATCH',
        body: JSON.stringify({ pushed_at: now }),
      });
    }
    return { pushed: delivered.size, devices: subs.length };
  }

  async function runForUser(userId: string, now: Date) {
    const snap = await rest<Snapshot | null>('rpc/notification_snapshot', {
      method: 'POST',
      body: JSON.stringify({ p_user: userId, p_now: now.toISOString() }),
    });
    if (!snap) return { planned: 0, created: 0, pushed: 0 };
    const planned = planNotifications(snap);
    const created = await insertNotifications(userId, planned);
    // Lembretes: marcados como enviados mesmo se o aviso já existia.
    const reminderIds = planned
      .filter((n) => n.kind === 'reminder')
      .map((n) => n.dedupeKey.replace(/^reminder:/, ''))
      .filter((id) => UUID.test(id));
    if (reminderIds.length > 0) {
      await rest(`reminders?id=in.(${reminderIds.join(',')})`, {
        method: 'PATCH',
        body: JSON.stringify({ sent_at: now.toISOString() }),
      });
    }
    const { pushed } = await deliver(userId, created);
    return { planned: planned.length, created: created.length, pushed };
  }

  async function runAll() {
    const now = clock();
    const [subs, prefs] = await Promise.all([
      rest<{ user_id: string }[]>('push_subscriptions?select=user_id'),
      rest<{ user_id: string }[]>('notification_preferences?select=user_id'),
    ]);
    const users = [...new Set([...subs, ...prefs].map((r) => r.user_id))].filter((id) =>
      UUID.test(id),
    );
    const totals = { users: users.length, planned: 0, created: 0, pushed: 0, errors: 0 };
    for (const userId of users) {
      try {
        const r = await runForUser(userId, now);
        totals.planned += r.planned;
        totals.created += r.created;
        totals.pushed += r.pushed;
      } catch (error) {
        totals.errors += 1;
        console.error(`Avisos do usuário ${userId}:`, message(error));
      }
    }
    const cutoff = new Date(now.getTime() - RETENTION_DAYS * 86_400_000).toISOString();
    await rest(`notifications?created_at=lt.${cutoff}`, { method: 'DELETE' }).catch(
      (error: unknown) => {
        console.warn('Limpeza da central de avisos:', message(error));
      },
    );
    return totals;
  }

  /** Dono do token enviado pelo app (null se inválido). */
  async function userFromToken(authorization: string | null): Promise<string | null> {
    const token = authorization?.replace(/^Bearer\s+/i, '') ?? '';
    if (!token) return null;
    const response = await doFetch(`${base}/auth/v1/user`, {
      headers: { apikey: config.serviceKey, Authorization: `Bearer ${token}` },
    });
    if (!response.ok) return null;
    const user = (await response.json()) as { id?: unknown };
    return typeof user.id === 'string' && UUID.test(user.id) ? user.id : null;
  }

  async function sendTest(userId: string) {
    const created = await insertNotifications(userId, [buildTestNotification(clock())]);
    return deliver(userId, created);
  }

  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    if (req.method !== 'POST') return json(405, { error: 'Use POST.' });
    if (!base || !config.serviceKey) {
      return json(500, { error: 'Função sem configuração do Supabase.' });
    }

    let body: { action?: unknown } = {};
    try {
      body = (await req.json()) as { action?: unknown };
    } catch {
      body = {};
    }

    try {
      if (body.action === 'test') {
        const userId = await userFromToken(req.headers.get('authorization'));
        if (!userId) return json(401, { error: 'Entre na sua conta para testar os avisos.' });
        if (!vapidReady) {
          return json(503, { error: 'O envio de avisos ainda não foi configurado no servidor.' });
        }
        const result = await sendTest(userId);
        if (result.devices === 0) {
          return json(409, { error: 'Nenhum aparelho inscrito nesta conta.', ...result });
        }
        return json(200, result);
      }

      if (!safeEqual(req.headers.get('x-cron-secret') ?? '', config.cronSecret)) {
        return json(401, { error: 'Não autorizado.' });
      }
      return json(200, await runAll());
    } catch (error) {
      console.error('notify:', message(error));
      return json(500, { error: 'Falha ao processar os avisos.' });
    }
  };
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
