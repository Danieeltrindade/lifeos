import { zonedParts } from '@/lib/zoned';
import type { AgendaItem } from '@/types/domain';

/** Hora local (com fração) de um instante, no fuso do perfil. */
function localHour(iso: string | Date, timeZone: string): number {
  const p = zonedParts(typeof iso === 'string' ? new Date(iso) : iso, timeZone);
  return p.hour + p.minute / 60;
}

export interface TimelineModel {
  fromHour: number;
  toHour: number;
  blocks: {
    id: string;
    title: string;
    kind: AgendaItem['kind'];
    from: number;
    to: number;
    past: boolean;
    current: boolean;
  }[];
  nowHour: number | null;
  /** Minutos livres entre agora (ou o início da janela) e o fim da janela. */
  freeMinutes: number;
}

/**
 * Linha do tempo do dia (puro, testável): janela de 7h a 23h, ampliada se algum item cair
 * fora dela; horários livres = janela a partir de agora menos a união dos itens.
 */
export function buildTimeline(items: AgendaItem[], now: Date, timeZone: string): TimelineModel {
  const t = now.getTime();
  const timed = items.filter((i) => !i.allDay);
  const raw = timed.map((i) => {
    const from = localHour(i.plannedStart, timeZone);
    let to = localHour(i.plannedEnd, timeZone);
    // Item que termina depois da meia-noite: vai até o fim do dia.
    if (to <= from) to = 24;
    return {
      id: i.id,
      title: i.title,
      kind: i.kind,
      from,
      to,
      past: Date.parse(i.plannedEnd) <= t,
      current: Date.parse(i.plannedStart) <= t && t < Date.parse(i.plannedEnd),
    };
  });
  const fromHour = Math.min(7, ...raw.map((b) => Math.floor(b.from)));
  const toHour = Math.max(23, ...raw.map((b) => Math.ceil(b.to)));
  const nowH = localHour(now, timeZone);
  const nowHour = nowH >= fromHour && nowH <= toHour ? nowH : null;

  // Livre = [max(agora, início), fim] menos a união dos blocos.
  const start = Math.max(fromHour, nowH);
  const spans = raw
    .map((b) => [Math.max(start, b.from), Math.min(toHour, b.to)] as const)
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  let busy = 0;
  let cursor = start;
  for (const [a, b] of spans) {
    if (b <= cursor) continue;
    busy += b - Math.max(a, cursor);
    cursor = b;
  }
  const freeMinutes = Math.max(0, Math.round((toHour - start - busy) * 60));
  return { fromHour, toHour, blocks: raw, nowHour, freeMinutes };
}
