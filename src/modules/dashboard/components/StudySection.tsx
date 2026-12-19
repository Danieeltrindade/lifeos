import { BookOpen } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { EmptyState } from '@/components/ui/States';
import { formatDuration } from '@/lib/date';
import type { StudySummary } from '@/types/domain';
import type { DashboardInsights } from '../useDashboardInsights';
import { SectionLink } from './SectionLink';

/**
 * Estudos: realizado (do banco, pausas descontadas) ao lado do planejado (blocos de estudo
 * de hoje no calendário). Os dois nunca se somam.
 */
export function StudySection({
  studies,
  plannedMinutesToday,
  weekSubjects,
  weekMinutes,
}: {
  studies: StudySummary;
  plannedMinutesToday: number;
  /** Por matéria NESTA semana; sem ele (demonstração, erro), cai nos últimos 7 dias. */
  weekSubjects?: DashboardInsights['weekSubjects'];
  weekMinutes?: DashboardInsights['week'];
}) {
  const hasData = plannedMinutesToday > 0 || studies.actualMinutesLast7Days > 0;
  // Um só recorte em todo o painel: a semana atual (a mesma do "Progresso da semana").
  const useWeek = weekSubjects?.status === 'ready' && weekMinutes?.status === 'ready';
  const rows = useWeek
    ? weekSubjects.value.map((s) => ({ id: s.subjectId, name: s.name, minutes: s.minutes }))
    : studies.topSubjectsLast7Days.map((s) => ({
        id: s.subjectId,
        name: s.subjectName,
        minutes: s.actualMinutes,
      }));
  const total = useWeek ? weekMinutes.value.totalMinutes : studies.actualMinutesLast7Days;
  const maxSubject = Math.max(1, ...rows.map((s) => s.minutes));

  return (
    <Card aria-labelledby="dash-studies">
      <CardHeader
        title="Estudos"
        titleId="dash-studies"
        icon={<BookOpen className="size-4" />}
        action={<SectionLink to="/estudos" label="Abrir estudos" />}
      />
      <CardBody>
        {!hasData ? (
          <EmptyState
            compact
            title="Nenhuma sessão registrada"
            description="O tempo das sessões de foco, com pausas descontadas, aparecerá aqui."
          />
        ) : (
          <div className="flex flex-col gap-5">
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-body-sm text-fg-muted">Hoje</p>
                <p className="text-caption text-fg-subtle">
                  {studies.sessionsToday} {studies.sessionsToday === 1 ? 'sessão' : 'sessões'}
                </p>
              </div>
              <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <span className="tabular text-display font-semibold tracking-tight">
                  {formatDuration(studies.actualMinutesToday)}
                </span>
                <span className="text-body-sm text-fg-subtle">
                  {plannedMinutesToday > 0
                    ? `de ${formatDuration(plannedMinutesToday)} planejados`
                    : 'sem blocos de estudo planejados hoje'}
                </span>
              </p>
              {plannedMinutesToday > 0 && (
                <ProgressBar
                  className="mt-3"
                  label="Estudo realizado em relação ao planejado hoje"
                  value={studies.actualMinutesToday}
                  max={plannedMinutesToday}
                  valueText={`${formatDuration(studies.actualMinutesToday)} de ${formatDuration(plannedMinutesToday)}`}
                />
              )}
            </div>

            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <p className="text-body-sm text-fg-muted">
                  {useWeek ? 'Nesta semana' : 'Últimos 7 dias'}
                </p>
                <p className="tabular text-body-sm font-medium">{formatDuration(total)}</p>
              </div>
              <ul className="flex flex-col gap-2.5">
                {rows.map((s) => (
                  <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1">
                    <span className="truncate text-body-sm">{s.name}</span>
                    <span className="tabular text-caption text-fg-subtle">
                      {formatDuration(s.minutes)}
                    </span>
                    <span
                      aria-hidden="true"
                      className="col-span-2 h-1 overflow-hidden rounded-full bg-surface-muted"
                    >
                      <span
                        className="block h-full rounded-full bg-primary/70"
                        style={{ width: `${(s.minutes / maxSubject) * 100}%` }}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
