import { useId, type ComponentPropsWithRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Campos de formulário acessíveis: rótulo visível, dica e erro ligados por
 * aria-describedby, aria-invalid quando há erro e altura mínima de 44 px (toque).
 * Compatíveis com register() do React Hook Form (ref repassada como prop no React 19).
 */
const controlClass =
  'h-11 w-full rounded-md border bg-surface-muted px-3 text-body text-fg transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-fg-subtle hover:border-fg-subtle/60 focus:border-primary focus:bg-surface-raised focus:ring-3 focus:ring-primary/20 focus:outline-none disabled:cursor-not-allowed disabled:text-fg-disabled disabled:hover:border-border-strong sm:h-10 sm:text-body-sm';

interface FieldFrameProps {
  label: string;
  labelAside?: ReactNode;
  error?: string | undefined;
  hint?: ReactNode;
  inputId: string;
  hintId: string;
  errorId: string;
  children: ReactNode;
}

function FieldFrame({
  label,
  labelAside,
  error,
  hint,
  inputId,
  hintId,
  errorId,
  children,
}: FieldFrameProps) {
  const labelEl = (
    <label htmlFor={inputId} className="text-body-sm font-medium text-fg-muted">
      {label}
    </label>
  );
  return (
    <div className="flex flex-col gap-1.5">
      {labelAside ? (
        <div className="flex items-baseline justify-between gap-3">
          {labelEl}
          <span className="text-body-sm">{labelAside}</span>
        </div>
      ) : (
        labelEl
      )}
      {children}
      {hint && !error && (
        <p id={hintId} className="text-caption text-fg-subtle">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-caption font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function describedBy(error: string | undefined, hint: ReactNode, hintId: string, errorId: string) {
  if (error) return errorId;
  if (hint) return hintId;
  return undefined;
}

export interface TextFieldProps extends Omit<ComponentPropsWithRef<'input'>, 'children'> {
  label: string;
  error?: string | undefined;
  hint?: ReactNode;
  /** Ícone decorativo à esquerda, dentro do campo. */
  leading?: ReactNode;
  /** Controle à direita, dentro do campo (ex.: mostrar senha). */
  trailing?: ReactNode;
  /** Conteúdo alinhado à direita do rótulo (ex.: "Esqueci minha senha"). */
  labelAside?: ReactNode;
}

export function TextField({
  label,
  error,
  hint,
  leading,
  trailing,
  labelAside,
  id,
  className,
  ...props
}: TextFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const input = (
    <input
      id={inputId}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(error, hint, hintId, errorId)}
      className={cn(
        controlClass,
        error ? 'border-danger' : 'border-border-strong',
        leading != null && 'pl-10!',
        trailing != null && 'pr-11!',
        className,
      )}
      {...props}
    />
  );
  return (
    <FieldFrame {...{ label, labelAside, error, hint, inputId, hintId, errorId }}>
      {leading != null || trailing != null ? (
        <div className="group/field relative">
          {leading != null && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-fg-subtle transition-colors group-focus-within/field:text-primary [&_svg]:size-4"
            >
              {leading}
            </span>
          )}
          {input}
          {trailing != null && (
            <span className="absolute inset-y-0 right-1 flex items-center">{trailing}</span>
          )}
        </div>
      ) : (
        input
      )}
    </FieldFrame>
  );
}

export interface SelectFieldProps extends ComponentPropsWithRef<'select'> {
  label: string;
  error?: string | undefined;
  hint?: ReactNode;
}

export function SelectField({
  label,
  error,
  hint,
  id,
  className,
  children,
  ...props
}: SelectFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  return (
    <FieldFrame {...{ label, error, hint, inputId, hintId, errorId }}>
      <select
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(error, hint, hintId, errorId)}
        className={cn(
          controlClass,
          'pr-8',
          error ? 'border-danger' : 'border-border-strong',
          className,
        )}
        {...props}
      >
        {children}
      </select>
    </FieldFrame>
  );
}

export interface TextareaFieldProps extends Omit<ComponentPropsWithRef<'textarea'>, 'children'> {
  label: string;
  error?: string | undefined;
  hint?: ReactNode;
}

export function TextareaField({
  label,
  error,
  hint,
  id,
  className,
  rows = 3,
  ...props
}: TextareaFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  return (
    <FieldFrame {...{ label, error, hint, inputId, hintId, errorId }}>
      <textarea
        id={inputId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(error, hint, hintId, errorId)}
        className={cn(
          controlClass,
          'h-auto min-h-11 resize-y py-2.5 leading-relaxed sm:h-auto',
          error ? 'border-danger' : 'border-border-strong',
          className,
        )}
        {...props}
      />
    </FieldFrame>
  );
}

export interface CheckboxFieldProps extends Omit<
  ComponentPropsWithRef<'input'>,
  'type' | 'children'
> {
  label: ReactNode;
  hint?: ReactNode;
}

/** Caixa de seleção com rótulo clicável e área de toque de 44 px. */
export function CheckboxField({ label, hint, id, className, ...props }: CheckboxFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  return (
    <div className={cn('flex min-h-11 items-start gap-3 py-2', className)}>
      <input
        id={inputId}
        type="checkbox"
        aria-describedby={hint ? hintId : undefined}
        className="mt-0.5 size-[18px] shrink-0 rounded accent-[var(--lo-primary)]"
        {...props}
      />
      <div className="min-w-0">
        <label htmlFor={inputId} className="text-body-sm font-medium text-fg">
          {label}
        </label>
        {hint && (
          <p id={hintId} className="text-caption text-fg-subtle">
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}
