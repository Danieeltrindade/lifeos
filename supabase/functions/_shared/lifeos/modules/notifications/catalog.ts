// GERADO por scripts/sync-notify-shared.mjs a partir de src/modules/notifications/catalog.ts — não edite aqui.
// deno-lint-ignore-file
/**
 * Catálogo de avisos do LifeOS: FONTE ÚNICA para a tela de Configurações, a central de
 * avisos e o motor que roda no servidor (este arquivo é copiado para
 * supabase/functions/_shared pelo script `npm run notify:sync`). Sem dependências.
 *
 * Padrão de texto (visto na tela bloqueada do iPhone, onde todos os avisos têm o mesmo
 * visual): o título SEMPRE começa pela área — "Calendário · em 10 min".
 */

export type NotificationArea =
  'calendar' | 'studies' | 'tasks' | 'habits' | 'goals' | 'projects' | 'planning' | 'system';

export type NotificationKind =
  | 'event_soon'
  | 'event_early_tomorrow'
  | 'study_block'
  | 'focus_done'
  | 'reviews_today'
  | 'reviews_backlog'
  | 'tasks_today'
  | 'task_due_tomorrow'
  | 'task_unblocked'
  | 'reminder'
  | 'habits_pending'
  | 'streak_risk'
  | 'streak_milestone'
  | 'goal_off_pace'
  | 'goal_deadline'
  | 'goal_achieved'
  | 'project_milestone'
  | 'project_stale'
  | 'morning_summary'
  | 'weekly_review'
  | 'recommendations_new'
  | 'log_day'
  | 'test';

export interface AreaInfo {
  id: NotificationArea;
  /** Nome curto, usado no início do título do aviso. */
  label: string;
  description: string;
}

export const AREAS: readonly AreaInfo[] = [
  { id: 'calendar', label: 'Calendário', description: 'Compromissos e eventos do calendário.' },
  { id: 'studies', label: 'Estudos', description: 'Blocos de estudo, foco e revisão espaçada.' },
  { id: 'tasks', label: 'Tarefas', description: 'Prazos, dependências e lembretes que você cria.' },
  { id: 'habits', label: 'Hábitos', description: 'Constância sem cobrança: só quando falta algo.' },
  { id: 'goals', label: 'Metas', description: 'Ritmo, prazos e conquistas.' },
  { id: 'projects', label: 'Projetos', description: 'Marcos e projetos que esfriaram.' },
  { id: 'planning', label: 'Planejamento', description: 'Começar, fechar e revisar a semana.' },
  { id: 'system', label: 'LifeOS', description: 'Confirmação e manutenção dos avisos.' },
];

export function isArea(value: string): value is NotificationArea {
  return AREAS.some((a) => a.id === value);
}

export function areaLabel(area: NotificationArea): string {
  return AREAS.find((a) => a.id === area)?.label ?? 'LifeOS';
}

export interface KindInfo {
  id: NotificationKind;
  area: NotificationArea;
  label: string;
  /** Quando é enviado (texto para a tela de Configurações). */
  when: string;
  /** Que tela abre no toque. */
  opens: string;
  /** Ligado sem o usuário escolher nada. */
  defaultOn: boolean;
  /** Ordem de importância quando o limite diário aperta (menor = mais importante). */
  priority: number;
  /** Conta no limite diário? Lembretes criados pelo usuário e o fim do foco não contam. */
  countsTowardLimit: boolean;
  /** Pode tocar no horário de silêncio? Só o que o próprio usuário marcou para aquela hora. */
  ignoresQuiet: boolean;
  /** Sempre ligado (não aparece como opção). */
  always?: boolean;
}

export const KINDS: readonly KindInfo[] = [
  {
    id: 'event_soon',
    area: 'calendar',
    label: 'Compromisso em breve',
    when: 'Antes do início de um evento do calendário (antecedência ajustável)',
    opens: 'Calendário, no dia do evento',
    defaultOn: true,
    priority: 1,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'event_early_tomorrow',
    area: 'calendar',
    label: 'Compromisso cedo amanhã',
    when: 'Véspera às 21:00, só para eventos antes das 9:00',
    opens: 'Calendário, no dia seguinte',
    defaultOn: false,
    priority: 6,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'study_block',
    area: 'studies',
    label: 'Bloco de estudo começando',
    when: 'No início de um bloco de estudo do calendário',
    opens: 'Cronômetro',
    defaultOn: true,
    priority: 2,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'focus_done',
    area: 'studies',
    label: 'Foco concluído',
    when: 'Quando o tempo planejado da sessão de foco acaba',
    opens: 'Cronômetro, para registrar a reflexão',
    defaultOn: true,
    priority: 0,
    countsTowardLimit: false,
    ignoresQuiet: true,
  },
  {
    id: 'reviews_today',
    area: 'studies',
    label: 'Revisões do dia',
    when: 'Com os avisos da manhã, se houver revisões',
    opens: 'Estudos › Revisões',
    defaultOn: true,
    priority: 4,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'reviews_backlog',
    area: 'studies',
    label: 'Revisões acumulando',
    when: 'Segunda às 08:00, se houver 10 ou mais atrasadas',
    opens: 'Estudos › Revisões',
    defaultOn: false,
    priority: 8,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'tasks_today',
    area: 'tasks',
    label: 'Tarefas de hoje',
    when: 'Com os avisos da manhã, se houver tarefas para hoje ou atrasadas',
    opens: 'Tarefas',
    defaultOn: true,
    priority: 3,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'task_due_tomorrow',
    area: 'tasks',
    label: 'Vence amanhã',
    when: 'Véspera às 18:00, para tarefas de prioridade alta',
    opens: 'A tarefa',
    defaultOn: true,
    priority: 5,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'task_unblocked',
    area: 'tasks',
    label: 'Tarefa liberada',
    when: 'Quando a última tarefa de que ela depende é concluída',
    opens: 'A tarefa',
    defaultOn: false,
    priority: 9,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'reminder',
    area: 'tasks',
    label: 'Lembrar-me',
    when: 'No dia e na hora que você escolher em “Lembrar-me”',
    opens: 'O item do lembrete',
    defaultOn: true,
    priority: 0,
    countsTowardLimit: false,
    ignoresQuiet: true,
  },
  {
    id: 'habits_pending',
    area: 'habits',
    label: 'Hábitos pendentes',
    when: 'No horário da noite, só se algum hábito do dia estiver pendente',
    opens: 'Hábitos',
    defaultOn: true,
    priority: 4,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'streak_risk',
    area: 'habits',
    label: 'Sequência em risco',
    when: '21:30, para sequências de 7 dias ou mais',
    opens: 'Hábitos',
    defaultOn: false,
    priority: 6,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'streak_milestone',
    area: 'habits',
    label: 'Marco de sequência',
    when: 'Ao completar 7, 30, 100 e 365 dias seguidos',
    opens: 'Hábitos',
    defaultOn: true,
    priority: 7,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'goal_off_pace',
    area: 'goals',
    label: 'Meta fora do ritmo',
    when: 'Segunda às 08:00, se alguma meta com prazo estiver atrasada',
    opens: 'Metas',
    defaultOn: false,
    priority: 8,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'goal_deadline',
    area: 'goals',
    label: 'Prazo da meta chegando',
    when: '7 dias e 1 dia antes do prazo, se ainda não foi batida',
    opens: 'Metas',
    defaultOn: true,
    priority: 5,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'goal_achieved',
    area: 'goals',
    label: 'Meta ou marco batido',
    when: 'Quando o progresso chega ao alvo ou um marco é alcançado',
    opens: 'Metas',
    defaultOn: true,
    priority: 7,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'project_milestone',
    area: 'projects',
    label: 'Marco do projeto chegando',
    when: '3 dias antes da data do marco, com os avisos da manhã',
    opens: 'O projeto',
    defaultOn: true,
    priority: 5,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'project_stale',
    area: 'projects',
    label: 'Projeto parado',
    when: 'Uma vez, depois de 14 dias sem tarefa concluída',
    opens: 'O projeto',
    defaultOn: false,
    priority: 9,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'morning_summary',
    area: 'planning',
    label: 'Resumo da manhã',
    when: 'No horário da manhã, juntando compromissos, tarefas e revisões num aviso só',
    opens: 'Dashboard',
    defaultOn: false,
    priority: 3,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'weekly_review',
    area: 'planning',
    label: 'Revisão semanal',
    when: 'Domingo às 19:00, se a semana ainda não foi revisada',
    opens: 'Análises › Semana',
    defaultOn: true,
    priority: 6,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'recommendations_new',
    area: 'planning',
    label: 'Novas recomendações',
    when: 'Com os avisos da manhã, no máximo uma vez por semana',
    opens: 'Recomendações',
    defaultOn: false,
    priority: 9,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'log_day',
    area: 'planning',
    label: 'Registrar o dia',
    when: '21:00, se nada foi registrado em Atividades hoje',
    opens: 'Atividades, novo registro',
    defaultOn: false,
    priority: 9,
    countsTowardLimit: true,
    ignoresQuiet: false,
  },
  {
    id: 'test',
    area: 'system',
    label: 'Aviso de teste',
    when: 'Logo depois de ativar, ou em “Enviar aviso de teste”',
    opens: 'Configurações › Notificações',
    defaultOn: true,
    priority: 0,
    countsTowardLimit: false,
    ignoresQuiet: true,
    always: true,
  },
];

export function kindInfo(kind: NotificationKind): KindInfo {
  const info = KINDS.find((k) => k.id === kind);
  if (!info) throw new Error(`Tipo de aviso desconhecido: ${kind}`);
  return info;
}

export function isKnownKind(value: string): value is NotificationKind {
  return KINDS.some((k) => k.id === value);
}

/** Horários fixos usados por alguns avisos (hora local do usuário). */
export const FIXED_TIMES = {
  eventEarlyTomorrow: '21:00',
  taskDueTomorrow: '18:00',
  streakRisk: '21:30',
  mondayDigest: '08:00',
  weeklyReview: '19:00',
  logDay: '21:00',
} as const;

export interface NotificationPrefs {
  kinds: Partial<Record<NotificationKind, boolean>>;
  /** 'HH:MM' */
  morningTime: string;
  eveningTime: string;
  quietStart: string;
  quietEnd: string;
  dailyLimit: number;
  eventLeadMinutes: number;
}

export const DEFAULT_PREFS: NotificationPrefs = {
  kinds: {},
  morningTime: '07:30',
  eveningTime: '20:00',
  quietStart: '22:00',
  quietEnd: '07:00',
  dailyLimit: 6,
  eventLeadMinutes: 10,
};

export const EVENT_LEAD_OPTIONS = [5, 10, 15, 30, 60] as const;

export function isKindEnabled(prefs: NotificationPrefs, kind: NotificationKind): boolean {
  const info = kindInfo(kind);
  if (info.always) return true;
  return prefs.kinds[kind] ?? info.defaultOn;
}

/** 'HH:MM:SS' (como o banco devolve) → 'HH:MM'. */
export function shortTime(value: string): string {
  return value.slice(0, 5);
}
