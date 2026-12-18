// GERADO por scripts/sync-notify-shared.mjs a partir de src/modules/notifications/push/webpush.ts — não edite aqui.
// deno-lint-ignore-file
/**
 * Web Push sem dependências (apenas WebCrypto, presente no Deno, no Node 22 e nos
 * navegadores). Implementa:
 *  - RFC 8291 (Message Encryption for Web Push), com a codificação aes128gcm (RFC 8188);
 *  - RFC 8292 (VAPID): o servidor se identifica com um JWT ES256 assinado pela chave
 *    privada VAPID, que fica só nos segredos da função (nunca no navegador).
 *
 * Usado pela função de envio (supabase/functions/notify). É copiado para
 * supabase/functions/_shared pelo script `npm run notify:sync`.
 */

export interface PushTarget {
  endpoint: string;
  /** Chave pública do aparelho (P-256, 65 bytes, base64url). */
  p256dh: string;
  /** Segredo de autenticação do aparelho (16 bytes, base64url). */
  auth: string;
}

export interface VapidKeys {
  /** Chave pública (P-256, 65 bytes, base64url) — a mesma usada no navegador. */
  publicKey: string;
  /** Chave privada (32 bytes, base64url). */
  privateKey: string;
  /** Contato do responsável: "mailto:voce@exemplo.com" ou uma URL https. */
  subject: string;
}

type Bytes = Uint8Array<ArrayBuffer>;

const encoder = new TextEncoder();

export function utf8(text: string): Bytes {
  return new Uint8Array(encoder.encode(text));
}

export function concat(...parts: readonly ArrayLike<number>[]): Bytes {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export function b64urlEncode(bytes: ArrayLike<number>): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i] ?? 0);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecode(text: string): Bytes {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function hmac(key: Bytes, data: Bytes): Promise<Bytes> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

/** Importa uma chave privada P-256 a partir de d (32 bytes) + a pública (65 bytes). */
export async function importP256Private(
  privateKey: string,
  publicKey: string,
  algorithm: 'ECDH' | 'ECDSA',
): Promise<CryptoKey> {
  const pub = b64urlDecode(publicKey);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('Chave pública P-256 inválida');
  const jwk: JsonWebKey = {
    kty: 'EC',
    crv: 'P-256',
    d: privateKey,
    x: b64urlEncode(pub.slice(1, 33)),
    y: b64urlEncode(pub.slice(33, 65)),
    ext: true,
  };
  return crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: algorithm, namedCurve: 'P-256' },
    false,
    algorithm === 'ECDH' ? ['deriveBits'] : ['sign'],
  );
}

export interface EncryptOptions {
  /** Só para testes (vetores da RFC): sal e par de chaves do servidor fixos. */
  salt?: Bytes;
  serverKeys?: { privateKey: CryptoKey; publicKey: Bytes };
  /** Tamanho do registro (padrão 4096). */
  recordSize?: number;
}

/** Cifra o conteúdo para um aparelho (RFC 8291, aes128gcm, registro único). */
export async function encryptPayload(
  payload: Bytes,
  target: Pick<PushTarget, 'p256dh' | 'auth'>,
  options: EncryptOptions = {},
): Promise<Bytes> {
  const uaPublic = b64urlDecode(target.p256dh);
  const authSecret = b64urlDecode(target.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error('Chave do aparelho inválida');
  if (authSecret.length < 16) throw new Error('Segredo do aparelho inválido');

  let serverPrivate: CryptoKey;
  let asPublic: Bytes;
  if (options.serverKeys) {
    serverPrivate = options.serverKeys.privateKey;
    asPublic = options.serverKeys.publicKey;
  } else {
    const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
      'deriveBits',
    ]);
    serverPrivate = pair.privateKey;
    asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  }

  const uaKey = await crypto.subtle.importKey(
    'raw',
    uaPublic,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, serverPrivate, 256),
  );

  // IKM = HKDF(auth_secret, ecdh_secret, "WebPush: info" || 0x00 || ua_public || as_public, 32)
  const prkKey = await hmac(authSecret, shared);
  const keyInfo = concat(utf8('WebPush: info'), [0], uaPublic, asPublic);
  const ikm = await hmac(prkKey, concat(keyInfo, [1]));

  const salt = options.salt ?? new Uint8Array(crypto.getRandomValues(new Uint8Array(16)));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(utf8('Content-Encoding: aes128gcm'), [0, 1]))).slice(0, 16);
  const nonce = (await hmac(prk, concat(utf8('Content-Encoding: nonce'), [0, 1]))).slice(0, 12);

  const recordSize = options.recordSize ?? 4096;
  const plaintext = concat(payload, [2]); // delimitador do último registro, sem preenchimento
  if (plaintext.length + 16 > recordSize) throw new Error('Conteúdo grande demais para um aviso');
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, aesKey, plaintext),
  );

  const rs = [
    (recordSize >>> 24) & 0xff,
    (recordSize >>> 16) & 0xff,
    (recordSize >>> 8) & 0xff,
    recordSize & 0xff,
  ];
  return concat(salt, rs, [asPublic.length], asPublic, ciphertext);
}

/** Cabeçalho Authorization (VAPID, RFC 8292) para o serviço de push do aparelho. */
export async function vapidAuthorization(
  endpoint: string,
  vapid: VapidKeys,
  nowSeconds: number,
): Promise<string> {
  const header = b64urlEncode(utf8(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64urlEncode(
    utf8(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: nowSeconds + 12 * 3600,
        sub: vapid.subject,
      }),
    ),
  );
  const key = await importP256Private(vapid.privateKey, vapid.publicKey, 'ECDSA');
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8(`${header}.${claims}`)),
  );
  return `vapid t=${header}.${claims}.${b64urlEncode(signature)}, k=${vapid.publicKey}`;
}

export interface SendOptions {
  /** Segundos que o serviço guarda o aviso se o aparelho estiver desligado. */
  ttl?: number;
  urgency?: 'very-low' | 'low' | 'normal' | 'high';
  fetchImpl?: typeof fetch;
  nowSeconds?: number;
}

export interface SendResult {
  status: number;
  /** O aparelho cancelou a inscrição (404/410): apagar do banco. */
  gone: boolean;
  ok: boolean;
}

export async function sendWebPush(
  target: PushTarget,
  payload: string,
  vapid: VapidKeys,
  options: SendOptions = {},
): Promise<SendResult> {
  const body = await encryptPayload(utf8(payload), target);
  const authorization = await vapidAuthorization(
    target.endpoint,
    vapid,
    options.nowSeconds ?? Math.floor(Date.now() / 1000),
  );
  const response = await (options.fetchImpl ?? fetch)(target.endpoint, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(options.ttl ?? 6 * 3600),
      Urgency: options.urgency ?? 'normal',
    },
    body,
  });
  return {
    status: response.status,
    gone: response.status === 404 || response.status === 410,
    ok: response.status >= 200 && response.status < 300,
  };
}
