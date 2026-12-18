// GERADO por scripts/sync-notify-shared.mjs a partir de src/modules/notifications/engine/snapshot.ts — não edite aqui.
// deno-lint-ignore-file
/**
 * Formato do JSON devolvido por public.notification_snapshot (migration
 * 20261218120000_notifications.sql). Tudo já filtrado pelo RLS do usuário.
 */
import type { NotificationPrefs } from '../catalog.ts';
import { DEFAULT_PREFS, isKnownKind, shortTime } from '../catalog.ts';

export interface SnapshotPreferences {
  kinds: Record<string, unknown>;
  morning_time: string;
  evening_time: string;
  quiet_start: string;
  quiet_end: string;
  daily_limit: number;
  event_lead_minutes: number;
}

export interface SnapshotEvent {
  id: string;
  title: string;
  kind: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  recurrenceRule: string | null;
  subject: string | null;
}

export interface SnapshotException {
  eventId: string;
  originalStartsAt: string | null;
  originalDate: string | null;
  kind: string;
  newTitle: string | null;
  newStartsAt: string | null;
  newEndsAt: string | null;
}

export interface SnapshotSession {
  id: string;
  startedAt: string;
  plannedSeconds: number;
  subject: string | null;
  pauses: { startedAt: string; endedAt: string | null }[];
}

export interface SnapshotReviews {
  subject: string;
  due: number;
  overdue: number;
  oldest: string;
}

export interface SnapshotTask {
  id: string;
  title: string;
  dueOn: string;
  priority: string;
  estimateMinutes: number | null;
  project: string | null;
}

export interface SnapshotUnblocked {
  id: string;
  title: string;
  blocker: string;
  unblockedAt: string;
}

export interface SnapshotHabit {
  id: string;
  name: string;
  scheduleKind: 'daily' | 'weekdays' | 'times_per_week';
  weekdays: number[] | null;
  timesPerWeek: number | null;
  targetValue: number | null;
  startOn: string;
  checkins: { localDate: string; value: number | null }[];
}

export interface SnapshotGoal {
  id: string;
  title: string;
  unit: string;
  dueOn: string | null;
  cycleStart: string;
  cycleEnd: string | null;
  current: number;
  target: number;
}

export interface SnapshotGoalMilestone {
  id: string;
  title: string;
  goal: string;
  achievedAt: string;
}

export interface SnapshotProjectMilestone {
  id: string;
  title: string;
  dueOn: string;
  projectId: string;
  project: string;
  openTasks: number;
}

export interface SnapshotProject {
  id: string;
  name: string;
  createdAt: string;
  lastCompletedAt: string | null;
  openTasks: number;
}

export interface SnapshotReminder {
  id: string;
  title: string;
  remindAt: string;
  taskId: string | null;
  eventId: string | null;
  habitId: string | null;
  reviewCardId: string | null;
}

export interface Snapshot {
  userId: string;
  now: string;
  timezone: string;
  weekStartsOn: number;
  today: string;
  preferences: SnapshotPreferences | null;
  events: SnapshotEvent[];
  exceptions: SnapshotException[];
  activeSessions: SnapshotSession[];
  reviewsDue: SnapshotReviews[];
  tasks: SnapshotTask[];
  unblockedTasks: SnapshotUnblocked[];
  habits: SnapshotHabit[];
  goals: SnapshotGoal[];
  goalMilestones: SnapshotGoalMilestone[];
  projectMilestones: SnapshotProjectMilestone[];
  projects: SnapshotProject[];
  weeklyReviewWeeks: string[];
  pendingRecommendations: { id: string; title: string; generatedAt: string }[];
  activitiesToday: number;
  reminders: SnapshotReminder[];
  sentToday: { kind: string; dedupeKey: string }[];
}

/** Preferências salvas → preferências completas (tipos desconhecidos são ignorados). */
export function resolvePrefs(row: SnapshotPreferences | null): NotificationPrefs {
  if (!row) return DEFAULT_PREFS;
  const kinds: NotificationPrefs['kinds'] = {};
  for (const [key, value] of Object.entries(row.kinds)) {
    if (isKnownKind(key) && typeof value === 'boolean') kinds[key] = value;
  }
  return {
    kinds,
    morningTime: shortTime(row.morning_time),
    eveningTime: shortTime(row.evening_time),
    quietStart: shortTime(row.quiet_start),
    quietEnd: shortTime(row.quiet_end),
    dailyLimit: row.daily_limit,
    eventLeadMinutes: row.event_lead_minutes,
  };
}
