import { Bell, BellOff, CheckCheck, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { ListSkeleton } from '@/components/ui/QueryState';
import { ErrorState } from '@/components/ui/States';
import { useUserCalendar } from '@/hooks/useUserCalendar';
import { addDays, localDateIn } from '@/lib/date';
import { localTimeOf } from '@/lib/zoned';
import { cn } from '@/lib/cn';
import {
  useClearReadNotifications,
  useMarkNotificationsRead,
  useNotificationsQuery,
  type NotificationRow,
} from '../data/notifications-api';
import { isArea } from '../catalog';
import { AreaIcon } from './AreaIcon';

/** Botão do sino com o número de avisos não lidos; abre a central de avisos. */
export function NotificationBell({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const query = useNotificationsQuery();
  const unread = (query.data ?? []).filter((n) => n.read_at === null).length;
  const label =
    unread > 0 ? `Avisos: ${String(unread)} ${unread === 1 ? 'não lido' : 'não lidos'}` : 'Avisos';
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
        aria-haspopup="dialog"
        className={cn(
          'relative grid size-11 place-items-center rounded-md text-fg-muted hover:bg-surface-muted hover:text-fg',
          className,
        )}
      >
        <Bell aria-hidden="true" className="size-5" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-danger px-1 text-[11px] leading-none font-semibold text-white"
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
        <span className="sr-only">{label}</span>
      </button>
      <NotificationCenter
        open={open}
        onClose={() => {
          setOpen(false);
        }}
      />
    </>
  );
}

export function NotificationCenter({ open, onClose }: { open: boolean; onClose: () => void }) {
  const query = useNotificationsQuery(open);
  const markRead = useMarkNotificationsRead();
  const clearRead = useClearReadNotifications();
  const navigate = useNavigate();
  const { timezone, today } = useUserCalendar();
  const items = query.data ?? [];
  const unread = items.filter((n) => n.read_at === null).length;
  const hasRead = items.some((n) => n.read_at !== null);

  const groups = [
    { label: 'Hoje', items: items.filter((n) => dayOf(n, timezone) === today) },
    {
      label: 'Ontem',
      items: items.filter((n) => dayOf(n, timezone) === addDays(today, -1)),
    },
    {
      label: 'Anteriores',
      items: items.filter((n) => dayOf(n, timezone) < addDays(today, -1)),
    },
  ].filter((g) => g.items.length > 0);

  const openItem = (n: NotificationRow) => {
    if (n.read_at === null) markRead.mutate([n.id]);
    onClose();
    void navigate(n.url);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Avisos"
      description={
        unread > 0
          ? `${String(unread)} ${unread === 1 ? 'aviso não lido' : 'avisos não lidos'} · guardados por 30 dias`
          : 'Tudo em dia · os avisos ficam guardados por 30 dias'
      }
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Link
            to="/configuracoes#settings-notifications"
            onClick={onClose}
            className="inline-flex h-10 items-center gap-2 rounded-md px-2 text-body-sm font-medium text-primary hover:underline"
          >
            <Settings2 aria-hidden="true" className="size-4" />
            Ajustar avisos
          </Link>
          <div className="flex gap-2">
            {hasRead && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  clearRead.mutate();
                }}
                disabled={clearRead.isPending}
              >
                Limpar lidos
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                markRead.mutate('all');
              }}
              disabled={unread === 0 || markRead.isPending}
              icon={<CheckCheck aria-hidden="true" className="size-4" />}
            >
              Marcar como lidos
            </Button>
          </div>
        </div>
      }
    >
      {query.isPending ? (
        <ListSkeleton rows={4} />
      ) : query.isError ? (
        <ErrorState
          title="Não foi possível carregar os avisos"
          onRetry={() => {
            void query.refetch();
          }}
        />
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <BellOff aria-hidden="true" className="size-6 text-fg-subtle" />
          <p className="font-medium">Nenhum aviso por aqui</p>
          <p className="max-w-xs text-body-sm text-fg-subtle">
            Os avisos que chegam no celular também ficam guardados aqui.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map((group) => (
            <section key={group.label} aria-label={group.label}>
              <h3 className="mb-1.5 text-overline font-semibold tracking-wide text-fg-subtle uppercase">
                {group.label}
              </h3>
              <ul className="flex flex-col gap-1.5">
                {group.items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        openItem(n);
                      }}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-surface-muted',
                        n.read_at === null
                          ? 'border-border-strong bg-surface-raised'
                          : 'border-border',
                      )}
                    >
                      <AreaIcon area={isArea(n.area) ? n.area : 'system'} size="sm" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span
                          className={cn(
                            'text-body-sm',
                            n.read_at === null ? 'font-semibold text-fg' : 'text-fg-muted',
                          )}
                        >
                          {n.title}
                        </span>
                        {n.body && (
                          <span className="line-clamp-2 text-caption text-fg-subtle">{n.body}</span>
                        )}
                        <span className="text-caption text-fg-subtle">
                          {whenLabel(n, timezone, today)}
                          {n.read_at === null && ' · não lido'}
                        </span>
                      </span>
                      {n.read_at === null && (
                        <span
                          aria-hidden="true"
                          className="size-2 shrink-0 rounded-full bg-primary"
                        />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Dialog>
  );
}

function dayOf(n: NotificationRow, timezone: string): string {
  return localDateIn(new Date(n.created_at), timezone);
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function whenLabel(n: NotificationRow, timezone: string, today: string): string {
  const day = dayOf(n, timezone);
  const time = localTimeOf(n.created_at, timezone);
  if (day === today) return time;
  if (day === addDays(today, -1)) return `ontem, ${time}`;
  const [, m = '1', d = '1'] = day.split('-');
  return `${String(Number(d))} de ${MONTHS[Number(m) - 1] ?? ''}, ${time}`;
}
