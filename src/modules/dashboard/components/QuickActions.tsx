import { ChevronDown, Plus, Search } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { CREATE_ITEMS } from '@/components/command/command-items';
import { useCommandPalette } from '@/components/command/command-palette-context';
import { cn } from '@/lib/cn';

/**
 * Ações do topo do dashboard: a busca (Ctrl/⌘ + K) e um único botão "Novo" com as criações
 * mais frequentes — em vez de vários botões lado a lado.
 */
export function QuickActions() {
  const palette = useCommandPalette();
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    <section aria-labelledby="dash-quick" className="flex flex-wrap items-center gap-2">
      <h2 id="dash-quick" className="sr-only">
        Ações rápidas
      </h2>
      <button
        type="button"
        onClick={palette.open}
        className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-border-strong/70 bg-surface/70 px-3.5 text-body-sm text-fg-subtle backdrop-blur-sm transition-colors hover:border-primary/50 hover:text-fg-muted sm:max-w-sm"
      >
        <Search aria-hidden="true" className="size-4 shrink-0" />
        <span className="flex-1 truncate text-left">Buscar ou criar…</span>
        <kbd className="hidden rounded border border-border-strong px-1.5 text-caption font-medium sm:inline">
          {isMac ? '⌘ K' : 'Ctrl K'}
        </kbd>
      </button>
      <NewMenu />
    </section>
  );
}

function NewMenu() {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const first = wrapRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
    first?.focus();
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setOpen((v) => !v);
        }}
        className="flex h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-body-sm font-semibold text-primary-fg shadow-elev-1 transition-colors hover:bg-primary-hover"
      >
        <Plus aria-hidden="true" className="size-4" />
        Novo
        <ChevronDown
          aria-hidden="true"
          className={cn('size-4 transition-transform', open && 'rotate-180')}
        />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Criar"
          onKeyDown={(e) => {
            const items = Array.from(
              wrapRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
            );
            const i = items.indexOf(document.activeElement as HTMLElement);
            if (e.key === 'Escape') {
              e.preventDefault();
              close();
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              items[(i + 1) % items.length]?.focus();
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              items[(i - 1 + items.length) % items.length]?.focus();
            } else if (e.key === 'Tab') {
              setOpen(false);
            }
          }}
          className="absolute right-0 z-30 mt-2 w-60 rounded-lg border border-border-strong bg-surface-raised p-1.5 shadow-elev-3"
        >
          {CREATE_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.id}
                role="menuitem"
                to={item.to}
                onClick={() => {
                  setOpen(false);
                }}
                className="flex min-h-11 items-center gap-2.5 rounded-md px-3 text-body-sm text-fg hover:bg-surface-muted focus-visible:bg-surface-muted"
              >
                <Icon aria-hidden="true" className="size-4 text-primary" />
                {item.label}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
