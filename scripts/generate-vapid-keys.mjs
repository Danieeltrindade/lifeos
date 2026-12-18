#!/usr/bin/env node
/**
 * Gera um par de chaves VAPID (P-256) para os avisos do LifeOS. Sem dependências.
 *
 *   npm run notify:vapid
 *
 * A chave PÚBLICA vai no .env do app (VITE_VAPID_PUBLIC_KEY) e nos segredos da função.
 * A chave PRIVADA vai SÓ nos segredos da função (npx supabase@2 secrets set …): nunca no
 * .env do app, nunca no Git. Rode uma vez; trocar as chaves exige que cada aparelho ative
 * os avisos de novo. Passo a passo: docs/notifications.md.
 */
import { webcrypto } from 'node:crypto';

const { subtle } = webcrypto;
const b64url = (bytes) => Buffer.from(bytes).toString('base64url');

const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
  'sign',
  'verify',
]);
const publicKey = b64url(new Uint8Array(await subtle.exportKey('raw', pair.publicKey)));
const privateKey = (await subtle.exportKey('jwk', pair.privateKey)).d;

console.log(`
Chaves VAPID geradas. Guarde a PRIVADA como segredo (não envie para ninguém).

1) No arquivo .env do app (pública — pode ir para o navegador):
VITE_VAPID_PUBLIC_KEY=${publicKey}

2) Nos segredos da função (troque o e-mail pelo seu):
npx --yes supabase@2 secrets set VAPID_PUBLIC_KEY=${publicKey} VAPID_PRIVATE_KEY=${privateKey} VAPID_SUBJECT=mailto:seu-email@exemplo.com
`);
