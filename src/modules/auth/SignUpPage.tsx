import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Check, Circle, Loader2, Mail, MailCheck, User } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { browserTimeZone } from '@/lib/date';
import { useAuth } from '@/services/auth/auth-context';
import { AuthLayout, linkClass } from './AuthLayout';
import { PasswordField } from './PasswordField';
import { PASSWORD_MIN, signUpSchema } from './schemas';

/** Regra da senha que acende conforme a pessoa digita. */
function Rule({ ok, children }: { ok: boolean; children: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${ok ? 'text-success' : 'text-fg-subtle'}`}>
      {ok ? (
        <Check aria-hidden="true" className="auth-pop size-3.5" strokeWidth={3} />
      ) : (
        <Circle aria-hidden="true" className="size-3" />
      )}
      {children}
    </span>
  );
}

export function SignUpPage() {
  const { signUp } = useAuth();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(signUpSchema),
    defaultValues: { displayName: '', email: '', password: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async ({ displayName, email, password }) => {
    setSubmitError(null);
    const result = await signUp({ displayName, email, password, timezone: browserTimeZone() });
    if (!result.ok) {
      setSubmitError(result.message);
      return;
    }
    // Sem confirmação de e-mail configurada, a sessão já existe e a rota redireciona.
    if (result.needsEmailConfirmation) setSentTo(email);
  });

  const password = useWatch({ control, name: 'password' });
  const confirm = useWatch({ control, name: 'confirmPassword' });

  if (sentTo) {
    return (
      <AuthLayout
        title="Confirme seu e-mail"
        footer={
          <Link to="/entrar" className={linkClass}>
            Voltar para entrar
          </Link>
        }
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="auth-pop grid size-12 place-items-center rounded-full bg-primary-soft text-primary">
            <MailCheck aria-hidden="true" className="size-6" />
          </span>
          <p role="status" className="text-body-sm text-fg-muted">
            Se <strong className="text-fg">{sentTo}</strong> puder ser usado, você receberá um link
            de confirmação em instantes. Abra-o <strong>neste navegador</strong> para entrar.
          </p>
          <p className="text-caption text-fg-subtle">
            Não chegou? Confira o spam. Se você já tem conta, use “Esqueci minha senha”.
          </p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Criar conta"
      description="Leva menos de um minuto. Só você enxerga o que registrar."
      footer={
        <>
          Já tem conta?{' '}
          <Link to="/entrar" className={linkClass}>
            Entrar
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
        {submitError && (
          <div className="auth-shake">
            <Notice tone="danger">{submitError}</Notice>
          </div>
        )}
        <TextField
          label="Como quer ser chamado"
          autoComplete="nickname"
          placeholder="Seu nome ou apelido"
          leading={<User />}
          className="sm:h-11!"
          error={errors.displayName?.message}
          {...register('displayName')}
        />
        <TextField
          label="E-mail"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="voce@exemplo.com"
          leading={<Mail />}
          className="sm:h-11!"
          error={errors.email?.message}
          {...register('email')}
        />
        <PasswordField
          label="Senha"
          autoComplete="new-password"
          className="sm:h-11!"
          hint={
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              <Rule
                ok={password.length >= PASSWORD_MIN}
              >{`Pelo menos ${PASSWORD_MIN} caracteres`}</Rule>
              <Rule ok={confirm.length > 0 && confirm === password}>Senhas iguais</Rule>
            </span>
          }
          error={errors.password?.message}
          {...register('password')}
        />
        <PasswordField
          label="Confirme a senha"
          autoComplete="new-password"
          className="sm:h-11!"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <Button
          type="submit"
          disabled={isSubmitting}
          className="auth-sheen mt-1 h-12! w-full disabled:bg-primary! disabled:text-primary-fg! disabled:opacity-85"
          icon={
            isSubmitting ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            ) : undefined
          }
        >
          {isSubmitting ? (
            'Criando conta…'
          ) : (
            <>
              Criar conta
              <ArrowRight aria-hidden="true" className="size-4" />
            </>
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}
