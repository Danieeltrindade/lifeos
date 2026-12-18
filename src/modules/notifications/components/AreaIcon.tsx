import {
  Bell,
  BookOpen,
  CalendarDays,
  CheckSquare,
  Compass,
  FolderKanban,
  Repeat,
  Target,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { NotificationArea } from '../catalog';

const ICONS: Record<NotificationArea, LucideIcon> = {
  calendar: CalendarDays,
  studies: BookOpen,
  tasks: CheckSquare,
  habits: Repeat,
  goals: Target,
  projects: FolderKanban,
  planning: Compass,
  system: Bell,
};

/**
 * Cada área tem uma FORMA própria (não só uma cor), reconhecível em qualquer tema, até no
 * preto e branco: quadrado cheio, círculo, quadrado vazado, pílula, anel, losango, listrado
 * e tracejado. Mesmo desenho do canvas "Notificações › Estilo por área".
 */
const SHAPES: Record<NotificationArea, string> = {
  calendar: 'rounded-md bg-primary text-primary-fg',
  studies: 'rounded-full bg-primary text-primary-fg',
  tasks: 'rounded-[5px] border-2 border-primary text-primary',
  habits: 'w-11 rounded-full bg-primary text-primary-fg',
  goals: 'rounded-full border-2 border-primary text-primary',
  projects: 'rotate-45 rounded-[5px] bg-primary text-primary-fg',
  planning:
    'rounded-md border border-border-strong text-fg bg-[repeating-linear-gradient(135deg,var(--lo-surface-muted)_0_3px,transparent_3px_7px)]',
  system: 'rounded-md border-2 border-dashed border-border-strong text-fg-muted',
};

export function AreaIcon({
  area,
  size = 'md',
  className,
}: {
  area: NotificationArea;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const Icon = ICONS[area];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center',
        size === 'sm' ? 'size-8' : 'size-9',
        SHAPES[area],
        area === 'habits' && (size === 'sm' ? 'w-10' : 'w-11'),
        className,
      )}
    >
      <Icon className={cn('size-4', area === 'projects' && '-rotate-45')} />
    </span>
  );
}
