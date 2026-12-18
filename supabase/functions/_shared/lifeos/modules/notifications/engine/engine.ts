// GERADO por scripts/sync-notify-shared.mjs a partir de src/modules/notifications/engine/engine.ts — não edite aqui.
// deno-lint-ignore-file
/**
 * Motor de avisos: decide O QUE avisar para um usuário AGORA, a partir do snapshot lido do
 * banco com o RLS dele. Funções puras (sem rede, sem relógio próprio): o instante vem do
 * snapshot, então o mesmo snapshot sempre gera os mesmos avisos — é o que os testes usam.
 *
 * Roda no servidor a cada poucos minutos. Cada aviso tem um instante de disparo (fireAt) e
 * só sai se esse instante caiu na janela [agora − janela, agora]. A chave `dedupeKey` é
 * única no banco: rodar duas vezes nunca repete um aviso.
 *
 * Regras gerais (as mesmas da tela de Configurações):
 *  - tipos desligados não saem;
 *  - silêncio (padrão 22h–7h): nada toca, exceto o que o próprio usuário marcou para aquela
 *    hora (lembretes e o fim da sessão de foco);
 *  - limite diário (padrão 6): passou disso, os menos importantes ficam para depois.
 */
import { addDays, daysBetween, formatDuration, type ISODate } from '../../../lib/date.ts';
import {
  isoDateFromParts,
  localTimeOf,
  startOfWeek,
  weekdayOf,
  zonedParts,
  zonedToUtc,
} from '../../../lib/zoned.ts';
import { goalPace } from '../../analytics/logic/pace.ts';
import {
  expandEvent,
  type EventException,
  type EventSeries,
} from '../../calendar/logic/recurrence.ts';
import { computeStreak, isDueToday, isMet, type HabitRule } from '../../habits/logic/habits.ts';
import {
  FIXED_TIMES,
  areaLabel,
  isKindEnabled,
  kindInfo,
  type NotificationArea,
  type NotificationKind,
  type NotificationPrefs,
} from '../catalog.ts';
import { resolvePrefs, type Snapshot, type SnapshotHabit } from './snapshot.ts';
import { clip, formatNumber, joinNames, listWithMore, plural } from './text.ts';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export interface PlannedNotification {
  kind: NotificationKind;
  area: NotificationArea;
  title: string;
  body: string;
  /** Caminho interno do app aberto no toque. */
  url: string;
  dedupeKey: string;
  /** Instante (ISO) em que o aviso passou a valer. */
  fireAt: string;
  priority: number;
}

interface Candidate {
  kind: NotificationKind;
  /** Área quando difere da área do tipo (ex.: lembrete de um hábito). */
  area?: NotificationArea;
  /** Complemento do título, depois do nome da área. */
  headline: string;
  body: string;
  url: string;
  dedupeKey: string;
  fireAt: Date;
}

export interface PlanOptions {
  /** Atraso máximo tolerado entre o disparo previsto e a execução (padrão 20 min). */
  lookbackMinutes?: number;
}

/** Tipos cujo disparo pode ter acontecido há mais tempo (até 24 h) sem perder o aviso. */
const LONG_WINDOW: ReadonlySet<NotificationKind> = new Set<NotificationKind>([
  'reminder',
  'task_unblocked',
  'goal_achieved',
]);

interface Ctx {
  snap: Snapshot;
  prefs: NotificationPrefs;
  now: Date;
  tz: string;
  today: ISODate;
  at: (date: ISODate, hhmm: string) => Date;
  hhmm: (iso: string) => string;
}

export function planNotifications(
  snap: Snapshot,
  options: PlanOptions = {},
): PlannedNotification[] {
  const prefs = resolvePrefs(snap.preferences);
  const now = new Date(snap.now);
  const tz = snap.timezone;
  const ctx: Ctx = {
    snap,
    prefs,
    now,
    tz,
    today: snap.today,
    at: (date, hhmm) => zonedToUtc(date, hhmm, tz),
    hhmm: (iso) => localTimeOf(iso, tz),
  };

  const candidates: Candidate[] = [
    ...calendarAndStudyBlocks(ctx),
    ...eventEarlyTomorrow(ctx),
    ...focusDone(ctx),
    ...morningDigest(ctx),
    ...reviewsBacklog(ctx),
    ...taskDueTomorrow(ctx),
    ...tasksUnblocked(ctx),
    ...reminders(ctx),
    ...habitsEvening(ctx),
    ...goals(ctx),
    ...projects(ctx),
    ...weeklyReview(ctx),
    ...logDay(ctx),
  ];

  const lookback = (options.lookbackMinutes ?? 20) * MINUTE;
  const alreadySent = new Set(snap.sentToday.map((s) => s.dedupeKey));
  const quiet = isQuietTime(ctx.hhmm(snap.now), prefs.quietStart, prefs.quietEnd);

  const eligible = candidates.filter((c) => {
    if (!isKindEnabled(prefs, c.kind)) return false;
    const age = now.getTime() - c.fireAt.getTime();
    const window = LONG_WINDOW.has(c.kind) ? DAY : lookback;
    if (age < 0 || age >= window) return false;
    if (alreadySent.has(c.dedupeKey)) return false;
    if (quiet && !kindInfo(c.kind).ignoresQuiet) return false;
    return true;
  });

  // Limite diário: os que não contam passam sempre; os demais por ordem de importância.
  const usedToday = snap.sentToday.filter(
    (s) => isKnown(s.kind) && kindInfo(s.kind).countsTowardLimit,
  ).length;
  let slots = Math.max(0, prefs.dailyLimit - usedToday);
  const ordered = [...eligible].sort(
    (a, b) =>
      kindInfo(a.kind).priority - kindInfo(b.kind).priority ||
      a.fireAt.getTime() - b.fireAt.getTime(),
  );
  const out: PlannedNotification[] = [];
  const seen = new Set<string>();
  for (const c of ordered) {
    if (seen.has(c.dedupeKey)) continue;
    const info = kindInfo(c.kind);
    if (info.countsTowardLimit) {
      if (slots <= 0) continue;
      slots -= 1;
    }
    seen.add(c.dedupeKey);
    const area = c.area ?? info.area;
    out.push({
      kind: c.kind,
      area,
      title: clip(`${areaLabel(area)} · ${c.headline}`, 120),
      body: clip(c.body, 300),
      url: c.url,
      dedupeKey: c.dedupeKey,
      fireAt: c.fireAt.toISOString(),
      priority: info.priority,
    });
  }
  return out;
}

/** O aviso de teste (Configurações → "Enviar aviso de teste" e logo depois de ativar). */
export function buildTestNotification(now: Date): PlannedNotification {
  return {
    kind: 'test',
    area: 'system',
    title: `${areaLabel('system')} · tudo certo!`,
    body: 'Os avisos estão ativos neste aparelho. Você recebe só o que escolheu em Configurações.',
    url: '/configuracoes#settings-notifications',
    dedupeKey: `test:${now.toISOString()}`,
    fireAt: now.toISOString(),
    priority: 0,
  };
}

/** Horário de silêncio, que pode atravessar a meia-noite (22:00–07:00). */
export function isQuietTime(hhmm: string, start: string, end: string): boolean {
  if (start === end) return false;
  return start < end ? hhmm >= start && hhmm < end : hhmm >= start || hhmm < end;
}

function isKnown(kind: string): kind is NotificationKind {
  try {
    kindInfo(kind as NotificationKind);
    return true;
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------------------------ calendário

function series(e: Snapshot['events'][number]): EventSeries {
  return {
    id: e.id,
    allDay: false,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    startDate: null,
    endDate: null,
    timezone: e.timezone,
    recurrenceRule: e.recurrenceRule,
  };
}

function exceptionsOf(ctx: Ctx): EventException[] {
  return ctx.snap.exceptions.map((x) => ({
    eventId: x.eventId,
    originalStartsAt: x.originalStartsAt,
    originalDate: x.originalDate,
    kind: x.kind === 'cancelled' ? 'cancelled' : 'modified',
    newTitle: x.newTitle,
    newStartsAt: x.newStartsAt,
    newEndsAt: x.newEndsAt,
  }));
}

function occurrencesBetween(ctx: Ctx, from: Date, to: Date) {
  const exceptions = exceptionsOf(ctx);
  return ctx.snap.events.flatMap((event) =>
    expandEvent(series(event), exceptions, from.toISOString(), to.toISOString())
      .filter((o) => !o.allDay)
      .map((o) => ({ event, occ: o, title: o.title ?? event.title })),
  );
}

function calendarAndStudyBlocks(ctx: Ctx): Candidate[] {
  const lead = ctx.prefs.eventLeadMinutes * MINUTE;
  const from = new Date(ctx.now.getTime() - DAY / 12);
  const to = new Date(ctx.now.getTime() + 2 * 60 * MINUTE);
  const out: Candidate[] = [];
  for (const { event, occ, title } of occurrencesBetween(ctx, from, to)) {
    const start = new Date(occ.start);
    const end = new Date(occ.end);
    const range = `${ctx.hhmm(occ.start)} – ${ctx.hhmm(occ.end)}`;
    if (event.kind === 'study') {
      if (ctx.now >= end) continue;
      const what = event.subject ?? title;
      out.push({
        kind: 'study_block',
        headline: 'hora de estudar',
        body: `${what}, ${range}. Toque para iniciar o foco.`,
        url: '/estudos/cronometro',
        dedupeKey: `study:${event.id}:${occ.key}`,
        fireAt: start,
      });
    } else {
      if (ctx.now >= start) continue;
      out.push({
        kind: 'event_soon',
        headline: `em ${String(ctx.prefs.eventLeadMinutes)} min`,
        body: `${title}, ${range}.`,
        url: `/calendario?data=${localDateOf(ctx, occ.start)}`,
        dedupeKey: `event:${event.id}:${occ.key}`,
        fireAt: new Date(start.getTime() - lead),
      });
    }
  }
  return out;
}

function localDateOf(ctx: Ctx, iso: string): ISODate {
  return isoDateFromParts(zonedParts(new Date(iso), ctx.tz));
}

function eventEarlyTomorrow(ctx: Ctx): Candidate[] {
  const tomorrow = addDays(ctx.today, 1);
  const from = ctx.at(tomorrow, '00:00');
  const to = ctx.at(tomorrow, '09:00');
  const first = occurrencesBetween(ctx, from, to)
    .filter(({ occ }) => new Date(occ.start) >= from)
    .sort((a, b) => a.occ.start.localeCompare(b.occ.start))[0];
  if (!first) return [];
  return [
    {
      kind: 'event_early_tomorrow',
      headline: 'amanhã cedo',
      body: `${first.title} às ${ctx.hhmm(first.occ.start)}. Deixe o que precisar pronto hoje.`,
      url: `/calendario?data=${tomorrow}`,
      dedupeKey: `event-early:${tomorrow}`,
      fireAt: ctx.at(ctx.today, FIXED_TIMES.eventEarlyTomorrow),
    },
  ];
}

// ------------------------------------------------------------------------------------ estudos

function focusDone(ctx: Ctx): Candidate[] {
  const out: Candidate[] = [];
  for (const s of ctx.snap.activeSessions) {
    if (s.pauses.some((p) => p.endedAt === null)) continue; // pausada: o tempo não corre
    const paused = s.pauses.reduce(
      (sum, p) => sum + (Date.parse(p.endedAt ?? s.startedAt) - Date.parse(p.startedAt)),
      0,
    );
    const end = new Date(Date.parse(s.startedAt) + s.plannedSeconds * 1000 + paused);
    const minutes = Math.round(s.plannedSeconds / 60);
    out.push({
      kind: 'focus_done',
      headline: 'foco concluído',
      body: `${formatDuration(minutes)}${s.subject ? ` de ${s.subject}` : ''}. Hora de uma pausa e de registrar o que você estudou.`,
      url: '/estudos/cronometro',
      dedupeKey: `focus:${s.id}`,
      fireAt: end,
    });
  }
  return out;
}

function morningDigest(ctx: Ctx): Candidate[] {
  const fireAt = ctx.at(ctx.today, ctx.prefs.morningTime);
  const out: Candidate[] = [];
  const todayTasks = ctx.snap.tasks.filter((t) => t.dueOn <= ctx.today);
  const overdue = todayTasks.filter((t) => t.dueOn < ctx.today).length;
  const reviews = ctx.snap.reviewsDue.reduce((n, r) => n + r.due, 0);
  const summaryOn = isKindEnabled(ctx.prefs, 'morning_summary');

  if (summaryOn) {
    const dayStart = ctx.at(ctx.today, '00:00');
    const dayEnd = ctx.at(addDays(ctx.today, 1), '00:00');
    const events = occurrencesBetween(ctx, dayStart, dayEnd)
      .filter(({ occ }) => new Date(occ.start) >= dayStart)
      .sort((a, b) => a.occ.start.localeCompare(b.occ.start));
    const free = freeMinutesUntil(
      events.map((e) => e.occ),
      fireAt,
      ctx.at(ctx.today, '23:00'),
    );
    const parts: string[] = [];
    if (events[0]) parts.push(`Começa com ${events[0].title} às ${ctx.hhmm(events[0].occ.start)}.`);
    const extra: string[] = [];
    if (todayTasks.length > 0)
      extra.push(`${String(todayTasks.length)} ${plural(todayTasks.length, 'tarefa', 'tarefas')}`);
    if (reviews > 0) extra.push(`${String(reviews)} ${plural(reviews, 'revisão', 'revisões')}`);
    if (extra.length > 0) parts.push(`${joinNames(extra)} para hoje.`);
    const headline =
      events.length === 0
        ? `dia livre, ${formatDuration(free)} sem compromissos`
        : `${String(events.length)} ${plural(events.length, 'compromisso', 'compromissos')}, ${formatDuration(free)} livres`;
    out.push({
      kind: 'morning_summary',
      headline,
      body: parts.join(' ') || 'Nada marcado para hoje.',
      url: '/',
      dedupeKey: `summary:${ctx.today}`,
      fireAt,
    });
  } else {
    if (todayTasks.length > 0) {
      out.push({
        kind: 'tasks_today',
        headline: `${String(todayTasks.length)} para hoje${overdue > 0 ? ` · ${String(overdue)} ${plural(overdue, 'atrasada', 'atrasadas')}` : ''}`,
        body: `${listWithMore(todayTasks.map((t) => t.title))}.`,
        url: '/tarefas',
        dedupeKey: `tasks:${ctx.today}`,
        fireAt,
      });
    }
    if (reviews > 0) {
      const bySubject = ctx.snap.reviewsDue
        .slice(0, 3)
        .map((r) => `${r.subject} (${String(r.due)})`)
        .join(' · ');
      out.push({
        kind: 'reviews_today',
        headline: `${String(reviews)} ${plural(reviews, 'revisão', 'revisões')} para hoje`,
        body: `${bySubject}.`,
        url: '/estudos/revisoes',
        dedupeKey: `reviews:${ctx.today}`,
        fireAt,
      });
    }
  }

  for (const m of ctx.snap.projectMilestones) {
    if (daysBetween(m.dueOn, ctx.today) !== 3) continue;
    out.push({
      kind: 'project_milestone',
      headline: 'marco em 3 dias',
      body: `${m.project}: ${m.title}. ${String(m.openTasks)} ${plural(m.openTasks, 'tarefa aberta', 'tarefas abertas')} no projeto.`,
      url: `/projetos/${m.projectId}`,
      dedupeKey: `project-milestone:${m.id}`,
      fireAt,
    });
  }

  const recs = ctx.snap.pendingRecommendations;
  if (recs[0]) {
    out.push({
      kind: 'recommendations_new',
      headline: `${String(recs.length)} ${plural(recs.length, 'sugestão', 'sugestões')} para sua semana`,
      body: `${recs[0].title}.`,
      url: '/recomendacoes',
      dedupeKey: `recs:${startOfWeek(ctx.today, ctx.snap.weekStartsOn)}`,
      fireAt,
    });
  }
  return out;
}

/** Minutos livres entre `from` e `to`, descontando a união das ocorrências. */
function freeMinutesUntil(
  occs: readonly { start: string; end: string }[],
  from: Date,
  to: Date,
): number {
  if (to <= from) return 0;
  const spans = occs
    .map(
      (o) =>
        [
          Math.max(Date.parse(o.start), from.getTime()),
          Math.min(Date.parse(o.end), to.getTime()),
        ] as const,
    )
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);
  let busy = 0;
  let cursor = from.getTime();
  for (const [a, b] of spans) {
    const start = Math.max(a, cursor);
    if (b > start) {
      busy += b - start;
      cursor = b;
    }
  }
  return Math.round((to.getTime() - from.getTime() - busy) / MINUTE);
}

function reviewsBacklog(ctx: Ctx): Candidate[] {
  if (weekdayOf(ctx.today) !== 1) return [];
  const overdue = ctx.snap.reviewsDue.reduce((n, r) => n + r.overdue, 0);
  if (overdue < 10) return [];
  const oldest = [...ctx.snap.reviewsDue]
    .filter((r) => r.overdue > 0)
    .sort((a, b) => a.oldest.localeCompare(b.oldest))[0];
  return [
    {
      kind: 'reviews_backlog',
      headline: `${String(overdue)} revisões atrasadas`,
      body: oldest ? `Comece por ${oldest.subject}, a mais antiga.` : 'Comece pelas mais antigas.',
      url: '/estudos/revisoes',
      dedupeKey: `reviews-backlog:${ctx.today}`,
      fireAt: ctx.at(ctx.today, FIXED_TIMES.mondayDigest),
    },
  ];
}

// ------------------------------------------------------------------------------------ tarefas

function taskDueTomorrow(ctx: Ctx): Candidate[] {
  const tomorrow = addDays(ctx.today, 1);
  const list = ctx.snap.tasks.filter((t) => t.dueOn === tomorrow && t.priority === 'high');
  const first = list[0];
  if (!first) return [];
  const fireAt = ctx.at(ctx.today, FIXED_TIMES.taskDueTomorrow);
  if (list.length === 1) {
    const details = [
      first.project,
      'prioridade alta',
      first.estimateMinutes ? `estimativa de ${formatDuration(first.estimateMinutes)}` : null,
    ].filter(Boolean);
    return [
      {
        kind: 'task_due_tomorrow',
        headline: 'vence amanhã',
        body: `${first.title} · ${details.join(' · ')}.`,
        url: `/tarefas?tarefa=${first.id}`,
        dedupeKey: `due-tomorrow:${ctx.today}`,
        fireAt,
      },
    ];
  }
  return [
    {
      kind: 'task_due_tomorrow',
      headline: `${String(list.length)} vencem amanhã`,
      body: `${listWithMore(list.map((t) => t.title))}.`,
      url: '/tarefas',
      dedupeKey: `due-tomorrow:${ctx.today}`,
      fireAt,
    },
  ];
}

function tasksUnblocked(ctx: Ctx): Candidate[] {
  return ctx.snap.unblockedTasks.map((t) => ({
    kind: 'task_unblocked' as const,
    headline: 'pode começar',
    body: `${t.title}. Ela dependia de “${t.blocker}”, que você concluiu.`,
    url: `/tarefas?tarefa=${t.id}`,
    dedupeKey: `unblocked:${t.id}`,
    fireAt: new Date(t.unblockedAt),
  }));
}

function reminders(ctx: Ctx): Candidate[] {
  return ctx.snap.reminders.map((r) => {
    const target: { area: NotificationArea; url: string } = r.taskId
      ? { area: 'tasks', url: `/tarefas?tarefa=${r.taskId}` }
      : r.eventId
        ? { area: 'calendar', url: `/calendario?data=${localDateOf(ctx, r.remindAt)}` }
        : r.habitId
          ? { area: 'habits', url: '/habitos' }
          : r.reviewCardId
            ? { area: 'studies', url: '/estudos/revisoes' }
            : { area: 'planning', url: '/' };
    return {
      kind: 'reminder' as const,
      area: target.area,
      headline: 'lembrete',
      body: r.title,
      url: target.url,
      dedupeKey: `reminder:${r.id}`,
      fireAt: new Date(r.remindAt),
    };
  });
}

// ------------------------------------------------------------------------------------ hábitos

function rule(h: SnapshotHabit): HabitRule {
  return {
    scheduleKind: h.scheduleKind,
    weekdays: h.weekdays,
    timesPerWeek: h.timesPerWeek,
    targetValue: h.targetValue,
    startOn: h.startOn,
  };
}

const STREAK_MILESTONES = [7, 30, 100, 365];

function habitsEvening(ctx: Ctx): Candidate[] {
  const out: Candidate[] = [];
  const pending: string[] = [];
  for (const h of ctx.snap.habits) {
    const r = rule(h);
    const todayCheckin = h.checkins.find((c) => c.localDate === ctx.today);
    const metToday = isMet(r, todayCheckin);
    const due = isDueToday(r, h.checkins, ctx.today, ctx.snap.weekStartsOn);
    const streak = computeStreak(r, h.checkins, ctx.today, ctx.snap.weekStartsOn);
    if (due && !metToday) {
      pending.push(h.name);
      if (streak.unit === 'days' && streak.current >= 7) {
        out.push({
          kind: 'streak_risk',
          headline: 'sequência em risco',
          body: `${String(streak.current)} dias seguidos de ${h.name} terminam hoje se você não marcar.`,
          url: '/habitos',
          dedupeKey: `streak-risk:${h.id}:${ctx.today}`,
          fireAt: ctx.at(ctx.today, FIXED_TIMES.streakRisk),
        });
      }
    }
    if (metToday && streak.unit === 'days' && STREAK_MILESTONES.includes(streak.current)) {
      out.push({
        kind: 'streak_milestone',
        headline: `${String(streak.current)} dias seguidos`,
        body: `${h.name}: sua sequência chegou a ${String(streak.current)} dias.${streak.best === streak.current ? ' É a sua maior até agora.' : ''}`,
        url: '/habitos',
        dedupeKey: `streak:${h.id}:${String(streak.current)}:${ctx.today}`,
        fireAt: ctx.now,
      });
    }
  }
  if (pending.length > 0) {
    out.push({
      kind: 'habits_pending',
      headline: `${plural(pending.length, 'falta', 'faltam')} ${String(pending.length)} hoje`,
      body: `${joinNames(pending)}. Toque para marcar.`,
      url: '/habitos',
      dedupeKey: `habits:${ctx.today}`,
      fireAt: ctx.at(ctx.today, ctx.prefs.eveningTime),
    });
  }
  return out;
}

// ------------------------------------------------------------------------------------ metas

function goals(ctx: Ctx): Candidate[] {
  const out: Candidate[] = [];
  const amount = (value: number, unit: string) => `${formatNumber(value)} ${unit}`;
  let worst: { title: string; text: string; share: number } | null = null;

  for (const g of ctx.snap.goals) {
    const progress = `${formatNumber(g.current)} de ${amount(g.target, g.unit)}`;
    if (g.target > 0 && g.current >= g.target) {
      out.push({
        kind: 'goal_achieved',
        headline: 'meta batida',
        body: `${g.title}: ${progress}.`,
        url: '/metas',
        dedupeKey: `goal-done:${g.id}:${g.cycleStart}`,
        fireAt: ctx.now,
      });
      continue;
    }
    if (g.dueOn) {
      const daysLeft = daysBetween(g.dueOn, ctx.today);
      if (daysLeft === 7 || daysLeft === 1) {
        out.push({
          kind: 'goal_deadline',
          headline: `${plural(daysLeft, 'falta', 'faltam')} ${String(daysLeft)} ${plural(daysLeft, 'dia', 'dias')}`,
          body: `${g.title}: ${progress}.`,
          url: '/metas',
          dedupeKey: `goal-deadline:${g.id}:${String(daysLeft)}`,
          fireAt: ctx.at(ctx.today, ctx.prefs.morningTime),
        });
      }
    }
    const pace = goalPace(
      { start: g.cycleStart, end: g.cycleEnd, value: g.current, target: g.target },
      ctx.today,
    );
    if (pace.state === 'behind' && pace.expected !== null && pace.diff !== null) {
      const share = pace.diff / g.target;
      if (!worst || share < worst.share) {
        worst = {
          title: g.title,
          share,
          text: `${g.title}: ${progress}; o ritmo ideal hoje seria ${formatNumber(pace.expected)}.`,
        };
      }
    }
  }

  if (worst && weekdayOf(ctx.today) === 1) {
    out.push({
      kind: 'goal_off_pace',
      headline: 'fora do ritmo',
      body: worst.text,
      url: '/metas',
      dedupeKey: `goal-pace:${ctx.today}`,
      fireAt: ctx.at(ctx.today, FIXED_TIMES.mondayDigest),
    });
  }

  for (const m of ctx.snap.goalMilestones) {
    out.push({
      kind: 'goal_achieved',
      headline: 'marco alcançado',
      body: `${m.goal}: ${m.title}.`,
      url: '/metas',
      dedupeKey: `goal-milestone:${m.id}`,
      fireAt: new Date(m.achievedAt),
    });
  }
  return out;
}

// ------------------------------------------------------------------------------------ projetos

function projects(ctx: Ctx): Candidate[] {
  const out: Candidate[] = [];
  for (const p of ctx.snap.projects) {
    if (p.openTasks === 0) continue;
    const last = p.lastCompletedAt ?? p.createdAt;
    const idle = Math.floor((ctx.now.getTime() - Date.parse(last)) / DAY);
    if (idle < 14) continue;
    const since = p.lastCompletedAt
      ? `Nenhuma tarefa concluída desde ${formatDayMonth(ctx, p.lastCompletedAt)}.`
      : 'Nenhuma tarefa concluída ainda.';
    out.push({
      kind: 'project_stale',
      headline: `parado há ${String(idle)} dias`,
      body: `${p.name}: ${since}`,
      url: `/projetos/${p.id}`,
      dedupeKey: `project-stale:${p.id}:${last.slice(0, 10)}`,
      fireAt: ctx.at(ctx.today, ctx.prefs.morningTime),
    });
  }
  return out;
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function formatDayMonth(ctx: Ctx, iso: string): string {
  const [, m = '1', day = '1'] = localDateOf(ctx, iso).split('-');
  return `${String(Number(day))} de ${MONTHS[Number(m) - 1] ?? ''}`;
}

// ------------------------------------------------------------------------------------ planejamento

function weeklyReview(ctx: Ctx): Candidate[] {
  if (weekdayOf(ctx.today) !== 0) return [];
  const weekStart = startOfWeek(ctx.today, ctx.snap.weekStartsOn);
  if (ctx.snap.weeklyReviewWeeks.includes(weekStart)) return [];
  return [
    {
      kind: 'weekly_review',
      headline: 'revisão semanal',
      body: '10 min para fechar a semana e escolher 3 prioridades.',
      url: '/analises/semana',
      dedupeKey: `weekly-review:${weekStart}`,
      fireAt: ctx.at(ctx.today, FIXED_TIMES.weeklyReview),
    },
  ];
}

function logDay(ctx: Ctx): Candidate[] {
  if (ctx.snap.activitiesToday > 0) return [];
  return [
    {
      kind: 'log_day',
      headline: 'como foi seu dia?',
      body: 'Registre as atividades em 1 minuto.',
      url: '/atividades?nova=1',
      dedupeKey: `log-day:${ctx.today}`,
      fireAt: ctx.at(ctx.today, FIXED_TIMES.logDay),
    },
  ];
}
