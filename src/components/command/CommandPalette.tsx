import { Search } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Dialog } from '@/components/ui/Dialog';
import { cn } from '@/lib/cn';
import { matchesSearch } from '@/lib/text';
import { CommandPaletteContext } from './command-palette-context';
import { commandItems, type CommandItem } from './command-items';

/**
 * Busca rápida de ações e telas: Ctrl/⌘ + K em qualquer tela, ou o campo "Buscar ou criar"
 * do dashboard. Só navega — cada ação abre a tela (ou o formulário) de origem.
 */
export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const show = useCallback(() => {
    setOpen(true);
  }, []);
  const api = useMemo(() => ({ open: show }), [show]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <CommandPaletteContext.Provider value={api}>
      {children}
      {open && (
        <PaletteDialog
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </CommandPaletteContext.Provider>
  );
}

function PaletteDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const all = useMemo(() => commandItems(), []);
  const results = all.filter((i) => matchesSearch(query, i.label, i.keywords));
  const current = Math.min(active, Math.max(0, results.length - 1));

  const run = (item: CommandItem | undefined) => {
    if (!item) return;
    onClose();
    void navigate(item.to);
  };

  return (
    <Dialog open onClose={onClose} title="Buscar ou criar" size="md">
      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle"
          />
          <input
            data-autofocus=""
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-label="Buscar ações e telas"
            aria-activedescendant={
              results[current] ? `${listId}-${results[current].id}` : undefined
            }
            value={query}
            placeholder="Digite: tarefa, foco, notas, análises…"
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((i) => Math.min(results.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                run(results[current]);
              }
            }}
            className="h-12 w-full rounded-lg border border-border-strong bg-surface-muted pr-3 pl-9 text-body text-fg placeholder:text-fg-subtle"
          />
        </div>
        <ul
          id={listId}
          role="listbox"
          aria-label="Resultados"
          className="flex max-h-[50vh] flex-col overflow-y-auto"
        >
          {results.length === 0 && (
            <li className="px-3 py-6 text-center text-body-sm text-fg-subtle">Nada encontrado.</li>
          )}
          {results.map((item, i) => {
            const Icon = item.icon;
            const showGroup = i === 0 || results[i - 1]?.group !== item.group;
            return (
              <li key={item.id} role="presentation">
                {showGroup && (
                  <p
                    aria-hidden="true"
                    className="px-3 pt-3 pb-1 text-overline font-semibold tracking-[0.06em] text-fg-subtle uppercase"
                  >
                    {item.group}
                  </p>
                )}
                <div
                  id={`${listId}-${item.id}`}
                  role="option"
                  aria-selected={i === current}
                  tabIndex={-1}
                  onMouseMove={() => {
                    setActive(i);
                  }}
                  onClick={() => {
                    run(item);
                  }}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 text-body-sm',
                    i === current ? 'bg-primary-soft text-primary-soft-fg' : 'text-fg',
                  )}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  <span className="flex-1">{item.label}</span>
                  <span className="text-caption text-fg-subtle">
                    {item.group === 'Criar' ? 'criar' : 'abrir'}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="text-caption text-fg-subtle">
          <kbd className="rounded border border-border px-1">↑</kbd>{' '}
          <kbd className="rounded border border-border px-1">↓</kbd> para escolher ·{' '}
          <kbd className="rounded border border-border px-1">Enter</kbd> para abrir ·{' '}
          <kbd className="rounded border border-border px-1">Esc</kbd> para fechar
        </p>
      </div>
    </Dialog>
  );
}
