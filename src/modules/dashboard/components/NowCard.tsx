import { AlertTriangle, ArrowRight, Check, Play, Timer } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import {
  daysBetween,
  formatDuration,
  formatTime,
  relativeDayLabel,
  type ISODate,
} from '@/lib/date';
import type { AgendaItem, TaskSummary } from '@/types/domain';
import { useCompleteTaskById } from '../data/dashboard-actions';

const KIND_LABEL: Record<AgendaItem['kind'], string> = {
  study: 'Estudo',
  task: 'Tarefa',
  event: 'Compromisso',
  habit: 'Hábito',
};

export interface ActiveFocus {
  label: string;
  clock: string;
}

/**
 * "Agora": o que está acontecendo (ou o próximo item do dia) com a ação principal à mão, e
 * "Em seguida": as tarefas prioritárias, que podem ser concluídas daqui mesmo.
 */
export function NowCard({
  agenda,
  tasks,
  now,
  today,
  timeZone,
  focus,
  canAct,
}: {
  agenda: AgendaItem[];
  tasks: TaskSummary[];
  now: Date;
  today: ISODate;
  timeZone: string;
  /** Sessão de foco em andamento, se houver. */
  focus: ActiveFocus | null;
  /** Ações gravam no banco: só com dados reais. */
  canAct: boolean;
}) {
  const t = now.getTime();
  const timed = agenda
    .filter((a) => !a.allDay)
    .sort((a, b) => Date.parse(a.plannedStart) - Date.parse(b.plannedStart));
  const current = timed.find(
    (a) => Date.parse(a.plannedStart) <= t && t < Date.parse(a.plannedEnd),
  );
  const next = timed.find((a) => Date.parse(a.plannedStart) > t);
  const item = current ?? next ?? null;
  const open = tasks.filter((x) => x.status !== 'done' && x.status !== 'cancelled').slice(0, 2);

  let eyebrow: string;
  let title: string;
  let detail: string;
  let progress: number | null = null;
  if (focus) {
    eyebrow = 'Agora · sessão de foco';
    title = focus.label;
    detail = `${focus.clock} de foco, pausas descontadas.`;
  } else if (item) {
    const start = Date.parse(item.plannedStart);
    const end = Date.parse(item.plannedEnd);
    const span = `${formatTime(item.plannedStart, timeZone)} – ${formatTime(item.plannedEnd, timeZone)}`;
    eyebrow = `${current ? 'Agora' : 'A seguir'} · ${span} · ${KIND_LABEL[item.kind]}`;
    title = item.title;
    if (current) {
      progress = Math.min(1, Math.max(0, (t - start) / Math.max(1, end - start)));
      detail = `Começou há ${formatDuration(Math.max(1, Math.round((t - start) / 60_000)))} · termina às ${formatTime(item.plannedEnd, timeZone)}.`;
    } else {
      detail = `Começa em ${formatDuration(Math.max(1, Math.round((start - t) / 60_000)))}.`;
    }
  } else {
    eyebrow = 'Agora';
    title = timed.length > 0 ? 'Agenda de hoje concluída' : 'Nada agendado agora';
    detail = open[0]
      ? 'Bom momento para avançar na tarefa mais importante.'
      : 'Seu horário está livre.';
  }
  const isStudy = !focus && item?.kind === 'study';

  return (
    <section
      aria-labelledby="dash-now"
      className="mb-4 grid overflow-hidden rounded-xl border border-border shadow-elev-2 lg:mb-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
    >
      <div className="flex flex-col gap-3.5 bg-primary p-5 text-primary-fg sm:p-6">
        <p className="text-overline font-semibold tracking-[0.1em] uppercase opacity-90">
          {eyebrow}
        </p>
        <h2
          id="dash-now"
          className="text-title font-semibold tracking-[-0.02em] text-balance sm:text-[1.75rem] sm:leading-tight"
        >
          {title}
        </h2>
        {progress !== null && (
          <span
            role="img"
            aria-label={`${String(Math.round(progress * 100))}% do horário já passou`}
            className="block h-1.5 overflow-hidden rounded-full bg-primary-fg/25"
          >
            <span
              className="block h-full rounded-full bg-primary-fg"
              style={{ width: `${(progress * 100).toFixed(1)}%` }}
            />
          </span>
        )}
        <p className="text-body-sm opacity-90">{detail}</p>
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          {focus ? (
            <Link
              to="/estudos/cronometro"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary-fg px-4 text-body-sm font-semibold text-primary"
            >
              <Timer aria-hidden="true" className="size-4" />
              Abrir cronômetro
            </Link>
          ) : (
            <Link
              to="/estudos/cronometro"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary-fg px-4 text-body-sm font-semibold text-primary"
            >
              <Play aria-hidden="true" className="size-4 fill-current" />
              {isStudy || !item ? 'Iniciar foco' : 'Sessão de foco'}
            </Link>
          )}
          <Link
            to="/calendario"
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-primary-fg/40 px-4 text-body-sm font-medium text-primary-fg hover:bg-primary-fg/10"
          >
            Abrir calendário
          </Link>
        </div>
      </div>

      <div className="surface-card flex flex-col gap-1 p-5 sm:p-6">
        <p className="text-overline font-semibold tracking-[0.06em] text-fg-subtle uppercase">
          Em seguida
        </p>
        {open.length === 0 ? (
          <p className="py-3 text-body-sm text-fg-muted">Nenhuma tarefa prioritária em aberto.</p>
        ) : (
          <ul className="flex flex-col">
            {open.map((task) => (
              <NextTask key={task.id} task={task} today={today} canAct={canAct} />
            ))}
          </ul>
        )}
        <Link
          to="/tarefas"
          className="mt-auto inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-medium text-primary-soft-fg hover:underline"
        >
          Ver todas as tarefas
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </section>
  );
}

function NextTask({ task, today, canAct }: { task: TaskSummary; today: ISODate; canAct: boolean }) {
  const complete = useCompleteTaskById();
  const overdue = task.dueOn !== null && daysBetween(task.dueOn, today) < 0;
  return (
    <li className="flex items-center gap-2 py-1.5">
      {canAct ? (
        <button
          type="button"
          disabled={complete.isPending}
          onClick={() => {
            complete.mutate(task.id);
          }}
          aria-label={`Concluir ${task.title}`}
          className="-ml-2.5 grid size-11 shrink-0 place-items-center rounded-md text-fg-muted hover:text-primary disabled:opacity-50"
        >
          <span
            aria-hidden="true"
            className="grid size-5 place-items-center rounded-[6px] border-[1.5px] border-current"
          >
            {complete.isPending && <Check className="size-3.5" />}
          </span>
        </button>
      ) : (
        <span
          aria-hidden="true"
          className="mr-1 size-5 shrink-0 rounded-[6px] border-[1.5px] border-border-strong"
        />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body-sm font-medium">{task.title}</span>
        <span className="block truncate text-caption text-fg-subtle">
          {task.projectName ?? 'Sem projeto'}
        </span>
      </span>
      {task.dueOn && (
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-caption font-semibold',
            overdue ? 'bg-danger-soft text-danger' : 'border border-border-strong text-fg-muted',
          )}
        >
          {overdue && <AlertTriangle aria-hidden="true" className="size-3.5" />}
          <time dateTime={task.dueOn}>{relativeDayLabel(task.dueOn, today)}</time>
        </span>
      )}
    </li>
  );
}
