import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Loader2, Mail, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { buttonClasses } from '@/components/ui/button-classes';
import { TextField } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { useAuth } from '@/services/auth/auth-context';
import { AuthLayout, linkClass } from './AuthLayout';
import { readAuthCallbackError } from './callback-error';
import { PasswordField } from './PasswordField';
import { signInSchema } from './schemas';

const REASON_NOTICE = {
  expired: { tone: 'warning', text: 'Sua sessão expirou. Entre novamente para continuar.' },
  account_deleted: { tone: 'success', text: 'Sua conta e todos os seus dados foram excluídos.' },
} as const;

/** Já aberto como app instalado na Tela de Início? Então a dica de instalação sobra. */
function isInstalledApp() {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  try {
    return standalone || window.matchMedia('(display-mode: standalone)').matches;
  } catch {
    return standalone;
  }
}

export function SignInPage() {
  const { state, signIn } = useAuth();
  const [params] = useSearchParams();
  const location = useLocation();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [installed] = useState(isInstalledApp);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(signInSchema), defaultValues: { email: '', password: '' } });

  const callbackError = readAuthCallbackError(location.search, location.hash);
  const reason =
    state.status === 'signed_out' &&
    (state.reason === 'expired' || state.reason === 'account_deleted')
      ? REASON_NOTICE[state.reason]
      : null;
  const signUpLink = `/cadastro${params.get('redirectTo') ? `?redirectTo=${encodeURIComponent(params.get('redirectTo') ?? '')}` : ''}`;

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setSubmitError(null);
    const result = await signIn(email, password);
    // Em caso de sucesso, a rota pública redireciona para o destino (ver route-guards).
    if (!result.ok) setSubmitError(result.message);
  });

  return (
    <AuthLayout
      title="Entrar"
      description="Que bom te ver de novo. Seu dia está esperando."
      showcase
      footer={
        <>
          <div className="flex items-center gap-3 text-caption text-fg-subtle">
            <span className="h-px flex-1 bg-border" />
            Ainda não tem conta?
            <span className="h-px flex-1 bg-border" />
          </div>
          <Link to={signUpLink} className={buttonClasses('secondary', 'md', 'mt-4 h-12! w-full')}>
            Criar conta grátis
          </Link>
          {!installed && (
            <div className="mt-6 flex gap-3 rounded-lg bg-primary-soft px-4 py-3 text-left text-caption text-primary-soft-fg">
              <Smartphone aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <p>
                <strong className="font-semibold">No iPhone, use como app.</strong> No Safari, toque
                em Compartilhar › Adicionar à Tela de Início para receber os avisos.
              </p>
            </div>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {params.get('confirmado') === '1' && !callbackError && (
          <Notice tone="success">E-mail confirmado. Entre com seu e-mail e senha.</Notice>
        )}
        {callbackError && <Notice tone="danger">{callbackError}</Notice>}
        {reason && <Notice tone={reason.tone}>{reason.text}</Notice>}
        {submitError && (
          <div className="auth-shake">
            <Notice tone="danger">{submitError}</Notice>
          </div>
        )}

        <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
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
            autoComplete="current-password"
            placeholder="Sua senha"
            className="sm:h-11!"
            labelAside={
              <Link to="/recuperar-senha" className={linkClass}>
                Esqueci minha senha
              </Link>
            }
            error={errors.password?.message}
            {...register('password')}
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
              'Entrando…'
            ) : (
              <>
                Entrar
                <ArrowRight aria-hidden="true" className="size-4" />
              </>
            )}
          </Button>
        </form>
      </div>
    </AuthLayout>
  );
}
