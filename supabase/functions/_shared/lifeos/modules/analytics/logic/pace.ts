// GERADO por scripts/sync-notify-shared.mjs a partir de src/modules/analytics/logic/pace.ts — não edite aqui.
// deno-lint-ignore-file
/**
 * Ritmo de metas: compara o progresso com o ritmo linear até o prazo.
 * Módulo sem dependências de interface: usado pelas Análises, pelo dashboard e pelo motor
 * de avisos (copiado para supabase/functions/_shared pelo script de sincronização).
 */
import { daysBetween, type ISODate } from '../../../lib/date.ts';

export interface CycleLike {
  start: ISODate;
  /** Fim EXCLUSIVO do ciclo; null = sem prazo. */
  end: ISODate | null;
  value: number;
  target: number;
}

export type PaceState = 'done' | 'ahead' | 'on_track' | 'behind' | 'no_deadline';

export interface Pace {
  state: PaceState;
  /** Fração do prazo já transcorrida (0–1); null sem prazo. */
  elapsedShare: number | null;
  /** Quanto deveria ter sido feito até hoje no ritmo linear; null sem prazo. */
  expected: number | null;
  /** value − expected. */
  diff: number | null;
  /** Valor no fim do ciclo mantendo o ritmo atual; null sem prazo. */
  projected: number | null;
  /** Quanto falta por dia (até o fim, contando hoje) para bater a meta; null se já bateu. */
  perDayNeeded: number | null;
  daysLeft: number | null;
}

/** Tolerância para "no ritmo": 5 % do alvo. */
const ON_TRACK = 0.05;

export function goalPace(cycle: CycleLike, today: ISODate): Pace {
  const { start, end, value, target } = cycle;
  if (target > 0 && value >= target) {
    return {
      state: 'done',
      elapsedShare: null,
      expected: null,
      diff: null,
      projected: null,
      perDayNeeded: null,
      daysLeft: end ? Math.max(0, daysBetween(end, today) - 1) : null,
    };
  }
  if (!end || target <= 0) {
    return {
      state: 'no_deadline',
      elapsedShare: null,
      expected: null,
      diff: null,
      projected: null,
      perDayNeeded: null,
      daysLeft: null,
    };
  }
  const total = Math.max(1, daysBetween(end, start));
  const elapsed = Math.min(total, Math.max(1, daysBetween(today, start) + 1));
  const share = elapsed / total;
  const expected = target * share;
  const diff = value - expected;
  const daysLeft = Math.max(0, total - elapsed);
  const state: PaceState =
    Math.abs(diff) <= target * ON_TRACK ? 'on_track' : diff > 0 ? 'ahead' : 'behind';
  return {
    state,
    elapsedShare: share,
    expected,
    diff,
    projected: (value / elapsed) * total,
    perDayNeeded: (target - value) / Math.max(1, daysLeft + 1),
    daysLeft,
  };
}
