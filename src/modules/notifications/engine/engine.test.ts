import { describe, expect, it } from 'vitest';
import { buildTestNotification, isQuietTime, planNotifications } from './engine';
import type { Snapshot, SnapshotPreferences } from './snapshot';

/** Quinta-feira, 17/12/2026, em São Paulo (UTC−3, sem horário de verão). */
const TZ = 'America/Sao_Paulo';
const local = (date: string, time: string) => new Date(`${date}T${time}:00-03:00`).toISOString();

function snap(now: string, patch: Partial<Snapshot> = {}): Snapshot {
  return {
    userId: 'u1',
    now,
    timezone: TZ,
    weekStartsOn: 1,
    today: localDay(now),
    preferences: null,
    events: [],
    exceptions: [],
    activeSessions: [],
    reviewsDue: [],
    tasks: [],
    unblockedTasks: [],
    habits: [],
    goals: [],
    goalMilestones: [],
    projectMilestones: [],
    projects: [],
    weeklyReviewWeeks: [],
    pendingRecommendations: [],
    activitiesToday: 1,
    reminders: [],
    sentToday: [],
    ...patch,
  };
}

function localDay(iso: string): string {
  return new Date(Date.parse(iso) - 3 * 3600_000).toISOString().slice(0, 10);
}

function prefs(patch: Partial<SnapshotPreferences> = {}): SnapshotPreferences {
  return {
    kinds: {},
    morning_time: '07:30:00',
    evening_time: '20:00:00',
    quiet_start: '22:00:00',
    quiet_end: '07:00:00',
    daily_limit: 6,
    event_lead_minutes: 10,
    ...patch,
  };
}

const kinds = (list: { kind: string }[]) => list.map((n) => n.kind).sort();

describe('avisos da manhã', () => {
  const tasks = [
    {
      id: 't1',
      title: 'Entregar capítulo 2 do TCC',
      dueOn: '2026-12-16',
      priority: 'high',
      estimateMinutes: 120,
      project: 'TCC',
    },
    {
      id: 't2',
      title: 'Lista de integrais',
      dueOn: '2026-12-17',
      priority: 'medium',
      estimateMinutes: null,
      project: null,
    },
    {
      id: 't3',
      title: 'Pagar conta de luz',
      dueOn: '2026-12-17',
      priority: 'low',
      estimateMinutes: null,
      project: null,
    },
  ];
  const reviewsDue = [
    { subject: 'Cálculo II', due: 3, overdue: 1, oldest: '2026-12-15' },
    { subject: 'Banco de Dados', due: 2, overdue: 0, oldest: '2026-12-17' },
  ];

  it('tarefas e revisões saem no horário da manhã, com a área no começo do título', () => {
    const out = planNotifications(snap(local('2026-12-17', '07:35'), { tasks, reviewsDue }));
    expect(kinds(out)).toEqual(['reviews_today', 'tasks_today']);
    const t = out.find((n) => n.kind === 'tasks_today');
    expect(t?.title).toBe('Tarefas · 3 para hoje · 1 atrasada');
    expect(t?.body).toBe('Entregar capítulo 2 do TCC, Lista de integrais e mais 1.');
    expect(t?.url).toBe('/tarefas');
    expect(out.find((n) => n.kind === 'reviews_today')?.body).toBe(
      'Cálculo II (3) · Banco de Dados (2).',
    );
  });

  it('antes do horário nada sai; muito depois (fora da janela) também não', () => {
    expect(planNotifications(snap(local('2026-12-17', '07:20'), { tasks }))).toEqual([]);
    expect(planNotifications(snap(local('2026-12-17', '08:10'), { tasks }))).toEqual([]);
  });

  it('com o resumo da manhã ligado, vira um aviso só', () => {
    const out = planNotifications(
      snap(local('2026-12-17', '07:31'), {
        tasks,
        reviewsDue,
        preferences: prefs({ kinds: { morning_summary: true } }),
        events: [
          {
            id: 'e1',
            title: 'Aula de cálculo',
            kind: 'event',
            startsAt: local('2026-12-17', '08:00'),
            endsAt: local('2026-12-17', '09:30'),
            timezone: TZ,
            recurrenceRule: null,
            subject: null,
          },
        ],
      }),
    );
    expect(kinds(out)).toEqual(['morning_summary']);
    expect(out[0]?.title).toBe('Planejamento · 1 compromisso, 14 h livres');
    expect(out[0]?.body).toBe(
      'Começa com Aula de cálculo às 08:00. 3 tarefas e 5 revisões para hoje.',
    );
  });
});

describe('calendário e estudos', () => {
  const meeting = {
    id: 'e1',
    title: 'Reunião do projeto',
    kind: 'event',
    startsAt: local('2026-12-17', '14:00'),
    endsAt: local('2026-12-17', '15:00'),
    timezone: TZ,
    recurrenceRule: null,
    subject: null,
  };

  it('compromisso avisa com a antecedência escolhida', () => {
    const out = planNotifications(snap(local('2026-12-17', '13:52'), { events: [meeting] }));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      kind: 'event_soon',
      area: 'calendar',
      title: 'Calendário · em 10 min',
      body: 'Reunião do projeto, 14:00 – 15:00.',
      url: '/calendario?data=2026-12-17',
    });
    expect(planNotifications(snap(local('2026-12-17', '13:45'), { events: [meeting] }))).toEqual(
      [],
    );
    expect(planNotifications(snap(local('2026-12-17', '14:01'), { events: [meeting] }))).toEqual(
      [],
    );
  });

  it('respeita a antecedência de 30 min e eventos recorrentes', () => {
    const weekly = {
      ...meeting,
      startsAt: local('2026-12-03', '14:00'),
      endsAt: local('2026-12-03', '15:00'),
      recurrenceRule: 'FREQ=WEEKLY;BYDAY=TH',
    };
    const out = planNotifications(
      snap(local('2026-12-17', '13:31'), {
        events: [weekly],
        preferences: prefs({ event_lead_minutes: 30 }),
      }),
    );
    expect(out[0]?.title).toBe('Calendário · em 30 min');
    expect(out[0]?.dedupeKey).toBe(`event:e1:${local('2026-12-17', '14:00')}`);
  });

  it('bloco de estudo avisa no início e abre o cronômetro', () => {
    const block = {
      ...meeting,
      id: 'b1',
      kind: 'study',
      title: 'Bloco',
      subject: 'Cálculo II',
      startsAt: local('2026-12-17', '15:00'),
      endsAt: local('2026-12-17', '16:30'),
    };
    const out = planNotifications(snap(local('2026-12-17', '15:02'), { events: [block] }));
    expect(out[0]).toMatchObject({
      kind: 'study_block',
      title: 'Estudos · hora de estudar',
      body: 'Cálculo II, 15:00 – 16:30. Toque para iniciar o foco.',
      url: '/estudos/cronometro',
    });
  });

  it('fim do foco considera as pausas; sessão pausada não avisa', () => {
    const session = {
      id: 's1',
      startedAt: local('2026-12-17', '16:00'),
      plannedSeconds: 50 * 60,
      subject: 'Banco de Dados',
      pauses: [{ startedAt: local('2026-12-17', '16:10'), endedAt: local('2026-12-17', '16:15') }],
    };
    expect(
      planNotifications(snap(local('2026-12-17', '16:52'), { activeSessions: [session] })),
    ).toEqual([]);
    const out = planNotifications(
      snap(local('2026-12-17', '16:56'), { activeSessions: [session] }),
    );
    expect(out[0]?.title).toBe('Estudos · foco concluído');
    expect(out[0]?.body).toBe(
      '50 min de Banco de Dados. Hora de uma pausa e de registrar o que você estudou.',
    );
    const paused = {
      ...session,
      pauses: [{ startedAt: local('2026-12-17', '16:40'), endedAt: null }],
    };
    expect(
      planNotifications(snap(local('2026-12-17', '16:56'), { activeSessions: [paused] })),
    ).toEqual([]);
  });
});

describe('regras gerais', () => {
  const lateEvent = {
    id: 'e9',
    title: 'Live',
    kind: 'event',
    startsAt: local('2026-12-17', '23:00'),
    endsAt: local('2026-12-17', '23:30'),
    timezone: TZ,
    recurrenceRule: null,
    subject: null,
  };
  const reminder = {
    id: 'r1',
    title: 'Pagar inscrição do congresso',
    remindAt: local('2026-12-17', '22:50'),
    taskId: 't1',
    eventId: null,
    habitId: null,
    reviewCardId: null,
  };

  it('silêncio segura os avisos, mas não o lembrete que você marcou', () => {
    const out = planNotifications(
      snap(local('2026-12-17', '22:52'), { events: [lateEvent], reminders: [reminder] }),
    );
    expect(kinds(out)).toEqual(['reminder']);
    expect(out[0]).toMatchObject({
      area: 'tasks',
      title: 'Tarefas · lembrete',
      body: 'Pagar inscrição do congresso',
      url: '/tarefas?tarefa=t1',
    });
  });

  it('tipo desligado não sai', () => {
    const out = planNotifications(
      snap(local('2026-12-17', '22:52'), {
        events: [lateEvent],
        preferences: prefs({
          quiet_start: '23:59:00',
          quiet_end: '06:00:00',
          kinds: { event_soon: false },
        }),
      }),
    );
    expect(out).toEqual([]);
  });

  it('limite diário: depois de 6, só o que não conta no limite', () => {
    const sentToday = Array.from({ length: 6 }, (_, i) => ({
      kind: 'tasks_today',
      dedupeKey: `x${String(i)}`,
    }));
    const out = planNotifications(
      snap(local('2026-12-17', '21:55'), {
        events: [lateEvent],
        reminders: [{ ...reminder, remindAt: local('2026-12-17', '21:50') }],
        sentToday,
      }),
    );
    expect(kinds(out)).toEqual(['reminder']);
  });

  it('o mesmo aviso não sai duas vezes no dia', () => {
    const first = planNotifications(snap(local('2026-12-17', '22:52'), { reminders: [reminder] }));
    const again = planNotifications(
      snap(local('2026-12-17', '22:57'), {
        reminders: [reminder],
        sentToday: first.map((n) => ({ kind: n.kind, dedupeKey: n.dedupeKey })),
      }),
    );
    expect(again).toEqual([]);
  });

  it('horário de silêncio atravessa a meia-noite', () => {
    expect(isQuietTime('23:10', '22:00', '07:00')).toBe(true);
    expect(isQuietTime('06:59', '22:00', '07:00')).toBe(true);
    expect(isQuietTime('07:00', '22:00', '07:00')).toBe(false);
    expect(isQuietTime('13:00', '12:00', '14:00')).toBe(true);
    expect(isQuietTime('13:00', '08:00', '08:00')).toBe(false);
  });

  it('aviso de teste', () => {
    const t = buildTestNotification(new Date('2026-12-17T12:00:00Z'));
    expect(t.title).toBe('LifeOS · tudo certo!');
    expect(t.url).toBe('/configuracoes#settings-notifications');
  });
});

describe('hábitos, metas, projetos e planejamento', () => {
  const daily = (id: string, name: string, days: string[]) => ({
    id,
    name,
    scheduleKind: 'daily' as const,
    weekdays: null,
    timesPerWeek: null,
    targetValue: null,
    startOn: '2026-11-01',
    checkins: days.map((localDate) => ({ localDate, value: null })),
  });
  const lastDays = (n: number, until: string) =>
    Array.from({ length: n }, (_, i) =>
      new Date(Date.parse(`${until}T12:00:00Z`) - i * 86_400_000).toISOString().slice(0, 10),
    );

  it('à noite: hábitos pendentes; às 21:30: sequência em risco', () => {
    const habits = [
      daily('h1', 'Beber água', lastDays(8, '2026-12-16')),
      daily('h2', 'Alongar', []),
      daily('h3', 'Ler', ['2026-12-17']),
    ];
    const evening = planNotifications(snap(local('2026-12-17', '20:03'), { habits }));
    expect(evening.map((n) => [n.title, n.body])).toEqual([
      ['Hábitos · faltam 2 hoje', 'Beber água e Alongar. Toque para marcar.'],
    ]);
    const risk = planNotifications(
      snap(local('2026-12-17', '21:33'), {
        habits,
        preferences: prefs({ kinds: { streak_risk: true } }),
      }),
    );
    expect(risk.map((n) => n.body)).toEqual([
      '8 dias seguidos de Beber água terminam hoje se você não marcar.',
    ]);
  });

  it('marco de sequência ao completar 7 dias', () => {
    const out = planNotifications(
      snap(local('2026-12-17', '12:00'), {
        habits: [daily('h1', 'Beber água', lastDays(7, '2026-12-17'))],
      }),
    );
    expect(out.map((n) => n.title)).toEqual(['Hábitos · 7 dias seguidos']);
    expect(out[0]?.body).toBe(
      'Beber água: sua sequência chegou a 7 dias. É a sua maior até agora.',
    );
  });

  it('metas: prazo chegando, meta batida e, na segunda, a mais atrasada', () => {
    const goals = [
      {
        id: 'g1',
        title: 'Ler 6 livros',
        unit: 'livros',
        dueOn: '2026-12-24',
        cycleStart: '2026-01-01',
        cycleEnd: '2026-12-25',
        current: 4,
        target: 6,
      },
      {
        id: 'g2',
        title: 'Correr 50 km',
        unit: 'km',
        dueOn: null,
        cycleStart: '2026-12-01',
        cycleEnd: null,
        current: 52,
        target: 50,
      },
    ];
    const thursday = planNotifications(snap(local('2026-12-17', '07:31'), { goals }));
    expect(thursday.map((n) => [n.title, n.body]).sort()).toEqual([
      ['Metas · faltam 7 dias', 'Ler 6 livros: 4 de 6 livros.'],
      ['Metas · meta batida', 'Correr 50 km: 52 de 50 km.'],
    ]);
    const monday = planNotifications(
      snap(local('2026-12-21', '08:02'), {
        goals: goals.slice(0, 1),
        preferences: prefs({ kinds: { goal_off_pace: true } }),
      }),
    );
    expect(monday.map((n) => n.title)).toEqual(['Metas · fora do ritmo']);
    expect(monday[0]?.body).toMatch(
      /^Ler 6 livros: 4 de 6 livros; o ritmo ideal hoje seria 5,9\.$/,
    );
  });

  it('projeto: marco em 3 dias e projeto parado há 14 dias', () => {
    const out = planNotifications(
      snap(local('2026-12-17', '07:31'), {
        preferences: prefs({ kinds: { project_stale: true } }),
        projectMilestones: [
          {
            id: 'm1',
            title: 'Entrega parcial',
            dueOn: '2026-12-20',
            projectId: 'p1',
            project: 'TCC',
            openTasks: 2,
          },
        ],
        projects: [
          {
            id: 'p1',
            name: 'TCC',
            createdAt: '2026-10-01T12:00:00Z',
            lastCompletedAt: '2026-12-02T15:00:00Z',
            openTasks: 4,
          },
        ],
      }),
    );
    expect(out.map((n) => [n.title, n.body, n.url]).sort()).toEqual([
      [
        'Projetos · marco em 3 dias',
        'TCC: Entrega parcial. 2 tarefas abertas no projeto.',
        '/projetos/p1',
      ],
      [
        'Projetos · parado há 14 dias',
        'TCC: Nenhuma tarefa concluída desde 2 de dez.',
        '/projetos/p1',
      ],
    ]);
  });

  it('revisão semanal no domingo às 19:00, se a semana não foi revisada', () => {
    const sunday = local('2026-12-20', '19:03');
    expect(planNotifications(snap(sunday)).map((n) => n.title)).toEqual([
      'Planejamento · revisão semanal',
    ]);
    expect(planNotifications(snap(sunday, { weeklyReviewWeeks: ['2026-12-14'] }))).toEqual([]);
  });

  it('registrar o dia só se nada foi registrado', () => {
    const at = local('2026-12-17', '21:01');
    const on = prefs({ kinds: { log_day: true } });
    expect(
      planNotifications(snap(at, { preferences: on, activitiesToday: 0 })).map((n) => n.url),
    ).toEqual(['/atividades?nova=1']);
    expect(planNotifications(snap(at, { preferences: on, activitiesToday: 2 }))).toEqual([]);
  });
});
