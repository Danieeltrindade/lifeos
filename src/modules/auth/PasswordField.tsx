import { Eye, EyeOff, Lock } from 'lucide-react';
import { useState } from 'react';
import { TextField, type TextFieldProps } from '@/components/ui/Field';

/** Campo de senha com cadeado e botão para mostrar/ocultar o que foi digitado. */
export function PasswordField(props: Omit<TextFieldProps, 'type' | 'leading' | 'trailing'>) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      {...props}
      type={visible ? 'text' : 'password'}
      leading={<Lock />}
      trailing={
        <button
          type="button"
          onClick={() => {
            setVisible((v) => !v);
          }}
          aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
          aria-pressed={visible}
          className="grid size-9 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-surface-muted hover:text-fg focus-visible:ring-3 focus-visible:ring-primary/25 focus-visible:outline-none"
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="size-4" />
          ) : (
            <Eye aria-hidden="true" className="size-4" />
          )}
        </button>
      }
    />
  );
}
