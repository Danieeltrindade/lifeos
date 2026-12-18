import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { createFakeSupabase } from '@/tests/fake-supabase';
import { renderApp } from '@/tests/render-app';

describe('Busca rápida (Ctrl/⌘ + K)', () => {
  it('abre de qualquer tela, filtra e navega com Enter', async () => {
    const user = userEvent.setup();
    renderApp('/tarefas', { supabase: createFakeSupabase() });
    await screen.findByRole('heading', { level: 1, name: /Tarefas/ });
    await user.keyboard('{Control>}k{/Control}');
    const input = await screen.findByRole('combobox', { name: 'Buscar ações e telas' });
    await user.type(input, 'analises');
    expect(screen.getByRole('option', { name: /Análises/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { level: 1, name: /Análises/ })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Buscar ou criar' })).not.toBeInTheDocument();
  });

  it('"Nova tarefa" abre o formulário direto', async () => {
    const user = userEvent.setup();
    renderApp('/', { supabase: createFakeSupabase() });
    await user.click(await screen.findByRole('button', { name: /Buscar ou criar/ }));
    await user.type(screen.getByRole('combobox'), 'nova tarefa');
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: 'Nova tarefa' })).toBeInTheDocument();
  });
});
