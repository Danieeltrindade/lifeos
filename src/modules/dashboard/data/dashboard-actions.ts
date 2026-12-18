/**
 * Ações feitas direto do dashboard (concluir tarefa, marcar hábito). Usam as MESMAS regras do
 * banco das telas de origem (complete_task; uma marcação por hábito e dia) e invalidam os
 * domínios afetados, então o painel e as outras telas se atualizam juntos.
 */
import { useLifeosMutation } from '@/lib/query/mutations';
import { must } from '@/services/supabase/result';
import { useSupabase } from '@/services/supabase/supabase-context';

export function useCompleteTaskById() {
  const client = useSupabase();
  return useLifeosMutation({
    affects: ['tasks'],
    success: 'Tarefa concluída.',
    mutationFn: (taskId: string) =>
      must(client.rpc('complete_task', { p_task_id: taskId, p_include_subtasks: false }).single()),
  });
}
