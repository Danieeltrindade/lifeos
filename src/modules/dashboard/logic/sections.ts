import { z } from 'zod';
import { readStored, writeStored } from '@/lib/storage';

/** Blocos do dashboard que podem ser escondidos (preferência local deste navegador). */
export const DASHBOARD_SECTIONS = [
  { id: 'now', label: 'Agora e em seguida' },
  { id: 'kpis', label: 'Indicadores' },
  { id: 'agenda', label: 'Seu dia (agenda)' },
  { id: 'tasks', label: 'Tarefas prioritárias' },
  { id: 'habits', label: 'Hábitos de hoje' },
  { id: 'projects', label: 'Projetos ativos' },
  { id: 'week', label: 'Progresso da semana' },
  { id: 'studies', label: 'Estudos' },
  { id: 'reviews', label: 'Revisões' },
  { id: 'goals', label: 'Metas' },
  { id: 'activities', label: 'Atividades recentes' },
  { id: 'recs', label: 'Recomendações' },
] as const;

export type DashboardSectionId = (typeof DASHBOARD_SECTIONS)[number]['id'];

export const HIDDEN_SECTIONS_KEY = 'lifeos:dashboard-hidden';

const ids = new Set<string>(DASHBOARD_SECTIONS.map((s) => s.id));
const schema = z.string().transform((raw, ctx) => {
  try {
    const value: unknown = JSON.parse(raw);
    if (Array.isArray(value))
      return value.filter((v): v is string => typeof v === 'string' && ids.has(v));
  } catch {
    // cai no fallback abaixo
  }
  ctx.addIssue({ code: 'custom', message: 'inválido' });
  return z.NEVER;
});

export function readHiddenSections(): Set<string> {
  return new Set(readStored(HIDDEN_SECTIONS_KEY, schema, []));
}

export function writeHiddenSections(hidden: ReadonlySet<string>): void {
  writeStored(HIDDEN_SECTIONS_KEY, JSON.stringify([...hidden]));
}
