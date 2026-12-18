import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { createFakeSupabase } from '@/tests/fake-supabase';
import { taskRow } from '@/tests/domain-rpcs';
import { renderApp } from '@/tests/render-app';

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

describe('Central de avisos (sino)', () => {
  it('mostra os não lidos, abre o aviso na tela certa e marca como lido', async () => {
    const user = userEvent.setup();
    const supabase = createFakeSupabase();
    supabase.state.db.seed('notifications', [
      {
        id: 'n1',
        kind: 'event_soon',
        area: 'calendar',
        title: 'Calendário · em 10 min',
        body: 'Reunião do projeto, 14:00 – 15:00.',
        url: '/calendario',
        dedupe_key: 'event:1',
        created_at: minutesAgo(5),
      },
      {
        id: 'n2',
        kind: 'tasks_today',
        area: 'tasks',
        title: 'Tarefas · 3 para hoje',
        body: 'Entregar capítulo 2.',
        url: '/tarefas',
        dedupe_key: 'tasks:1',
        created_at: minutesAgo(3),
        read_at: minutesAgo(2),
      },
    ]);
    const { router } = renderApp('/', { supabase });

    const [bell] = await screen.findAllByRole('button', { name: 'Avisos: 1 não lido' });
    if (!bell) throw new Error('sem sino');
    await user.click(bell);
    const dialog = await screen.findByRole('dialog', { name: 'Avisos' });
    const today = within(dialog).getByRole('region', { name: 'Hoje' });
    expect(within(today).getByText('Calendário · em 10 min')).toBeInTheDocument();
    expect(within(dialog).getByText('Tarefas · 3 para hoje')).toBeInTheDocument();
    expect(within(dialog).getByText(/1 aviso não lido/)).toBeInTheDocument();

    await user.click(within(today).getByRole('button', { name: /Calendário · em 10 min/ }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/calendario');
    });
    await waitFor(() => {
      const row = supabase.state.db.rows('notifications').find((r) => r.id === 'n1');
      expect(row?.read_at).not.toBeNull();
    });
  });

  it('sem avisos: explica que os do celular também ficam aqui', async () => {
    const user = userEvent.setup();
    renderApp('/');
    const [bell] = await screen.findAllByRole('button', { name: 'Avisos' });
    if (!bell) throw new Error('sem sino');
    await user.click(bell);
    expect(await screen.findByText('Nenhum aviso por aqui')).toBeInTheDocument();
  });
});

describe('Configurações › Notificações', () => {
  it('liga e desliga tipos de aviso, ajusta horários e salva', async () => {
    const user = userEvent.setup();
    const supabase = createFakeSupabase();
    renderApp('/configuracoes', { supabase });
    const card = await screen.findByRole('region', { name: 'Notificações' });

    // Neste navegador de teste não há suporte a avisos: o app explica e segue funcionando.
    expect(within(card).getByText('Este navegador não recebe avisos')).toBeInTheDocument();

    const soon = await within(card).findByRole('switch', { name: /Compromisso em breve/ });
    expect(soon).toBeChecked();
    const summary = within(card).getByRole('switch', { name: /Resumo da manhã/ });
    expect(summary).not.toBeChecked();
    expect(within(card).getByText('13 de 22 ligados')).toBeInTheDocument();

    await user.click(soon);
    await user.click(summary);
    const morning = within(card).getByLabelText('Avisos da manhã');
    await user.clear(morning);
    await user.type(morning, '08:15');
    await user.selectOptions(within(card).getByLabelText('Limite por dia'), '4');
    await user.click(within(card).getByRole('button', { name: 'Salvar preferências' }));

    await waitFor(() => {
      const [row] = supabase.state.db.rows('notification_preferences');
      expect(row).toMatchObject({
        kinds: { event_soon: false, morning_summary: true },
        morning_time: '08:15',
        daily_limit: 4,
        event_lead_minutes: 10,
      });
    });
    expect(await screen.findByText('Preferências de avisos salvas.')).toBeInTheDocument();
  });
});

describe('Lembrar-me', () => {
  it('cria e remove um lembrete na tarefa', async () => {
    const user = userEvent.setup();
    const supabase = createFakeSupabase();
    const [task] = supabase.state.db.seed('tasks', [taskRow({ title: 'Pagar inscrição' })]);
    renderApp(`/tarefas?tarefa=${String(task?.id)}`, { supabase });
    const section = (await screen.findByRole('heading', { name: 'Lembrar-me' })).closest('section');
    if (!section) throw new Error('sem seção');

    await user.click(within(section).getByRole('button', { name: 'Em 1 hora' }));
    await waitFor(() => {
      expect(supabase.state.db.rows('reminders')).toHaveLength(1);
    });
    const [reminder] = supabase.state.db.rows('reminders');
    expect(reminder).toMatchObject({
      title: 'Pagar inscrição',
      task_id: task?.id,
      channel: 'in_app',
    });
    const inOneHour = Date.parse(String(reminder?.remind_at)) - Date.now();
    expect(inOneHour).toBeGreaterThan(55 * 60_000);
    expect(inOneHour).toBeLessThan(61 * 60_000);

    const remove = await within(section).findByRole('button', { name: /Remover lembrete de/ });
    await user.click(remove);
    await waitFor(() => {
      expect(supabase.state.db.rows('reminders')).toHaveLength(0);
    });
  });
});
