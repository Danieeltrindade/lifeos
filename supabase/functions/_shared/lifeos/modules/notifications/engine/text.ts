// GERADO por scripts/sync-notify-shared.mjs a partir de src/modules/notifications/engine/text.ts — não edite aqui.
// deno-lint-ignore-file
/** Textos dos avisos (pt-BR), curtos o bastante para a tela bloqueada. */

export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

/** "A", "A e B", "A, B e C". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1] ?? ''}`;
}

/** Até `max` nomes; o resto vira "e mais N". */
export function listWithMore(names: readonly string[], max = 2): string {
  if (names.length <= max) return joinNames(names);
  return `${names.slice(0, max).join(', ')} e mais ${String(names.length - max)}`;
}

/** Número com até 1 casa decimal, vírgula brasileira. */
export function formatNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
}

/** Corta textos longos com reticências (títulos digitados pelo usuário). */
export function clip(text: string, max: number): string {
  const t = text.trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}
