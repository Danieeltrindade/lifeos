/**
 * Leituras e escritas dos avisos (central, preferências e lembretes "Lembrar-me").
 * Os avisos são criados no servidor (função notify); o navegador lê, marca como lido e apaga.
 */
import { useQuery } from '@tanstack/react-query';
import { useLifeosMutation } from '@/lib/query/mutations';
import type { Json, Tables } from '@/services/supabase/database.types';
import { must, mustList, mustSucceed } from '@/services/supabase/result';
import { useSupabase } from '@/services/supabase/supabase-context';
import {
  DEFAULT_PREFS,
  isKnownKind,
  shortTime,
  type NotificationKind,
  type NotificationPrefs,
} from '../catalog';

export type NotificationRow = Tables<'notifications'>;
export type ReminderRow = Tables<'reminders'>;

export const notificationKeys = {
  list: ['notifications', 'list'] as const,
  prefs: ['notifications', 'prefs'] as const,
  reminders: (target: string) => ['notifications', 'reminders', target] as const,
};

/** Últimos avisos (a central guarda 30 dias). Atualiza sozinha a cada minuto. */
export function useNotificationsQuery(enabled = true) {
  const client = useSupabase();
  return useQuery({
    queryKey: notificationKeys.list,
    enabled,
    refetchInterval: 60_000,
    queryFn: ({ signal }) =>
      mustList(
        client
          .from('notifications')
          .select('*')
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(60)
          .abortSignal(signal),
      ),
  });
}

export function useMarkNotificationsRead() {
  const client = useSupabase();
  return useLifeosMutation({
    affects: ['notifications'],
    mutationFn: async (ids: readonly string[] | 'all') => {
      const query = client
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .is('read_at', null);
      await mustSucceed(ids === 'all' ? query : query.in('id', [...ids]));
    },
  });
}

export function useClearReadNotifications() {
  const client = useSupabase();
  return useLifeosMutation({
    affects: ['notifications'],
    success: 'Avisos lidos removidos.',
    mutationFn: async () => {
      await mustSucceed(client.from('notifications').delete().not('read_at', 'is', null));
    },
  });
}

// ------------------------------------------------------------------------------ preferências

function fromRow(row: Tables<'notification_preferences'> | null): NotificationPrefs {
  if (!row) return DEFAULT_PREFS;
  const kinds: NotificationPrefs['kinds'] = {};
  if (row.kinds && typeof row.kinds === 'object' && !Array.isArray(row.kinds)) {
    for (const [key, value] of Object.entries(row.kinds)) {
      if (isKnownKind(key) && typeof value === 'boolean') kinds[key] = value;
    }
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

export function useNotificationPrefsQuery() {
  const client = useSupabase();
  return useQuery({
    queryKey: notificationKeys.prefs,
    queryFn: async ({ signal }) => {
      const { data, error } = await client
        .from('notification_preferences')
        .select('*')
        .abortSignal(signal)
        .maybeSingle();
      if (error) throw error;
      return fromRow(data);
    },
  });
}

export function useSaveNotificationPrefs() {
  const client = useSupabase();
  return useLifeosMutation({
    affects: ['notifications'],
    success: 'Preferências de avisos salvas.',
    mutationFn: async (prefs: NotificationPrefs) => {
      const kinds: Record<string, boolean> = {};
      for (const [key, value] of Object.entries(prefs.kinds) as [NotificationKind, boolean][]) {
        kinds[key] = value;
      }
      await mustSucceed(
        client.from('notification_preferences').upsert(
          {
            kinds: kinds as Json,
            morning_time: prefs.morningTime,
            evening_time: prefs.eveningTime,
            quiet_start: prefs.quietStart,
            quiet_end: prefs.quietEnd,
            daily_limit: prefs.dailyLimit,
            event_lead_minutes: prefs.eventLeadMinutes,
          },
          { onConflict: 'user_id' },
        ),
      );
    },
  });
}

// ------------------------------------------------------------------------------ "Lembrar-me"

export type ReminderTarget =
  { kind: 'task'; id: string } | { kind: 'event'; id: string } | { kind: 'habit'; id: string };

const TARGET_COLUMN = { task: 'task_id', event: 'calendar_event_id', habit: 'habit_id' } as const;

/** Lembretes ainda não enviados de um item. */
export function useRemindersQuery(target: ReminderTarget) {
  const client = useSupabase();
  return useQuery({
    queryKey: notificationKeys.reminders(`${target.kind}:${target.id}`),
    queryFn: ({ signal }) =>
      mustList(
        client
          .from('reminders')
          .select('*')
          .eq(TARGET_COLUMN[target.kind], target.id)
          .is('sent_at', null)
          .is('dismissed_at', null)
          .order('remind_at', { ascending: true })
          .abortSignal(signal),
      ),
  });
}

export function useCreateReminder() {
  const client = useSupabase();
  return useLifeosMutation({
    affects: ['notifications'],
    success: 'Lembrete criado.',
    mutationFn: (input: { target: ReminderTarget; title: string; remindAt: string }) =>
      must(
        client
          .from('reminders')
          .insert({
            title: input.title.slice(0, 200),
            remind_at: input.remindAt,
            channel: 'in_app',
            task_id: input.target.kind === 'task' ? input.target.id : null,
            calendar_event_id: input.target.kind === 'event' ? input.target.id : null,
            habit_id: input.target.kind === 'habit' ? input.target.id : null,
          })
          .select()
          .single(),
      ),
  });
}

export function useDeleteReminder() {
  const client = useSupabase();
  return useLifeosMutation({
    affects: ['notifications'],
    success: 'Lembrete removido.',
    mutationFn: async (id: string) => {
      await mustSucceed(client.from('reminders').delete().eq('id', id));
    },
  });
}
