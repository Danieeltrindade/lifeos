import { Bell, Check, Clock3, ShieldCheck, Workflow } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { BrandMark } from '@/components/layout/Brand';
import { useNow } from '@/hooks/useNow';
import { cn } from '@/lib/cn';

/**
 * Painel de apresentação das telas públicas: uma prévia ilustrativa do painel e dos avisos.
 * Tudo aqui é decorativo (exemplo fixo, sem dados reais) — a prévia fica oculta para leitores
 * de tela; só a chamada e os três benefícios são lidos.
 */

const delay = (ms: number) => ({ '--auth-delay': `${ms}ms` }) as CSSProperties;

const DAY_START = 8;
const DAY_END = 20;

function HeroBrand() {
  return (
    <div className="flex items-center gap-2.5">
      <BrandMark className="size-8 drop-shadow-[0_6px_16px_rgb(0_0_0/0.35)]" />
      <span className="text-[1.1875rem] font-semibold tracking-[-0.02em]">
        Life<span className="text-[var(--auth-hero-accent)]">OS</span>
      </span>
    </div>
  );
}

function Banner({
  title,
  body,
  className,
  style,
}: {
  title: string;
  body: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={cn('auth-drop', className)} style={style}>
      <div className="flex gap-3 rounded-[18px] border border-white/10 bg-[rgb(30_34_36/0.78)] p-3 text-white shadow-[0_18px_40px_-12px_rgb(0_0_0/0.55)] backdrop-blur-md">
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[color-mix(in_oklab,var(--lo-primary)_55%,#0b1a1a)]">
          <Clock3 className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1 text-[12px] leading-snug">
          <div className="flex items-center justify-between gap-2 text-[10.5px] tracking-wide text-white/60 uppercase">
            <span>LifeOS</span>
            <span className="normal-case">agora</span>
          </div>
          <p className="truncate font-semibold">{title}</p>
          <p className="text-white/75">{body}</p>
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border px-2.5 py-2">
      <p className="text-[9px] font-medium tracking-[0.08em] text-fg-subtle uppercase">{label}</p>
      <p className="mt-0.5 text-[15px] font-semibold tracking-tight tabular-nums">{value}</p>
    </div>
  );
}

/** Mini painel ilustrativo: próximo compromisso, linha do dia e três números. */
function PreviewCard({ now }: { now: Date }) {
  const hour = now.getHours() + now.getMinutes() / 60;
  const nowPct =
    ((Math.min(Math.max(hour, DAY_START), DAY_END) - DAY_START) / (DAY_END - DAY_START)) * 100;
  const dateLabel = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  })
    .format(now)
    .replace(/\./g, '')
    .replace(',', ' ·')
    .toUpperCase();
  const greeting =
    now.getHours() < 12 ? 'Bom dia.' : now.getHours() < 18 ? 'Boa tarde.' : 'Boa noite.';
  const blocks = [
    { from: 8, to: 10, tone: 'bg-primary' },
    { from: 13.5, to: 14.5, tone: 'bg-[var(--lo-accent)]' },
    { from: 16, to: 18, tone: 'bg-primary/55' },
  ];

  return (
    <div className="rounded-[22px] border border-border bg-surface p-4 text-fg shadow-[0_30px_70px_-20px_rgb(0_0_0/0.55)]">
      <p className="text-[10px] font-medium tracking-[0.08em] text-fg-subtle">{dateLabel}</p>
      <p className="text-[17px] font-semibold tracking-tight">{greeting}</p>

      <div className="mt-3 rounded-xl bg-primary p-3 text-primary-fg">
        <p className="text-[9.5px] font-semibold tracking-[0.1em] uppercase opacity-80">
          A seguir · 14:00 – 15:00
        </p>
        <p className="mt-0.5 text-[14px] font-semibold">Reunião do projeto</p>
        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-current/20">
          <div className="auth-grow h-full w-[64%] rounded-full bg-current" style={delay(900)} />
        </div>
      </div>

      <p className="mt-3 text-[10.5px] text-fg-muted">
        <span className="font-semibold text-fg">Seu dia</span> · 4 h livres (listrado)
      </p>
      <div className="relative mt-1.5 h-6 overflow-hidden rounded-md bg-[repeating-linear-gradient(135deg,var(--lo-surface-muted)_0_5px,var(--lo-border)_5px_10px)]">
        {blocks.map((b, i) => (
          <span
            key={b.from}
            className={cn('auth-grow absolute inset-y-0 rounded-[4px]', b.tone)}
            style={{
              left: `${((b.from - DAY_START) / (DAY_END - DAY_START)) * 100}%`,
              width: `${((b.to - b.from) / (DAY_END - DAY_START)) * 100}%`,
              ...delay(1100 + i * 180),
            }}
          />
        ))}
        <span
          className="auth-live absolute inset-y-0 w-0.5 rounded-full bg-fg"
          style={{ left: `${nowPct}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between text-[8.5px] text-fg-subtle tabular-nums">
        {['08h', '11h', '14h', '17h', '20h'].map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>

      <div className="mt-3 hidden grid-cols-3 gap-2 lg:grid">
        <Kpi label="Tarefas" value="4/6" />
        <Kpi label="Estudo" value="1 h 10" />
        <Kpi label="Hábitos" value="2/3" />
      </div>
    </div>
  );
}

function HabitsCard() {
  const habits = [
    { name: 'Beber água', done: true },
    { name: 'Ler 20 páginas', done: true },
    { name: 'Alongar', done: false },
  ];
  return (
    <div className="rounded-[18px] border border-border bg-surface p-3.5 text-fg shadow-[0_24px_50px_-18px_rgb(0_0_0/0.55)]">
      <p className="text-[11px] text-fg-muted">
        <span className="font-semibold text-fg">Hábitos de hoje</span> · 2 de 3
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {habits.map((h) =>
          h.done ? (
            <span
              key={h.name}
              className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-fg"
            >
              <Check className="size-3" strokeWidth={3} />
              {h.name}
            </span>
          ) : (
            <span
              key={h.name}
              className="auth-ping inline-flex items-center rounded-full border border-border-strong px-2.5 py-1 text-[11px] font-medium text-fg-muted"
            >
              {h.name}
            </span>
          ),
        )}
      </div>
    </div>
  );
}

/** Anéis de relógio ao fundo, com um ponteiro girando bem devagar. */
function Rings() {
  return (
    <svg
      viewBox="0 0 600 600"
      aria-hidden="true"
      className="pointer-events-none absolute -right-48 -bottom-56 size-[640px] text-[var(--auth-hero-fg)] opacity-[0.07]"
    >
      {[120, 190, 260].map((r) => (
        <circle
          key={r}
          cx="300"
          cy="300"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      ))}
      <g className="auth-hand" style={{ transformOrigin: '300px 300px' }}>
        <line
          x1="300"
          y1="300"
          x2="300"
          y2="70"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>
      <circle cx="300" cy="300" r="6" fill="currentColor" />
    </svg>
  );
}

function ValueProp({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/[0.08] text-[var(--auth-hero-accent)] [&_svg]:size-4">
        {icon}
      </span>
      <div className="text-[13px] leading-snug">
        <p className="font-semibold">{title}</p>
        <p className="text-[var(--auth-hero-muted)]">{children}</p>
      </div>
    </li>
  );
}

export function AuthHero({ showcase }: { showcase: boolean }) {
  const now = useNow();

  return (
    <section
      aria-label="Sobre o LifeOS"
      className="auth-hero relative isolate overflow-hidden px-6 pt-8 pb-14 sm:px-10 lg:flex lg:min-h-dvh lg:flex-col lg:px-14 lg:py-9"
    >
      <Rings />

      <div className="auth-up">
        <HeroBrand />
      </div>

      <div className="mt-7 lg:mt-10">
        <p
          className="auth-up hidden text-[11px] font-semibold tracking-[0.16em] text-[var(--auth-hero-accent)] uppercase lg:block"
          style={delay(80)}
        >
          Planeje · Execute · Registre · Avalie
        </p>
        <p
          className="auth-up mt-2 text-[2rem] leading-[1.05] font-semibold tracking-[-0.035em] lg:text-[2.75rem] xl:text-[3.25rem]"
          style={delay(140)}
        >
          Seu dia inteiro,
          <br />
          <span className="text-[var(--auth-hero-accent)]">num lugar só.</span>
        </p>
        <p
          className="auth-up mt-4 hidden max-w-[30rem] text-[15px] leading-relaxed text-[var(--auth-hero-muted)] lg:block"
          style={delay(220)}
        >
          Veja o que vem agora, quanto tempo sobra e o que falta — e receba um aviso quando importa.
        </p>
      </div>

      {/* Prévia: no celular só na tela de entrar; no computador em todas. */}
      <div
        aria-hidden="true"
        className={cn(
          'relative mt-7 h-[248px] max-w-[560px] lg:mt-9 lg:block lg:h-[400px] xl:h-[420px]',
          !showcase && 'hidden',
        )}
      >
        <p
          className="auth-up absolute top-0 left-0 hidden items-center gap-2 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-[var(--auth-hero-muted)] lg:inline-flex"
          style={delay(300)}
        >
          <span className="auth-live size-1.5 rounded-full bg-[var(--auth-hero-accent)]" />
          Prévia do seu painel
        </p>

        <div
          className="auth-up absolute top-1 left-0 w-[84%] max-w-[330px] lg:top-10 lg:w-[61%] lg:max-w-[350px]"
          style={delay(320)}
        >
          <div className="auth-float">
            <PreviewCard now={now} />
          </div>
        </div>

        <Banner
          className="absolute -top-2 right-0 w-[72%] max-w-[300px] lg:top-6 lg:w-[54%]"
          style={delay(1300)}
          title="Calendário · em 10 min"
          body="Reunião do projeto, 14:00 – 15:00."
        />
        <Banner
          className="absolute top-[118px] right-0 hidden w-[54%] max-w-[300px] lg:block"
          style={delay(2300)}
          title="Estudos · foco concluído"
          body="50 min de Banco de Dados. Hora de uma pausa."
        />

        <div
          className="auth-up absolute right-0 bottom-0 hidden w-[37%] max-w-[240px] lg:block"
          style={delay(700)}
        >
          <div className="auth-float-slow">
            <HabitsCard />
          </div>
        </div>
      </div>

      <ul
        className="mt-auto hidden gap-6 pt-8 xl:grid xl:grid-cols-3"
        aria-label="O que o LifeOS faz"
      >
        <ValueProp icon={<Bell />} title="Avisos na hora certa">
          Compromissos, estudo, prazos e hábitos no celular.
        </ValueProp>
        <ValueProp icon={<Workflow />} title="Tudo conversando">
          Tarefas, estudos, hábitos e metas num painel só.
        </ValueProp>
        <ValueProp icon={<ShieldCheck />} title="Seus dados são seus">
          Só a sua conta enxerga o que você registra.
        </ValueProp>
      </ul>
    </section>
  );
}
