import { AlarmClock, X } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useNow } from '@/hooks/useNow';
import { addDays, localDateIn } from '@/lib/date';
import { fromLocalInput, localTimeOf, toLocalInput, zonedToUtc } from '@/lib/zoned';
import {
  useCreateReminder,
  useDeleteReminder,
  useRemindersQuery,
  type ReminderTarget,
} from '../data/notifications-api';

/**
 * "Lembrar-me": um aviso no dia e na hora escolhidos para uma tarefa ou evento. Toca mesmo no
 * horário de silêncio (foi você que marcou) e não conta no limite diário.
 */
export function RemindMe({
  target,
  title,
  timezone,
}: {
  target: ReminderTarget;
  /** Texto do aviso (o título do item). */
  title: string;
  timezone: string;
}) {
  const inputId = useId();
  const reminders = useRemindersQuery(target);
  const create = useCreateReminder();
  const remove = useDeleteReminder();
  const [value, setValue] = useState('');
  const now = useNow(30_000);
  const today = localDateIn(now, timezone);

  const presets = [
    { label: 'Em 1 hora', at: new Date(now.getTime() + 60 * 60_000) },
    { label: 'Hoje, 18:00', at: zonedToUtc(today, '18:00', timezone) },
    { label: 'Amanhã, 09:00', at: zonedToUtc(addDays(today, 1), '09:00', timezone) },
  ].filter((p) => p.at.getTime() > now.getTime() + 60_000);

  const schedule = (iso: string) => {
    create.mutate(
      { target, title, remindAt: iso },
      {
        onSuccess: () => {
          setValue('');
        },
      },
    );
  };

  const parsed = value ? fromLocalInput(value, timezone) : null;
  const valid = parsed !== null && Date.parse(parsed) > now.getTime();
  const pending = reminders.data ?? [];

  return (
    <section aria-labelledby={`${inputId}-title`} className="flex flex-col gap-3">
      <h3 id={`${inputId}-title`} className="flex items-center gap-2 font-semibold">
        <AlarmClock aria-hidden="true" className="size-4 text-primary" />
        Lembrar-me
      </h3>

      {pending.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {pending.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-body-sm"
            >
              <span>{describe(r.remind_at, timezone, today)}</span>
              <button
                type="button"
                onClick={() => {
                  remove.mutate(r.id);
                }}
                disabled={remove.isPending}
                className="grid size-9 place-items-center rounded-md text-fg-subtle hover:bg-surface-muted hover:text-fg"
              >
                <X aria-hidden="true" className="size-4" />
                <span className="sr-only">
                  Remover lembrete de {describe(r.remind_at, timezone, today)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {presets.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <Button
              key={p.label}
              variant="secondary"
              size="sm"
              disabled={create.isPending}
              onClick={() => {
                schedule(p.at.toISOString());
              }}
            >
              {p.label}
            </Button>
          ))}
        </div>
      )}

      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (parsed && valid) schedule(parsed);
        }}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <label htmlFor={inputId} className="text-body-sm font-medium">
            Outro dia e hora
          </label>
          <input
            id={inputId}
            type="datetime-local"
            value={value}
            min={toLocalInput(now.toISOString(), timezone)}
            onChange={(e) => {
              setValue(e.target.value);
            }}
            className="h-11 rounded-md border border-border-strong bg-surface px-3 text-body"
          />
        </div>
        <Button type="submit" disabled={!valid || create.isPending}>
          Criar lembrete
        </Button>
      </form>
      {value !== '' && !valid && (
        <p className="text-caption text-danger">Escolha um horário no futuro.</p>
      )}
      <p className="text-caption text-fg-subtle">
        Chega como aviso no celular (com os avisos ativos) e fica no sino do app.
      </p>
    </section>
  );
}

function describe(iso: string, timezone: string, today: string): string {
  const day = localDateIn(new Date(iso), timezone);
  const time = localTimeOf(iso, timezone);
  if (day === today) return `Hoje, ${time}`;
  if (day === addDays(today, 1)) return `Amanhã, ${time}`;
  const [, m = '1', d = '1'] = day.split('-');
  return `${d}/${m}, ${time}`;
}
