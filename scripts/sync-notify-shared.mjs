#!/usr/bin/env node
/**
 * Copia o motor de avisos (código puro de src/) para supabase/functions/_shared/lifeos, onde
 * a função de envio (Deno) o importa. Assim a regra de "quando avisar" é UMA só: a mesma
 * testada pelo Vitest e a que roda no servidor.
 *
 *   node scripts/sync-notify-shared.mjs          # gera/atualiza as cópias
 *   node scripts/sync-notify-shared.mjs --check  # falha se alguma cópia estiver desatualizada
 *
 * Conversões: imports "@/x/y" viram caminhos relativos e todo import relativo ganha ".ts"
 * (exigência do Deno). Só os arquivos listados abaixo são copiados; um import para fora da
 * lista é erro (evita levar código de interface para o servidor).
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, relative, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outRoot = join(root, 'supabase/functions/_shared/lifeos');

export const FILES = [
  'lib/date.ts',
  'lib/zoned.ts',
  'modules/analytics/logic/pace.ts',
  'modules/calendar/logic/recurrence.ts',
  'modules/habits/logic/habits.ts',
  'modules/notifications/catalog.ts',
  'modules/notifications/engine/snapshot.ts',
  'modules/notifications/engine/text.ts',
  'modules/notifications/engine/engine.ts',
  'modules/notifications/push/webpush.ts',
];

function convert(file) {
  const source = readFileSync(join(root, 'src', file), 'utf8');
  const dir = posix.dirname(file);
  const body = source.replace(/(from\s+')([^']+)(')/g, (_m, a, spec, b) => {
    let target;
    if (spec.startsWith('@/')) target = spec.slice(2);
    else if (spec.startsWith('.')) target = posix.normalize(posix.join(dir, spec));
    else throw new Error(`${file}: import de pacote não permitido no motor ("${spec}")`);
    const withExt = target.endsWith('.ts') ? target : `${target}.ts`;
    if (!FILES.includes(withExt)) {
      throw new Error(`${file}: importa "${spec}", que não está na lista de arquivos copiados`);
    }
    let rel = posix.relative(dir, withExt);
    if (!rel.startsWith('.')) rel = `./${rel}`;
    return `${a}${rel}${b}`;
  });
  return (
    `// GERADO por scripts/sync-notify-shared.mjs a partir de src/${file} — não edite aqui.\n` +
    `// deno-lint-ignore-file\n` +
    body
  );
}

const check = process.argv.includes('--check');
const stale = [];
for (const file of FILES) {
  const out = join(outRoot, file);
  const content = convert(file);
  if (check) {
    if (!existsSync(out) || readFileSync(out, 'utf8') !== content) stale.push(file);
  } else {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, content);
  }
}
if (check && stale.length > 0) {
  console.error(
    `Cópias do motor de avisos desatualizadas em supabase/functions/_shared/lifeos:\n  ${stale.join('\n  ')}\n` +
      'Rode: npm run notify:sync',
  );
  process.exit(1);
}
console.log(
  check
    ? '✓ Motor de avisos sincronizado com supabase/functions/_shared/lifeos'
    : `✓ ${String(FILES.length)} arquivos copiados para ${relative(root, outRoot)}`,
);
