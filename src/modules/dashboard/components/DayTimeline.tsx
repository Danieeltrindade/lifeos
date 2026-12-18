import { cn } from '@/lib/cn';
import { formatDuration } from '@/lib/date';
import type { TimelineModel } from '../logic/timeline';

/** Faixa visual (decorativa: a lista ao lado tem os mesmos itens em texto). */
export function DayTimeline({ model }: { model: TimelineModel }) {
  const span = model.toHour - model.fromHour;
  const pct = (h: number) => `${(((h - model.fromHour) / span) * 100).toFixed(2)}%`;
  const labels: number[] = [];
  for (let h = Math.ceil(model.fromHour / 2) * 2; h < model.toHour; h += 2) labels.push(h);
  return (
    <div className="mb-4">
      <div aria-hidden="true">
        <div
          className="relative h-14 overflow-hidden rounded-md border border-border"
          style={{
            background:
              'repeating-linear-gradient(135deg, var(--lo-surface-muted) 0 6px, transparent 6px 12px)',
          }}
        >
          {model.blocks.map((b) => (
            <div
              key={b.id}
              title={b.title}
              className={cn(
                'absolute inset-y-1.5 flex flex-col justify-center overflow-hidden rounded-[5px] px-2 text-caption leading-tight',
                b.kind === 'study'
                  ? 'bg-primary text-primary-fg'
                  : 'border border-border-strong bg-surface-raised text-fg',
                b.past && !b.current && 'opacity-55',
              )}
              style={{ left: pct(b.from), width: `calc(${pct(b.to)} - ${pct(b.from)} - 3px)` }}
            >
              <span className="truncate font-semibold">{b.title}</span>
            </div>
          ))}
          {model.nowHour !== null && (
            <span className="absolute inset-y-0 w-0.5 bg-fg" style={{ left: pct(model.nowHour) }} />
          )}
        </div>
        <div className="relative mt-1 h-4 text-caption text-fg-subtle tabular">
          {labels.map((h) => (
            <span key={h} className="absolute -translate-x-1/2" style={{ left: pct(h) }}>
              {String(h).padStart(2, '0')}h
            </span>
          ))}
        </div>
      </div>
      <p className="mt-2 text-caption text-fg-muted">
        {model.freeMinutes > 0
          ? `${formatDuration(model.freeMinutes)} livres ${model.toHour >= 24 ? 'até a meia-noite' : `até as ${model.toHour}h`} (área listrada).`
          : 'Sem horários livres no restante do dia.'}
      </p>
    </div>
  );
}
