import { SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { CheckboxField } from '@/components/ui/Field';
import { DASHBOARD_SECTIONS } from '../logic/sections';

/** "Personalizar dashboard": escolher quais blocos aparecem (fica salvo neste navegador). */
export function CustomizeDashboard({
  hidden,
  onChange,
}: {
  hidden: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
}) {
  const [open, setOpen] = useState(false);
  const count = hidden.size;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
        className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-body-sm text-fg-muted hover:text-fg"
      >
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        Personalizar dashboard
        {count > 0 && (
          <span className="text-caption text-fg-subtle">
            · {count} {count === 1 ? 'bloco escondido' : 'blocos escondidos'}
          </span>
        )}
      </button>
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        title="Personalizar dashboard"
        description="Escolha o que aparece no seu painel. Fica salvo neste navegador; blocos sem dados continuam ocultos até terem conteúdo."
        size="sm"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                onChange(new Set());
              }}
            >
              Mostrar tudo
            </Button>
            <Button
              onClick={() => {
                setOpen(false);
              }}
            >
              Pronto
            </Button>
          </>
        }
      >
        <fieldset>
          <legend className="sr-only">Blocos do dashboard</legend>
          {DASHBOARD_SECTIONS.map((s) => (
            <CheckboxField
              key={s.id}
              label={s.label}
              checked={!hidden.has(s.id)}
              onChange={(e) => {
                const next = new Set(hidden);
                if (e.target.checked) next.delete(s.id);
                else next.add(s.id);
                onChange(next);
              }}
            />
          ))}
        </fieldset>
      </Dialog>
    </>
  );
}
