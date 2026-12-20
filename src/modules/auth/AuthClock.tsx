import { useId, useState, type CSSProperties } from 'react';

/**
 * Relógio de fundo do painel de apresentação: mostrador com marcas de minuto e hora,
 * anel de 24 h com os blocos do dia, o "agora" pulsando e três ponteiros na hora real.
 * Decorativo (aria-hidden). Cores vêm de --auth-hero-fg / --auth-hero-accent, então
 * acompanha a paleta e o modo.
 */

const C = 400;
const R_DAY = 262;

/** Blocos ilustrativos do dia (os mesmos da prévia do painel), em horas. */
const DAY_BLOCKS = [
  { from: 8, to: 10, opacity: 0.55, delay: 400 },
  { from: 13.5, to: 14.5, opacity: 0.35, delay: 700 },
  { from: 16, to: 18, opacity: 0.42, delay: 1000 },
];

function pt(r: number, deg: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
}

function arc(r: number, d0: number, d1: number) {
  const [x0, y0] = pt(r, d0);
  const [x1, y1] = pt(r, d1);
  const large = (d1 - d0) % 360 > 180 ? 1 : 0;
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

const arcLength = (r: number, degrees: number) => (2 * Math.PI * r * degrees) / 360;

const line = (alpha: number) => ({ stroke: 'currentColor', strokeOpacity: alpha });
const accent = { stroke: 'var(--auth-hero-accent)' };

const TICKS = Array.from({ length: 60 }, (_, i) => i);
const DAY_TICKS = Array.from({ length: 24 }, (_, h) => h);

export function AuthClock({ now, className }: { now: Date; className?: string }) {
  const id = useId();
  const trailId = `${id}-trail`;
  const faceId = `${id}-face`;
  // Segundos: a animação começa no segundo em que a tela abriu.
  const [secondsAtMount] = useState(() => now.getSeconds());

  const hour = now.getHours() + now.getMinutes() / 60;
  const hourDeg = (hour % 12) * 30;
  const minuteDeg = now.getMinutes() * 6;
  const [nowX, nowY] = pt(R_DAY, hour * 15);
  const [trailX, trailY] = pt(336, -24);
  const lived = arcLength(246, hour * 15);

  return (
    <svg
      viewBox="0 0 800 800"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ color: 'var(--auth-hero-fg)' }}
    >
      <defs>
        <linearGradient id={trailId} x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" style={{ stopColor: 'var(--auth-hero-accent)', stopOpacity: 0.09 }} />
          <stop offset="1" style={{ stopColor: 'var(--auth-hero-accent)', stopOpacity: 0 }} />
        </linearGradient>
        <radialGradient id={faceId} cx=".5" cy=".5" r=".5">
          <stop offset=".55" style={{ stopColor: 'var(--auth-hero-accent)', stopOpacity: 0 }} />
          <stop offset="1" style={{ stopColor: 'var(--auth-hero-accent)', stopOpacity: 0.05 }} />
        </radialGradient>
      </defs>

      {/* Mostrador e aro duplo */}
      <circle cx={C} cy={C} r="384" fill={`url(#${faceId})`} />
      <circle cx={C} cy={C} r="384" strokeWidth="1" style={line(0.1)} />
      <circle cx={C} cy={C} r="376" strokeWidth="1" style={line(0.06)} />

      {/* 60 marcas de minuto, 12 de hora */}
      {TICKS.map((i) => {
        const isHour = i % 5 === 0;
        const [x0, y0] = pt(isHour ? 340 : 360, i * 6);
        const [x1, y1] = pt(370, i * 6);
        return (
          <path
            key={i}
            d={`M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`}
            strokeWidth={isHour ? 3 : 1.2}
            strokeLinecap="round"
            style={line(isHour ? (i % 15 === 0 ? 0.3 : 0.2) : 0.12)}
          />
        );
      })}
      {(
        [
          ['12', 0],
          ['3', 90],
          ['6', 180],
          ['9', 270],
        ] as const
      ).map(([label, deg]) => {
        const [x, y] = pt(312, deg);
        return (
          <text
            key={label}
            x={x}
            y={y + 8}
            textAnchor="middle"
            fontSize="24"
            fontWeight="500"
            fill="currentColor"
            fillOpacity="0.26"
          >
            {label}
          </text>
        );
      })}

      {/* Anel do dia (24 h) */}
      <circle cx={C} cy={C} r={R_DAY} strokeWidth="12" style={line(0.07)} />
      {DAY_TICKS.map((h) => {
        const major = h % 6 === 0;
        const [x0, y0] = pt(274, h * 15);
        const [x1, y1] = pt(major ? 286 : 280, h * 15);
        return (
          <path
            key={h}
            d={`M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`}
            strokeWidth="1.2"
            strokeLinecap="round"
            style={line(major ? 0.26 : 0.16)}
          />
        );
      })}
      {[0, 6, 12, 18].map((h) => {
        const [x, y] = pt(232, h * 15);
        return (
          <text
            key={h}
            x={x}
            y={y + 4}
            textAnchor="middle"
            fontSize="11"
            className="font-mono"
            fill="currentColor"
            fillOpacity="0.22"
          >
            {h}h
          </text>
        );
      })}
      {DAY_BLOCKS.map((b) => {
        const len = arcLength(R_DAY, (b.to - b.from) * 15);
        return (
          <path
            key={b.from}
            className="auth-draw"
            d={arc(R_DAY, b.from * 15, b.to * 15)}
            strokeWidth="12"
            strokeLinecap="round"
            style={
              {
                ...accent,
                strokeOpacity: b.opacity,
                strokeDasharray: len.toFixed(0),
                '--auth-len': len.toFixed(0),
                '--auth-delay': `${b.delay}ms`,
              } as CSSProperties
            }
          />
        );
      })}
      {hour > 0.05 && (
        <path
          className="auth-draw"
          d={arc(246, 0.01, hour * 15)}
          strokeWidth="1.5"
          strokeDasharray="2 6"
          style={
            { ...accent, strokeOpacity: 0.28, '--auth-len': lived.toFixed(0) } as CSSProperties
          }
        />
      )}
      <circle
        className="auth-dot-pulse"
        cx={nowX}
        cy={nowY}
        r="7"
        style={{ fill: 'var(--auth-hero-accent)' }}
      />
      <circle cx={nowX} cy={nowY} r="5" style={{ fill: 'var(--auth-hero-accent)' }} />

      {/* Anéis internos */}
      <circle
        cx={C}
        cy={C}
        r="190"
        strokeWidth="1"
        strokeDasharray="1 9"
        strokeLinecap="round"
        style={line(0.08)}
      />
      <circle cx={C} cy={C} r="120" strokeWidth="1" style={line(0.08)} />

      {/* Ponteiros de hora e minuto (hora real, atualizada a cada minuto) */}
      <g
        className="auth-hand-step"
        style={{ transform: `rotate(${hourDeg}deg)`, transformOrigin: '400px 400px' }}
      >
        <path d="M400 428V255" strokeWidth="7" strokeLinecap="round" style={line(0.38)} />
      </g>
      <g
        className="auth-hand-step"
        style={{ transform: `rotate(${minuteDeg}deg)`, transformOrigin: '400px 400px' }}
      >
        <path d="M400 432V150" strokeWidth="4" strokeLinecap="round" style={line(0.3)} />
      </g>

      {/* Ponteiro de segundos com rastro */}
      <g style={{ transform: `rotate(${secondsAtMount * 6}deg)`, transformOrigin: '400px 400px' }}>
        <g className="auth-hand-seconds" style={{ transformOrigin: '400px 400px' }}>
          <path
            d={`M400 400L400 64A336 336 0 0 0 ${trailX.toFixed(1)} ${trailY.toFixed(1)}Z`}
            fill={`url(#${trailId})`}
          />
          <path
            d="M400 448V64"
            strokeWidth="1.6"
            strokeLinecap="round"
            style={{ ...accent, strokeOpacity: 0.8 }}
          />
          <circle cx="400" cy="448" r="5" style={{ fill: 'var(--auth-hero-accent)' }} />
        </g>
      </g>
      <circle
        cx={C}
        cy={C}
        r="11"
        strokeWidth="2.5"
        style={{ ...accent, fill: 'var(--auth-hero-bg)' }}
      />
      <circle cx={C} cy={C} r="3.5" style={{ fill: 'var(--auth-hero-accent)' }} />
    </svg>
  );
}
