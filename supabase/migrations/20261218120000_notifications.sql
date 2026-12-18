-- =============================================================================
-- Notificações (avisos no celular e central de avisos do app).
--
-- 1. push_subscriptions: cada aparelho que aceitou receber avisos (Web Push). Guardamos só
--    o endereço de entrega e as chaves PÚBLICAS do aparelho — nada que permita ler a conta.
-- 2. notification_preferences: o que o usuário quer receber, horários, silêncio e limite.
--    Os padrões de cada tipo de aviso ficam no código (catálogo); aqui só as escolhas.
-- 3. notifications: a central de avisos (o "sino"). Quem cria é a função de envio, que roda
--    no servidor com a chave de serviço; o navegador só lê, marca como lido e apaga.
--    (user_id, dedupe_key) é único: o mesmo aviso nunca é enviado duas vezes.
-- 4. notification_snapshot(user, now): reúne, COMO O PRÓPRIO USUÁRIO (RLS aplicado), os
--    dados que o motor de avisos precisa. Executável apenas pela chave de serviço.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Aparelhos inscritos
-- -----------------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  endpoint text not null
    constraint push_subscriptions_endpoint_https check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  -- Chaves públicas do aparelho (base64url), exigidas para cifrar o conteúdo do aviso.
  p256dh text not null
    constraint push_subscriptions_p256dh_format check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null
    constraint push_subscriptions_auth_format check (auth ~ '^[A-Za-z0-9_-]{16,32}$'),
  user_agent text not null default ''
    constraint push_subscriptions_user_agent_length check (char_length(user_agent) <= 300),
  last_success_at timestamptz,
  failure_count integer not null default 0
    constraint push_subscriptions_failure_count_range check (failure_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_subscriptions_unique_endpoint unique (user_id, endpoint)
);

comment on table public.push_subscriptions is
  'Aparelhos que aceitaram avisos (Web Push): endereço de entrega e chaves públicas do aparelho.';


select private.secure_owned_table('public.push_subscriptions');

-- -----------------------------------------------------------------------------
-- 2. Preferências
-- -----------------------------------------------------------------------------
create table public.notification_preferences (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  -- Escolhas por tipo de aviso: {"event_soon": false, ...}. Tipos ausentes seguem o padrão
  -- do catálogo (src/modules/notifications/catalog.ts).
  kinds jsonb not null default '{}'::jsonb
    constraint notification_preferences_kinds_object check (jsonb_typeof(kinds) = 'object'),
  morning_time time not null default '07:30',
  evening_time time not null default '20:00',
  quiet_start time not null default '22:00',
  quiet_end time not null default '07:00',
  daily_limit smallint not null default 6
    constraint notification_preferences_daily_limit_range check (daily_limit between 1 and 20),
  event_lead_minutes smallint not null default 10
    constraint notification_preferences_event_lead_valid check (event_lead_minutes in (5, 10, 15, 30, 60)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.notification_preferences is
  'Quais avisos o usuário quer receber, horários da manhã e da noite, silêncio e limite diário.';

select private.secure_owned_table('public.notification_preferences');

-- -----------------------------------------------------------------------------
-- 3. Central de avisos
-- -----------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null
    constraint notifications_kind_format check (kind ~ '^[a-z_]{2,40}$'),
  area text not null
    constraint notifications_area_valid check (
      area in ('calendar', 'studies', 'tasks', 'habits', 'goals', 'projects', 'planning', 'system')
    ),
  title text not null
    constraint notifications_title_length check (char_length(btrim(title)) between 1 and 200),
  body text not null default ''
    constraint notifications_body_length check (char_length(body) <= 500),
  -- Caminho interno do app (nunca um endereço externo).
  url text not null default '/'
    constraint notifications_url_internal check (url ~ '^/[^/]' or url = '/'),
  dedupe_key text not null
    constraint notifications_dedupe_key_length check (char_length(dedupe_key) between 1 and 200),
  read_at timestamptz,
  pushed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notifications_unique_dedupe unique (user_id, dedupe_key)
);

comment on table public.notifications is
  'Central de avisos. Criados pela função de envio (chave de serviço); o dono lê, marca como lido e apaga.';

create index notifications_user_created_idx on public.notifications (user_id, created_at desc);

select private.secure_owned_table('public.notifications');

-- O navegador não cria nem reescreve avisos: só marca como lido (e apaga).
revoke insert, update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Dados para o motor de avisos
-- -----------------------------------------------------------------------------
-- INVOKER de propósito: troca o papel para "authenticated" com o usuário pedido, então
-- todas as leituras passam pelo RLS (inclusive as funções de metas já existentes). Só a
-- chave de serviço pode chamar; o navegador não executa.
create function public.notification_snapshot(p_user uuid, p_now timestamptz default now())
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_tz text;
  v_week_start integer;
  v_today date;
  v_day_start timestamptz;
  v_result jsonb;
begin
  if p_user is null then
    raise exception 'Usuário obrigatório' using errcode = '22004';
  end if;
  perform pg_catalog.set_config('request.jwt.claims',
    pg_catalog.json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform pg_catalog.set_config('request.jwt.claim.sub', p_user::text, true);
  perform pg_catalog.set_config('role', 'authenticated', true);

  select p.timezone, p.week_starts_on into v_tz, v_week_start
    from public.profiles p where p.id = p_user;
  if not found then
    return null;
  end if;
  v_today := (p_now at time zone v_tz)::date;
  v_day_start := (v_today::timestamp) at time zone v_tz;

  select pg_catalog.jsonb_build_object(
    'userId', p_user,
    'now', p_now,
    'timezone', v_tz,
    'weekStartsOn', v_week_start,
    'today', v_today,
    'preferences', (
      select pg_catalog.to_jsonb(x) - 'user_id' - 'created_at' - 'updated_at'
        from public.notification_preferences x
    ),
    'events', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', e.id, 'title', e.title, 'kind', e.kind, 'startsAt', e.starts_at,
        'endsAt', e.ends_at, 'timezone', e.timezone, 'recurrenceRule', e.recurrence_rule,
        'subject', s.name) order by e.starts_at)
        from public.calendar_events e
        left join public.subjects s on s.id = e.subject_id
       where not e.all_day
         and (e.recurrence_rule is not null
              or (e.starts_at < p_now + interval '2 days' and e.ends_at > p_now - interval '1 day'))
    ), '[]'::jsonb),
    'exceptions', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'eventId', x.event_id, 'originalStartsAt', x.original_starts_at,
        'originalDate', x.original_date, 'kind', x.kind, 'newTitle', x.new_title,
        'newStartsAt', x.new_starts_at, 'newEndsAt', x.new_ends_at))
        from public.calendar_event_exceptions x
        join public.calendar_events e on e.id = x.event_id
       where not e.all_day
    ), '[]'::jsonb),
    'activeSessions', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', f.id, 'startedAt', f.started_at, 'plannedSeconds', f.planned_seconds,
        'subject', s.name,
        'pauses', coalesce((
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'startedAt', p.started_at, 'endedAt', p.ended_at))
            from public.session_pauses p where p.session_id = f.id
        ), '[]'::jsonb)))
        from public.focus_sessions f
        left join public.subjects s on s.id = f.subject_id
       where f.status = 'active' and f.planned_seconds is not null
    ), '[]'::jsonb),
    'reviewsDue', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'subject', r.subject, 'due', r.due, 'overdue', r.overdue, 'oldest', r.oldest)
        order by r.due desc, r.subject)
        from (
          select coalesce(s.name, 'Sem matéria') as subject,
                 count(*) as due,
                 count(*) filter (where c.due_on < v_today) as overdue,
                 min(c.due_on) as oldest
            from public.review_cards c
            left join public.topics t on t.id = c.topic_id
            left join public.subjects s on s.id = t.subject_id
           where c.status = 'active' and c.due_on <= v_today
           group by 1
        ) r
    ), '[]'::jsonb),
    'tasks', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', t.id, 'title', t.title, 'dueOn', t.due_on, 'priority', t.priority,
        'estimateMinutes', t.estimate_minutes, 'project', pr.name) order by t.due_on, t.title)
        from public.tasks t
        left join public.projects pr on pr.id = t.project_id
       where t.status in ('todo', 'in_progress') and t.due_on is not null
         and t.due_on <= v_today + 1
    ), '[]'::jsonb),
    'unblockedTasks', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', u.id, 'title', u.title, 'blocker', u.blocker, 'unblockedAt', u.unblocked_at))
        from (
          select t.id, t.title,
                 (array_agg(b.title order by b.completed_at desc))[1] as blocker,
                 max(b.completed_at) as unblocked_at
            from public.tasks t
            join public.task_dependencies d on d.task_id = t.id
            join public.tasks b on b.id = d.depends_on_task_id
           where t.status in ('todo', 'in_progress')
           group by t.id, t.title
          having bool_and(b.status = 'done') and max(b.completed_at) >= p_now - interval '1 day'
        ) u
    ), '[]'::jsonb),
    'habits', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', h.id, 'name', h.name, 'scheduleKind', h.schedule_kind, 'weekdays', h.weekdays,
        'timesPerWeek', h.times_per_week, 'targetValue', h.target_value, 'startOn', h.start_on,
        'checkins', coalesce((
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'localDate', c.local_date, 'value', c.value) order by c.local_date)
            from public.habit_checkins c
           where c.habit_id = h.id and c.local_date > v_today - 400
        ), '[]'::jsonb)) order by h.name)
        from public.habits h
       where h.archived_at is null and h.status = 'active'
    ), '[]'::jsonb),
    'goals', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', g.id, 'title', g.title, 'unit', g.unit, 'dueOn', g.due_on,
        'cycleStart', p.cycle_start, 'cycleEnd', p.cycle_end,
        'current', p.current_value, 'target', p.target_value) order by g.title)
        from public.goal_progress(p_now) p
        join public.goals g on g.id = p.goal_id
    ), '[]'::jsonb),
    'goalMilestones', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', m.id, 'title', m.title, 'goal', g.title, 'achievedAt', m.achieved_at))
        from public.goal_milestones m
        join public.goals g on g.id = m.goal_id
       where m.achieved_at >= p_now - interval '1 day'
    ), '[]'::jsonb),
    'projectMilestones', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', m.id, 'title', m.title, 'dueOn', m.due_on, 'projectId', pr.id, 'project', pr.name,
        'openTasks', (select count(*) from public.tasks t
                       where t.project_id = pr.id and t.status in ('todo', 'in_progress'))))
        from public.project_milestones m
        join public.projects pr on pr.id = m.project_id
       where m.completed_at is null and m.due_on between v_today and v_today + 7
         and pr.status in ('planned', 'active')
    ), '[]'::jsonb),
    'projects', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', pr.id, 'name', pr.name, 'createdAt', pr.created_at,
        'lastCompletedAt', (select max(t.completed_at) from public.tasks t where t.project_id = pr.id),
        'openTasks', (select count(*) from public.tasks t
                       where t.project_id = pr.id and t.status in ('todo', 'in_progress'))))
        from public.projects pr
       where pr.status = 'active' and pr.archived_at is null
    ), '[]'::jsonb),
    'weeklyReviewWeeks', coalesce((
      select pg_catalog.jsonb_agg(w.week_start order by w.week_start desc)
        from public.weekly_reviews w
       where w.week_start >= v_today - 14
    ), '[]'::jsonb),
    'pendingRecommendations', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', r.id, 'title', r.title, 'generatedAt', r.generated_at) order by r.generated_at desc)
        from public.recommendations r
       where r.status = 'pending' and r.generated_at >= p_now - interval '7 days'
         and (r.expires_at is null or r.expires_at > p_now)
    ), '[]'::jsonb),
    'activitiesToday', (
      select count(*) from public.activities a
       where a.started_at >= v_day_start and a.started_at < v_day_start + interval '1 day'
    ),
    'reminders', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', r.id, 'title', r.title, 'remindAt', r.remind_at,
        'taskId', r.task_id, 'eventId', r.calendar_event_id, 'habitId', r.habit_id,
        'reviewCardId', r.review_card_id) order by r.remind_at)
        from public.reminders r
       where r.sent_at is null and r.dismissed_at is null and r.channel = 'in_app'
         and r.remind_at <= p_now and r.remind_at > p_now - interval '1 day'
    ), '[]'::jsonb),
    'sentToday', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('kind', n.kind, 'dedupeKey', n.dedupe_key))
        from public.notifications n
       where n.created_at >= v_day_start
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

comment on function public.notification_snapshot(uuid, timestamptz) is
  'Dados do motor de avisos para UM usuário, lidos com o RLS desse usuário. Só a chave de serviço executa.';

revoke all on function public.notification_snapshot(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.notification_snapshot(uuid, timestamptz) to service_role;

-- -----------------------------------------------------------------------------
-- 5. Exportação dos dados (LGPD): inclui as novas tabelas.
-- -----------------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Autenticação necessária' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'format', 'lifeos-export',
    'version', 5,
    'exportedAt', pg_catalog.now(),
    'account', jsonb_build_object('id', v_uid, 'email', (select auth.jwt()) ->> 'email'),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v_uid),
    'planningPreferences', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.planning_preferences x),
    'availabilityWindows', (select coalesce(jsonb_agg(to_jsonb(x) order by x.weekday, x.start_time), '[]') from public.availability_windows x),
    'projects', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.projects x),
    'projectMilestones', (select coalesce(jsonb_agg(to_jsonb(x) order by x.sort_order), '[]') from public.project_milestones x),
    'projectStatusHistory', (select coalesce(jsonb_agg(to_jsonb(x) order by x.changed_at), '[]') from public.project_status_history x),
    'tasks', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.tasks x),
    'taskDependencies', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.task_dependencies x),
    'subjects', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.subjects x),
    'topics', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.topics x),
    'topicMasteryEvents', (select coalesce(jsonb_agg(to_jsonb(x) order by x.recorded_at), '[]') from public.topic_mastery_events x),
    'learningNotes', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.learning_notes x),
    'focusSessions', (select coalesce(jsonb_agg(to_jsonb(x) order by x.started_at), '[]') from public.focus_sessions x),
    'sessionPauses', (select coalesce(jsonb_agg(to_jsonb(x) order by x.started_at), '[]') from public.session_pauses x),
    'sessionReflections', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.session_reflections x),
    'reviewCards', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.review_cards x),
    'reviewAttempts', (select coalesce(jsonb_agg(to_jsonb(x) order by x.reviewed_at), '[]') from public.review_attempts x),
    'reviewScheduleLog', (select coalesce(jsonb_agg(to_jsonb(x) order by x.changed_at), '[]') from public.review_schedule_log x),
    'activityCategories', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.activity_categories x),
    'activities', (select coalesce(jsonb_agg(to_jsonb(x) order by x.started_at), '[]') from public.activities x),
    'habits', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.habits x),
    'habitCheckins', (select coalesce(jsonb_agg(to_jsonb(x) order by x.local_date), '[]') from public.habit_checkins x),
    'goals', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.goals x),
    'goalProgressEntries', (select coalesce(jsonb_agg(to_jsonb(x) order by x.recorded_on), '[]') from public.goal_progress_entries x),
    'goalChanges', (select coalesce(jsonb_agg(to_jsonb(x) order by x.changed_at), '[]') from public.goal_changes x),
    'goalMilestones', (select coalesce(jsonb_agg(to_jsonb(x) order by x.sort_order), '[]') from public.goal_milestones x),
    'noteCategories', (select coalesce(jsonb_agg(to_jsonb(x) order by x.parent_id nulls first, x.position, x.created_at), '[]') from public.note_categories x),
    'notes', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.notes x),
    'calendarEvents', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.calendar_events x),
    'calendarEventExceptions', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.calendar_event_exceptions x),
    'recommendations', (select coalesce(jsonb_agg(to_jsonb(x) order by x.generated_at), '[]') from public.recommendations x),
    'reminders', (select coalesce(jsonb_agg(to_jsonb(x) order by x.remind_at), '[]') from public.reminders x),
    'weeklyReviews', (select coalesce(jsonb_agg(to_jsonb(x) order by x.week_start), '[]') from public.weekly_reviews x),
    'weeklyReviewPriorities', (select coalesce(jsonb_agg(to_jsonb(x) order by x.review_id, x.position), '[]') from public.weekly_review_priorities x),
    'notificationPreferences', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.notification_preferences x),
    -- Aparelhos: só os metadados (as chaves de cifragem do aparelho não saem na exportação).
    'pushSubscriptions', (select coalesce(jsonb_agg(to_jsonb(x) - 'p256dh' - 'auth' order by x.created_at), '[]') from public.push_subscriptions x),
    'notifications', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.notifications x)
  );
end;
$$;

revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated, service_role;
