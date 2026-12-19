import { Bell, BellRing, PlusSquare, Share, Smartphone } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { SelectField, TextField } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { ListSkeleton } from '@/components/ui/QueryState';
import { ErrorState } from '@/components/ui/States';
import { useToast } from '@/components/ui/toast-context';
import { cn } from '@/lib/cn';
import { useSupabase } from '@/services/supabase/supabase-context';
import {
  AREAS,
  EVENT_LEAD_OPTIONS,
  KINDS,
  isKindEnabled,
  type NotificationKind,
  type NotificationPrefs,
} from '../catalog';
import { useNotificationPrefsQuery, useSaveNotificationPrefs } from '../data/notifications-api';
import {
  PermissionDeniedError,
  currentSubscription,
  disablePush,
  enablePush,
  permissionState,
  pushAvailability,
} from '../push/device';
import { AreaIcon } from './AreaIcon';

/** Configurações › Notificações: este aparelho + o que receber e quando. */
export function NotificationsSection() {
  return (
    <Card aria-labelledby="settings-notifications" id="settings-notifications-card">
      <CardHeader
        title="Notificações"
        titleId="settings-notifications"
        icon={<Bell className="size-4" />}
        description="Avisos no celular e na central de avisos (o sino)"
      />
      <CardBody className="flex flex-col gap-6">
        <DeviceStatus />
        <PreferencesForm />
      </CardBody>
    </Card>
  );
}

// ------------------------------------------------------------------------------ este aparelho

type DeviceState = 'checking' | 'on' | 'off';

function DeviceStatus() {
  const client = useSupabase();
  const toast = useToast();
  const availability = pushAvailability();
  const [state, setState] = useState<DeviceState>(availability === 'ready' ? 'checking' : 'off');
  const [busy, setBusy] = useState(false);
  const [permission, setPermission] = useState(permissionState());

  useEffect(() => {
    if (availability !== 'ready') return;
    let active = true;
    void currentSubscription()
      .then((sub) => {
        if (active) setState(sub && permissionState() === 'granted' ? 'on' : 'off');
      })
      .catch(() => {
        if (active) setState('off');
      });
    return () => {
      active = false;
    };
  }, [availability]);

  const sendTest = async (): Promise<void> => {
    const result: { error: unknown } = await client.functions.invoke('notify', {
      body: { action: 'test' },
    });
    const error = result.error;
    if (!error) {
      toast.show({ tone: 'success', message: 'Aviso de teste enviado. Confira o celular.' });
      return;
    }
    let message = 'Não foi possível enviar o aviso de teste.';
    const context = (error as { context?: unknown }).context;
    if (context instanceof Response) {
      const body = (await context.json().catch(() => null)) as { error?: unknown } | null;
      if (typeof body?.error === 'string') message = body.error;
    }
    toast.show({ tone: 'danger', message });
  };

  const enable = async () => {
    setBusy(true);
    try {
      await enablePush(client);
      setState('on');
      setPermission(permissionState());
      await sendTest();
    } catch (error) {
      setPermission(permissionState());
      toast.show({
        tone: 'danger',
        message:
          error instanceof PermissionDeniedError
            ? 'Permissão negada. Você pode liberar nos ajustes do aparelho.'
            : error instanceof Error
              ? error.message
              : 'Não foi possível ativar os avisos.',
      });
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    try {
      await disablePush(client);
      setState('off');
      toast.show({ tone: 'success', message: 'Avisos desativados neste aparelho.' });
    } catch {
      toast.show({ tone: 'danger', message: 'Não foi possível desativar agora.' });
    } finally {
      setBusy(false);
    }
  };

  if (availability === 'ios-install') return <InstallGuide />;
  if (availability === 'unsupported') {
    return (
      <Notice tone="warning" title="Este navegador não recebe avisos">
        Use o app instalado no iPhone (iOS 16.4 ou mais recente) ou o Chrome, o Edge ou o Firefox. A
        central de avisos (o sino) continua funcionando aqui.
      </Notice>
    );
  }
  if (availability === 'not-configured') {
    return (
      <Notice tone="info" title="Envio de avisos ainda não configurado">
        Falta a chave pública dos avisos (VITE_VAPID_PUBLIC_KEY) neste site. Veja o passo a passo em
        docs/notifications.md. A central de avisos (o sino) funciona mesmo assim.
      </Notice>
    );
  }
  if (permission === 'denied') {
    return (
      <Notice tone="warning" title="Avisos bloqueados neste aparelho">
        No iPhone: Ajustes › Notificações › LifeOS › Permitir Notificações. No computador: no
        cadeado ao lado do endereço do site, permita as notificações. Depois volte aqui.
      </Notice>
    );
  }

  return (
    <section
      aria-labelledby="notif-device"
      className={cn(
        'flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between',
        state === 'on' ? 'border-border' : 'border-primary/40 bg-primary-soft',
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary text-primary-fg">
          {state === 'on' ? (
            <BellRing aria-hidden="true" className="size-5" />
          ) : (
            <Smartphone aria-hidden="true" className="size-5" />
          )}
        </span>
        <div className="min-w-0">
          <h3 id="notif-device" className="font-semibold">
            {state === 'on' ? 'Ativas neste aparelho' : 'Receber avisos neste aparelho'}
          </h3>
          <p className="text-body-sm text-fg-muted">
            {state === 'on'
              ? 'Você recebe só o que estiver ligado abaixo, respeitando o silêncio e o limite do dia.'
              : 'Compromissos, estudo, prazos e hábitos. No máximo alguns por dia, nunca de madrugada.'}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {state === 'on' ? (
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void sendTest().finally(() => {
                  setBusy(false);
                });
              }}
            >
              Enviar aviso de teste
            </Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => void disable()}>
              Desativar neste aparelho
            </Button>
          </>
        ) : (
          <Button disabled={busy || state === 'checking'} onClick={() => void enable()}>
            {busy ? 'Ativando…' : 'Ativar notificações'}
          </Button>
        )}
      </div>
    </section>
  );
}

function InstallGuide() {
  const steps = [
    { icon: Share, title: 'Toque em Compartilhar', text: 'No Safari, o ícone na barra de baixo.' },
    {
      icon: PlusSquare,
      title: 'Adicionar à Tela de Início',
      text: 'Role a lista e escolha essa opção.',
    },
    { icon: Bell, title: 'Abra pelo ícone novo', text: 'Ative os avisos aqui, no app instalado.' },
  ];
  return (
    <section aria-labelledby="notif-install" className="rounded-lg border border-border p-4">
      <h3 id="notif-install" className="font-semibold">
        Instale o LifeOS para receber avisos
      </h3>
      <p className="text-body-sm text-fg-muted">
        No iPhone, só o app instalado na Tela de Início recebe notificações (iOS 16.4 ou mais
        recente).
      </p>
      <ol className="mt-3 grid gap-2 sm:grid-cols-3">
        {steps.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="flex items-start gap-3 rounded-md bg-surface-muted p-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-md border border-border-strong">
              <Icon aria-hidden="true" className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-overline font-semibold tracking-wide text-fg-subtle uppercase">
                Passo {i + 1}
              </span>
              <span className="block text-body-sm font-semibold">{title}</span>
              <span className="block text-caption text-fg-subtle">{text}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ------------------------------------------------------------------------------ preferências

function PreferencesForm() {
  const query = useNotificationPrefsQuery();
  if (query.isPending) return <ListSkeleton rows={4} />;
  if (query.isError) {
    return (
      <ErrorState
        title="Não foi possível carregar as preferências de avisos"
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }
  return <PreferencesEditor initial={query.data} />;
}

const LIMITS = [3, 4, 5, 6, 8, 10, 15, 20];

function PreferencesEditor({ initial }: { initial: NotificationPrefs }) {
  const [prefs, setPrefs] = useState(initial);
  const save = useSaveNotificationPrefs();
  const dirty = JSON.stringify(prefs) !== JSON.stringify(initial);
  const enabledCount = KINDS.filter((k) => !k.always && isKindEnabled(prefs, k.id)).length;
  const total = KINDS.filter((k) => !k.always).length;

  const toggle = (kind: NotificationKind, on: boolean) => {
    setPrefs((p) => ({ ...p, kinds: { ...p.kinds, [kind]: on } }));
  };
  const set = <K extends keyof NotificationPrefs>(key: K, value: NotificationPrefs[K]) => {
    setPrefs((p) => ({ ...p, [key]: value }));
  };

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(prefs);
      }}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">O que avisar</h3>
        <p className="text-caption text-fg-subtle">
          {enabledCount} de {total} ligados
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {AREAS.filter((a) => a.id !== 'system').map((area) => (
          <fieldset key={area.id} className="min-w-0 rounded-lg border border-border p-3">
            <legend className="sr-only">{area.label}</legend>
            <div className="mb-1 flex items-center gap-3 px-1">
              <AreaIcon area={area.id} size="sm" />
              <div className="min-w-0">
                <p className="font-semibold">{area.label}</p>
                <p className="text-caption text-fg-subtle">{area.description}</p>
              </div>
            </div>
            <ul>
              {KINDS.filter((k) => k.area === area.id && !k.always).map((k) => (
                <li key={k.id}>
                  <Switch
                    label={k.label}
                    hint={k.when}
                    checked={isKindEnabled(prefs, k.id)}
                    onChange={(on) => {
                      toggle(k.id, on);
                    }}
                  />
                </li>
              ))}
            </ul>
          </fieldset>
        ))}
      </div>

      <section aria-labelledby="notif-when" className="flex flex-col gap-3">
        <h3 id="notif-when" className="font-semibold">
          Quando
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <TextField
            label="Avisos da manhã"
            type="time"
            required
            value={prefs.morningTime}
            onChange={(e) => {
              set('morningTime', e.target.value);
            }}
            hint="Tarefas, revisões e o resumo do dia"
          />
          <TextField
            label="Hábitos à noite"
            type="time"
            required
            value={prefs.eveningTime}
            onChange={(e) => {
              set('eveningTime', e.target.value);
            }}
            hint="Só se faltar algum hábito"
          />
          <SelectField
            label="Antecedência dos compromissos"
            value={String(prefs.eventLeadMinutes)}
            onChange={(e) => {
              set('eventLeadMinutes', Number(e.target.value));
            }}
          >
            {EVENT_LEAD_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {m === 60 ? '1 hora antes' : `${String(m)} min antes`}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Silêncio começa"
            type="time"
            required
            value={prefs.quietStart}
            onChange={(e) => {
              set('quietStart', e.target.value);
            }}
          />
          <TextField
            label="Silêncio termina"
            type="time"
            required
            value={prefs.quietEnd}
            onChange={(e) => {
              set('quietEnd', e.target.value);
            }}
            hint="Lembretes que você marcou tocam mesmo assim"
          />
          <SelectField
            label="Limite por dia"
            value={String(prefs.dailyLimit)}
            onChange={(e) => {
              set('dailyLimit', Number(e.target.value));
            }}
            hint="Lembretes e o fim do foco não contam"
          >
            {LIMITS.map((n) => (
              <option key={n} value={n}>
                {n} avisos
              </option>
            ))}
          </SelectField>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
        {dirty && (
          <Button
            variant="ghost"
            onClick={() => {
              setPrefs(initial);
            }}
          >
            Desfazer
          </Button>
        )}
        <Button type="submit" disabled={!dirty || save.isPending}>
          {save.isPending ? 'Salvando…' : 'Salvar preferências'}
        </Button>
      </div>
    </form>
  );
}

/** Interruptor acessível (checkbox nativo com role="switch"), área de toque de 44 px. */
function Switch({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md px-1 py-2 hover:bg-surface-muted"
    >
      <span className="min-w-0">
        <span className="block text-body-sm font-medium">{label}</span>
        <span className="block text-caption text-fg-subtle">{hint}</span>
      </span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={cn(
          'relative h-6 w-10 shrink-0 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2',
          checked ? 'bg-primary' : 'bg-border-strong',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 size-5 rounded-full bg-surface-raised shadow-elev-1 transition-transform',
            checked ? 'translate-x-[18px]' : 'translate-x-0.5',
          )}
        />
      </span>
    </label>
  );
}
