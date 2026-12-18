/**
 * Avisos neste aparelho (navegador): instalação, permissão e inscrição Web Push.
 *
 * No iPhone, o Safari só entrega avisos para o site INSTALADO na Tela de Início (iOS 16.4+);
 * o pedido de permissão precisa vir de um toque do usuário. A inscrição (endereço de entrega
 * + chaves públicas do aparelho) é guardada em public.push_subscriptions com o RLS do dono.
 */
import type { LifeosClient } from '@/services/supabase/client';
import { mustSucceed } from '@/services/supabase/result';
import { b64urlDecode, b64urlEncode } from './webpush';

export type PushAvailability =
  /** Pode ativar (ou já está ativo). */
  | 'ready'
  /** iPhone/iPad no navegador: precisa instalar na Tela de Início primeiro. */
  | 'ios-install'
  /** Navegador sem suporte a avisos. */
  | 'unsupported'
  /** O servidor ainda não tem a chave VAPID configurada (VITE_VAPID_PUBLIC_KEY). */
  | 'not-configured';

export function vapidPublicKey(): string | null {
  const key = import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim();
  return key && /^[A-Za-z0-9_-]{80,100}$/.test(key) ? key : null;
}

export function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

/** Aberto pelo ícone da Tela de Início (app instalado), e não numa aba do navegador. */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches)
  );
}

export function pushAvailability(): PushAvailability {
  const hasApis =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;
  if (isIos() && !isStandalone()) return 'ios-install';
  if (!hasApis || !window.isSecureContext) return 'unsupported';
  if (!vapidPublicKey()) return 'not-configured';
  return 'ready';
}

export function permissionState(): NotificationPermission | 'unsupported' {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

/** Registra o service worker (só no build de produção; em desenvolvimento não há avisos). */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const base = import.meta.env.BASE_URL;
  void navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => {
    // Sem service worker o app funciona normalmente, só não recebe avisos.
  });
}

async function readyRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
  if (!existing) return null;
  return navigator.serviceWorker.ready;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await readyRegistration();
  return registration ? registration.pushManager.getSubscription() : null;
}

function keysOf(subscription: PushSubscription) {
  const p256dh = subscription.getKey('p256dh');
  const auth = subscription.getKey('auth');
  if (!p256dh || !auth) throw new Error('O aparelho não informou as chaves dos avisos.');
  return { p256dh: b64urlEncode(new Uint8Array(p256dh)), auth: b64urlEncode(new Uint8Array(auth)) };
}

/** Guarda (ou renova) a inscrição deste aparelho na conta. */
export async function saveSubscription(
  client: LifeosClient,
  subscription: PushSubscription,
): Promise<void> {
  const { p256dh, auth } = keysOf(subscription);
  await mustSucceed(
    client.from('push_subscriptions').upsert(
      {
        endpoint: subscription.endpoint,
        p256dh,
        auth,
        user_agent: navigator.userAgent.slice(0, 300),
      },
      { onConflict: 'user_id,endpoint' },
    ),
  );
}

export class PermissionDeniedError extends Error {
  constructor() {
    super('Permissão para avisos negada neste aparelho.');
  }
}

/**
 * Ativa os avisos neste aparelho. Precisa ser chamada a partir de um toque (exigência do iOS
 * para o pedido de permissão).
 */
export async function enablePush(client: LifeosClient): Promise<void> {
  const key = vapidPublicKey();
  if (!key) throw new Error('O envio de avisos ainda não foi configurado.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new PermissionDeniedError();
  const base = import.meta.env.BASE_URL;
  const registration =
    (await navigator.serviceWorker.getRegistration(base)) ??
    (await navigator.serviceWorker.register(`${base}sw.js`, { scope: base }));
  await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: b64urlDecode(key),
    }));
  await saveSubscription(client, subscription);
}

/** Desativa neste aparelho: apaga a inscrição da conta e cancela no navegador. */
export async function disablePush(client: LifeosClient): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await mustSucceed(
    client.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint),
  );
  await subscription.unsubscribe();
}

/** Ao abrir o app já autorizado: renova a inscrição (o endereço pode mudar com o tempo). */
export async function syncSubscription(client: LifeosClient): Promise<boolean> {
  if (permissionState() !== 'granted' || !vapidPublicKey()) return false;
  const subscription = await currentSubscription();
  if (!subscription) return false;
  await saveSubscription(client, subscription);
  return true;
}

/** Número no ícone do app (quando o sistema permite). */
export function setAppBadge(count: number): void {
  if (!('setAppBadge' in navigator) || !('clearAppBadge' in navigator)) return;
  const done = (p: Promise<void>) => {
    p.catch(() => undefined);
  };
  done(count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge());
}
