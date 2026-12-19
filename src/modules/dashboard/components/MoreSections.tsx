import { CheckCircle2, Circle, FolderKanban, Repeat, Timer } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { cn } from '@/lib/cn';
import { formatDateOnly } from '@/lib/date';
import { useCheckin } from '@/modules/habits/data/habit-api';
import type { ProjectSummary } from '@/types/domain';
import type { HabitToday } from '../useTodayPlan';
import { SectionLink } from './SectionLink';

export function HabitsTodaySection({
  habits,
  today,
  canAct = false,
}: {
  habits: HabitToday[];
  today: string;
  /** Marcar daqui grava no banco: só com dados reais. */
  canAct?: boolean;
}) {
  const done = habits.filter((h) => h.done).length;
  return (
    <Card aria-labelledby="dash-habits">
      <CardHeader
        title="Hábitos de hoje"
        titleId="dash-habits"
        icon={<Repeat className="size-4" />}
        description={`${String(done)} de ${String(habits.length)} feitos${canAct ? ' · um toque marca' : ''}`}
        action={<SectionLink to="/habitos" label="Abrir hábitos" />}
      />
      <CardBody>
        <ul className="grid gap-2 sm:grid-cols-2">
          {habits.map((h) => (
            <li key={h.id}>
              {canAct && !h.needsValue ? (
                <HabitToggle habit={h} today={today} />
              ) : (
                <HabitChip habit={h} />
              )}
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

const chipClass = (done: boolean) =>
  done
    ? 'flex min-h-11 w-full items-center gap-2.5 rounded-md border border-complete/25 bg-complete-soft px-3 text-left text-body-sm'
    : 'flex min-h-11 w-full items-center gap-2.5 rounded-md border border-border bg-surface-muted/50 px-3 text-left text-body-sm';

function HabitMark({ habit }: { habit: HabitToday }) {
  return (
    <>
      {habit.done ? (
        <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-complete" />
      ) : (
        <Circle aria-hidden="true" className="size-4 shrink-0 text-fg-subtle" />
      )}
      <span className={habit.done ? 'truncate text-fg-muted' : 'truncate font-medium'}>
        {habit.name}
      </span>
    </>
  );
}

function HabitChip({ habit }: { habit: HabitToday }) {
  if (habit.needsValue && !habit.done) {
    // Hábito com valor (ex.: páginas): o número é informado na tela de hábitos.
    return (
      <Link to="/habitos" className={cn(chipClass(false), 'hover:border-primary/40')}>
        <HabitMark habit={habit} />
        <span className="ml-auto shrink-0 text-caption text-fg-subtle">registrar valor</span>
      </Link>
    );
  }
  return (
    <div className={chipClass(habit.done)}>
      <HabitMark habit={habit} />
      <span className="sr-only">{habit.done ? ': feito' : ': pendente'}</span>
    </div>
  );
}

function HabitToggle({ habit, today }: { habit: HabitToday; today: string }) {
  const { set, undo } = useCheckin();
  const pending = set.isPending || undo.isPending;
  return (
    <button
      type="button"
      aria-pressed={habit.done}
      disabled={pending}
      onClick={() => {
        if (habit.done && habit.checkinId) undo.mutate(habit.checkinId);
        else if (!habit.done)
          set.mutate({ habitId: habit.id, date: today, value: null, existing: undefined });
      }}
      className={cn(
        chipClass(habit.done),
        'cursor-pointer transition-colors hover:border-primary/40 disabled:opacity-60',
      )}
    >
      <HabitMark habit={habit} />
      <span className="sr-only">
        {habit.done ? ': feito (toque para desfazer)' : ': marcar como feito'}
      </span>
    </button>
  );
}

export function ProjectsSection({ projects }: { projects: ProjectSummary[] }) {
  return (
    <Card aria-labelledby="dash-projects">
      <CardHeader
        title="Projetos ativos"
        titleId="dash-projects"
        icon={<FolderKanban className="size-4" />}
        action={<SectionLink to="/projetos" label="Abrir projetos" />}
      />
      <CardBody>
        <ul className="flex flex-col gap-4">
          {projects.map((p) => {
            const text =
              p.tasksTotal === 0
                ? 'Sem tarefas'
                : `${String(p.tasksDone)} de ${String(p.tasksTotal)} tarefas`;
            return (
              <li key={p.id}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3">
                  <Link
                    to={`/projetos/${p.id}`}
                    className="min-w-0 truncate text-body-sm font-medium hover:underline"
                  >
                    {p.name}
                  </Link>
                  <span className="shrink-0 text-caption text-fg-subtle tabular">{text}</span>
                </div>
                <ProgressBar
                  label={`Progresso de ${p.name}`}
                  value={p.tasksDone}
                  max={Math.max(p.tasksTotal, 1)}
                  valueText={text}
                />
                {p.dueOn && (
                  <p className="mt-1 text-caption text-fg-subtle">
                    Prazo: {formatDateOnly(p.dueOn)}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </CardBody>
    </Card>
  );
}

export function ActiveSessionBanner({ label, clock }: { label: string; clock: string }) {
  return (
    <Link
      to="/estudos/cronometro"
      className="mb-4 flex items-center gap-3 rounded-lg border border-primary/40 bg-primary-soft px-4 py-3 text-body-sm text-primary-soft-fg transition-colors hover:border-primary/70"
    >
      <Timer aria-hidden="true" className="size-5 shrink-0" />
      <span className="flex-1">
        {label} · <span className="font-semibold tabular">{clock}</span>
      </span>
      <Badge tone="primary">Abrir cronômetro</Badge>
    </Link>
  );
}
