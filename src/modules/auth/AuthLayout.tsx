import { Lock } from 'lucide-react';
import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { AuthHero } from './AuthHero';

/**
 * Moldura das telas públicas (entrar, cadastro, recuperação de senha).
 * Computador: apresentação à esquerda, formulário à direita.
 * Celular: apresentação no topo e o formulário sobe como um painel.
 * `showcase` mostra a prévia do painel também no celular (usado na tela de entrar).
 */
export function AuthLayout({
  title,
  description,
  children,
  footer,
  showcase = false,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  showcase?: boolean;
}) {
  useEffect(() => {
    document.title = `${title} · LifeOS`;
  }, [title]);

  return (
    <div className="min-h-dvh overflow-x-clip bg-surface lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(440px,1fr)]">
      <AuthHero showcase={showcase} />

      <main
        id="conteudo"
        className="auth-sheet relative -mt-7 flex min-h-[60dvh] flex-col rounded-t-[28px] bg-surface px-6 pt-3 pb-6 shadow-[0_-18px_40px_-20px_rgb(0_0_0/0.45)] sm:px-10 lg:mt-0 lg:min-h-dvh lg:rounded-none lg:px-12 lg:pt-6 lg:shadow-none"
      >
        <div
          aria-hidden="true"
          className="mx-auto h-1 w-10 rounded-full bg-border-strong lg:hidden"
        />
        <div className="flex justify-end pt-3 lg:pt-0">
          <ThemeToggle compact />
        </div>

        <div className="flex flex-1 items-start justify-center pt-4 lg:items-center lg:pt-0">
          <div className="w-full max-w-[400px]">
            <div className="auth-up" style={{ '--auth-delay': '120ms' } as CSSProperties}>
              <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.03em]">
                {title}
              </h1>
              {description && <p className="mt-1.5 text-body-sm text-fg-muted">{description}</p>}
            </div>
            <div className="auth-up mt-7" style={{ '--auth-delay': '220ms' } as CSSProperties}>
              {children}
            </div>
            {footer && (
              <div
                className="auth-up mt-6 text-center text-body-sm text-fg-muted"
                style={{ '--auth-delay': '320ms' } as CSSProperties}
              >
                {footer}
              </div>
            )}
          </div>
        </div>

        <p className="mt-10 flex items-center justify-center gap-1.5 text-caption text-fg-subtle">
          <Lock aria-hidden="true" className="size-3.5" />
          Conexão segura · só você vê seus dados
        </p>
      </main>
    </div>
  );
}

export const linkClass = 'font-medium text-primary underline-offset-2 hover:underline';
