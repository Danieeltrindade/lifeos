import { useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { useSupabase } from '@/services/supabase/supabase-context';
import {
  notificationKeys,
  useMarkNotificationsRead,
  useNotificationsQuery,
} from '../data/notifications-api';
import { setAppBadge, syncSubscription } from '../push/device';
import { areaLabel, isArea, type NotificationArea } from '../catalog';
import { AreaIcon } from './AreaIcon';

interface IncomingNotification {
  id?: string;
  area: NotificationArea;
  title: string;
  body: string;
  url: string;
}

const TOAST_MS = 8000;

/**
 * Liga o app aos avisos do aparelho:
 *  - renova a inscrição deste aparelho ao abrir (quando já autorizado);
 *  - com o app aberto, mostra o aviso recebido no topo, com o estilo da área, e atualiza o sino;
 *  - o toque no aviso do sistema traz o app para a tela certa (mensagem do service worker
 *    ou ?aviso=<id> quando o app foi aberto pelo aviso) e marca como lido;
 *  - mantém o número no ícone do app igual aos não lidos.
 */
export function NotificationsBridge() {
  const client = useSupabase();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const markRead = useMarkNotificationsRead();
  const markReadRef = useRef(markRead.mutate);
  useEffect(() => {
    markReadRef.current = markRead.mutate;
  }, [markRead.mutate]);
  const list = useNotificationsQuery();
  const [incoming, setIncoming] = useState<IncomingNotification | null>(null);

  useEffect(() => {
    void syncSubscription(client).catch(() => undefined);
  }, [client]);

  useEffect(() => {
    const unread = (list.data ?? []).filter((n) => n.read_at === null).length;
    if (list.data) setAppBadge(unread);
  }, [list.data]);

  // Aberto pelo aviso: ?aviso=<id> marca como lido e sai da URL.
  const fromNotification = params.get('aviso');
  useEffect(() => {
    if (!fromNotification) return;
    if (/^[0-9a-f-]{36}$/i.test(fromNotification)) markReadRef.current([fromNotification]);
    const next = new URLSearchParams(params);
    next.delete('aviso');
    setParams(next, { replace: true });
  }, [fromNotification, params, setParams]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent<unknown>) => {
      const data = event.data as {
        type?: string;
        path?: string;
        id?: string;
        notification?: Partial<IncomingNotification> & { area?: string };
      } | null;
      if (!data || typeof data.type !== 'string') return;
      if (data.type === 'lifeos:notification' && data.notification) {
        void queryClient.invalidateQueries({ queryKey: notificationKeys.list });
        const n = data.notification;
        setIncoming({
          ...(typeof n.id === 'string' ? { id: n.id } : {}),
          area: typeof n.area === 'string' && isArea(n.area) ? n.area : 'system',
          title: typeof n.title === 'string' ? n.title : 'LifeOS',
          body: typeof n.body === 'string' ? n.body : '',
          url: safePath(n.url),
        });
      }
      if (data.type === 'lifeos:navigate') {
        if (typeof data.id === 'string') markReadRef.current([data.id]);
        void navigate(safePath(data.path));
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', onMessage);
    };
  }, [navigate, queryClient]);

  useEffect(() => {
    if (!incoming) return;
    const timer = window.setTimeout(() => {
      setIncoming(null);
    }, TOAST_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [incoming]);

  if (!incoming) return null;
  const [areaName, ...rest] = incoming.title.split(' · ');
  const headline = rest.join(' · ') || incoming.title;
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[75] flex justify-center px-4">
      <div
        role="status"
        className="pointer-events-auto flex w-full max-w-md animate-fade-up items-center gap-3 rounded-xl border border-border-strong bg-surface-raised p-3.5 shadow-elev-3"
      >
        <AreaIcon area={incoming.area} />
        <div className="min-w-0 flex-1">
          <p className="text-overline font-semibold tracking-wide text-fg-subtle uppercase">
            {areaName ?? areaLabel(incoming.area)}
          </p>
          <p className="truncate font-semibold text-fg">{headline}</p>
          {incoming.body && (
            <p className="line-clamp-2 text-body-sm text-fg-muted">{incoming.body}</p>
          )}
        </div>
        {incoming.url !== location.pathname && (
          <button
            type="button"
            onClick={() => {
              if (incoming.id) markReadRef.current([incoming.id]);
              setIncoming(null);
              void navigate(incoming.url);
            }}
            className="shrink-0 rounded-md bg-primary px-3 py-2 text-body-sm font-semibold text-primary-fg hover:opacity-90"
          >
            Abrir
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setIncoming(null);
          }}
          className="grid size-9 shrink-0 place-items-center rounded-md text-fg-subtle hover:bg-surface-muted hover:text-fg"
        >
          <X aria-hidden="true" className="size-4" />
          <span className="sr-only">Fechar aviso</span>
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** Só caminhos internos do app (o conteúdo do aviso nunca leva para outro site). */
function safePath(value: unknown): string {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')
    ? value
    : '/';
}
