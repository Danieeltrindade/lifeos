import {
  BookOpen,
  CalendarPlus,
  CheckSquare,
  NotebookText,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import { MODULES } from '@/app/modules';

export interface CommandItem {
  id: string;
  label: string;
  /** Texto extra para a busca (sinônimos), não exibido. */
  keywords?: string;
  group: 'Criar' | 'Ir para';
  to: string;
  icon: LucideIcon;
}

/** Ações de criação: as mesmas do botão "Novo" do dashboard. */
export const CREATE_ITEMS: CommandItem[] = [
  {
    id: 'new-task',
    label: 'Nova tarefa',
    keywords: 'criar to-do',
    group: 'Criar',
    to: '/tarefas?nova=1',
    icon: CheckSquare,
  },
  {
    id: 'new-focus',
    label: 'Sessão de foco',
    keywords: 'cronômetro estudar timer pomodoro',
    group: 'Criar',
    to: '/estudos/cronometro',
    icon: BookOpen,
  },
  {
    id: 'new-activity',
    label: 'Registrar atividade',
    keywords: 'atividade exercício leitura',
    group: 'Criar',
    to: '/atividades?nova=1',
    icon: Timer,
  },
  {
    id: 'new-note',
    label: 'Nova nota',
    keywords: 'anotar ideia',
    group: 'Criar',
    to: '/notas/nova',
    icon: NotebookText,
  },
  {
    id: 'new-event',
    label: 'Evento no calendário',
    keywords: 'compromisso bloco agenda',
    group: 'Criar',
    to: '/calendario',
    icon: CalendarPlus,
  },
];

export function commandItems(): CommandItem[] {
  return [
    ...CREATE_ITEMS,
    ...MODULES.map((m) => ({
      id: `go-${m.id}`,
      label: m.label,
      keywords: m.summary,
      group: 'Ir para' as const,
      to: m.path,
      icon: m.icon,
    })),
  ];
}
