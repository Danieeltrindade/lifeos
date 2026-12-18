import { describe, expect, it, vi } from 'vitest';
import {
  b64urlDecode,
  b64urlEncode,
  concat,
  encryptPayload,
  importP256Private,
  sendWebPush,
  utf8,
  vapidAuthorization,
} from './webpush';

/** Vetor de teste da RFC 8291, seção 5. */
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  asPublic:
    'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  uaPublic:
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  authSecret: 'BTBZMqHH6r4Tts7J_aSIgg',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

async function hmac(key: Uint8Array<ArrayBuffer>, data: Uint8Array<ArrayBuffer>) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

/** Decifra como o aparelho faria (usado para conferir a cifragem). */
async function decrypt(
  body: Uint8Array<ArrayBuffer>,
  uaPrivate: string,
  uaPublic: string,
  auth: string,
) {
  const salt = body.slice(0, 16);
  const idlen = body[20] ?? 0;
  const asPublic = body.slice(21, 21 + idlen);
  const ciphertext = body.slice(21 + idlen);
  const ua = await importP256Private(uaPrivate, uaPublic, 'ECDH');
  const asKey = await crypto.subtle.importKey(
    'raw',
    asPublic,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, ua, 256),
  );
  const prkKey = await hmac(b64urlDecode(auth), shared);
  const ikm = await hmac(
    prkKey,
    concat(utf8('WebPush: info'), [0], b64urlDecode(uaPublic), asPublic, [1]),
  );
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(utf8('Content-Encoding: aes128gcm'), [0, 1]))).slice(0, 16);
  const nonce = (await hmac(prk, concat(utf8('Content-Encoding: nonce'), [0, 1]))).slice(0, 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, ciphertext),
  );
  expect(plain[plain.length - 1]).toBe(2);
  return new TextDecoder().decode(plain.slice(0, -1));
}

describe('Web Push (RFC 8291 / 8292)', () => {
  it('base64url ida e volta', () => {
    const bytes = new Uint8Array([0, 255, 62, 63, 1, 2, 3]);
    expect(b64urlDecode(b64urlEncode(bytes))).toEqual(bytes);
    expect(b64urlEncode(bytes)).not.toMatch(/[+/=]/);
  });

  it('reproduz o vetor de teste da RFC 8291', async () => {
    const serverPrivate = await importP256Private(RFC.asPrivate, RFC.asPublic, 'ECDH');
    const body = await encryptPayload(
      utf8(RFC.plaintext),
      { p256dh: RFC.uaPublic, auth: RFC.authSecret },
      {
        salt: b64urlDecode(RFC.salt),
        serverKeys: { privateKey: serverPrivate, publicKey: b64urlDecode(RFC.asPublic) },
      },
    );
    expect(b64urlEncode(body)).toBe(RFC.body);
  });

  it('o aparelho consegue decifrar um aviso com chaves novas', async () => {
    const body = await encryptPayload(utf8('{"title":"Calendário · em 10 min"}'), {
      p256dh: RFC.uaPublic,
      auth: RFC.authSecret,
    });
    expect(await decrypt(body, RFC.uaPrivate, RFC.uaPublic, RFC.authSecret)).toBe(
      '{"title":"Calendário · em 10 min"}',
    );
  });

  it('VAPID: JWT ES256 válido para a origem do serviço de push', async () => {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
      'verify',
    ]);
    const publicKey = b64urlEncode(
      new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)),
    );
    const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
    const header = await vapidAuthorization(
      'https://web.push.apple.com/QGuQyavXutnMH/abc',
      { publicKey, privateKey: jwk.d ?? '', subject: 'mailto:voce@example.com' },
      1_800_000_000,
    );
    const match = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header);
    expect(match).not.toBeNull();
    const [, h = '', c = '', s = '', k = ''] = match ?? [];
    expect(k).toBe(publicKey);
    expect(JSON.parse(new TextDecoder().decode(b64urlDecode(c)))).toEqual({
      aud: 'https://web.push.apple.com',
      exp: 1_800_000_000 + 12 * 3600,
      sub: 'mailto:voce@example.com',
    });
    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pair.publicKey,
      b64urlDecode(s),
      utf8(`${h}.${c}`),
    );
    expect(ok).toBe(true);
  });

  it('envia com os cabeçalhos certos e reconhece aparelho descadastrado', async () => {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
    ]);
    const publicKey = b64urlEncode(
      new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)),
    );
    const d = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d ?? '';
    const fetchImpl = vi.fn(() => Promise.resolve(new Response(null, { status: 410 })));
    const result = await sendWebPush(
      {
        endpoint: 'https://fcm.googleapis.com/fcm/send/x',
        p256dh: RFC.uaPublic,
        auth: RFC.authSecret,
      },
      '{}',
      { publicKey, privateKey: d, subject: 'mailto:voce@example.com' },
      { fetchImpl: fetchImpl as unknown as typeof fetch, urgency: 'high', ttl: 600 },
    );
    expect(result).toEqual({ status: 410, gone: true, ok: false });
    const [, init] = (fetchImpl.mock.calls[0] ?? []) as unknown as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers['Content-Encoding']).toBe('aes128gcm');
    expect(headers.TTL).toBe('600');
    expect(headers.Urgency).toBe('high');
    expect(headers.Authorization).toMatch(/^vapid t=.+, k=/);
  });
});
