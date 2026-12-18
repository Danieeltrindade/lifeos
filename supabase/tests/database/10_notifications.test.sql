-- =============================================================================
-- 10 · Notificações: aparelhos, preferências, central de avisos e dados do motor
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create schema tests;
grant usage on schema tests to anon, authenticated, service_role;

create function tests.create_user(p_id uuid, p_email text)
returns uuid language sql as $$
  insert into auth.users (id, email, raw_user_meta_data) values (p_id, p_email, '{}') returning id;
$$;

create function tests.authenticate_as(p_user uuid)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

create function tests.as_service_role()
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
end;
$$;

create function tests.clear_authentication()
returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end;
$$;

grant execute on all functions in schema tests to anon, authenticated, service_role;

select plan(30);

select tests.create_user('aaaaaaaa-0000-4000-8000-0000000000e1', 'ana-avisos@example.test');
select tests.create_user('bbbbbbbb-0000-4000-8000-0000000000e1', 'bruno-avisos@example.test');
update public.profiles set timezone = 'America/Sao_Paulo'
 where id in ('aaaaaaaa-0000-4000-8000-0000000000e1', 'bbbbbbbb-0000-4000-8000-0000000000e1');

-- ---------------------------------------------------------------------------
-- Aparelhos
-- ---------------------------------------------------------------------------
select tests.authenticate_as('aaaaaaaa-0000-4000-8000-0000000000e1');
select lives_ok(
  $$ insert into public.push_subscriptions (endpoint, p256dh, auth, user_agent)
     values ('https://web.push.apple.com/abc',
             'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
             'tBHItJI5svbpez7KI4CCXg', 'iPhone') $$,
  'O dono registra o próprio aparelho');
select throws_ok(
  $$ insert into public.push_subscriptions (endpoint, p256dh, auth)
     values ('http://inseguro.example/x',
             'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
             'tBHItJI5svbpez7KI4CCXg') $$,
  '23514', null, 'Endereço de entrega precisa ser HTTPS');
select throws_ok(
  $$ insert into public.push_subscriptions (endpoint, p256dh, auth)
     values ('https://web.push.apple.com/abc',
             'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
             'tBHItJI5svbpez7KI4CCXg') $$,
  '23505', null, 'O mesmo aparelho não é registrado duas vezes na mesma conta');
select throws_ok(
  $$ insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
     values ('bbbbbbbb-0000-4000-8000-0000000000e1', 'https://fcm.googleapis.com/x',
             'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
             'tBHItJI5svbpez7KI4CCXg') $$,
  '42501', null, 'Ninguém registra aparelho em nome de outra conta');

select tests.authenticate_as('bbbbbbbb-0000-4000-8000-0000000000e1');
select is((select count(*) from public.push_subscriptions), 0::bigint,
  'Outra conta não vê os aparelhos da Ana');

-- ---------------------------------------------------------------------------
-- Preferências
-- ---------------------------------------------------------------------------
select tests.authenticate_as('aaaaaaaa-0000-4000-8000-0000000000e1');
select lives_ok(
  $$ insert into public.notification_preferences (kinds, morning_time, daily_limit)
     values ('{"event_soon": false}', '08:00', 4) $$,
  'O dono salva as preferências');
select throws_ok(
  $$ update public.notification_preferences set daily_limit = 50 $$,
  '23514', null, 'Limite diário fica entre 1 e 20');
select throws_ok(
  $$ update public.notification_preferences set event_lead_minutes = 7 $$,
  '23514', null, 'Antecedência do compromisso só nos valores oferecidos');
select throws_ok(
  $$ update public.notification_preferences set kinds = '[1,2]' $$,
  '23514', null, 'As escolhas por tipo são um objeto');

-- ---------------------------------------------------------------------------
-- Central de avisos
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.notifications (user_id, kind, area, title, dedupe_key)
     values ('aaaaaaaa-0000-4000-8000-0000000000e1', 'test', 'system', 'Falso', 'x') $$,
  '42501', null, 'O navegador não cria avisos');

select tests.clear_authentication();
select tests.as_service_role();
select lives_ok(
  $$ insert into public.notifications (id, user_id, kind, area, title, body, url, dedupe_key)
     values ('e0000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-0000000000e1',
             'event_soon', 'calendar', 'Calendário · em 10 min', 'Reunião', '/calendario', 'event:1') $$,
  'A função de envio (chave de serviço) cria avisos');
select throws_ok(
  $$ insert into public.notifications (user_id, kind, area, title, dedupe_key)
     values ('aaaaaaaa-0000-4000-8000-0000000000e1', 'event_soon', 'calendar', 'De novo', 'event:1') $$,
  '23505', null, 'O mesmo aviso nunca é criado duas vezes');
select throws_ok(
  $$ insert into public.notifications (user_id, kind, area, title, url, dedupe_key)
     values ('aaaaaaaa-0000-4000-8000-0000000000e1', 'test', 'system', 'Link', 'https://mal.example', 'y') $$,
  '23514', null, 'O link do aviso é sempre um caminho interno do app');
select throws_ok(
  $$ insert into public.notifications (user_id, kind, area, title, url, dedupe_key)
     values ('aaaaaaaa-0000-4000-8000-0000000000e1', 'test', 'system', 'Link', '//mal.example', 'z') $$,
  '23514', null, 'Caminho com // (outro site) é recusado');
select tests.clear_authentication();

select tests.authenticate_as('aaaaaaaa-0000-4000-8000-0000000000e1');
select is((select count(*) from public.notifications), 1::bigint, 'A Ana vê o próprio aviso');
select lives_ok(
  $$ update public.notifications set read_at = now() where id = 'e0000000-0000-4000-8000-000000000001' $$,
  'O dono marca o aviso como lido');
select throws_ok(
  $$ update public.notifications set title = 'Editado' where id = 'e0000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'O conteúdo do aviso não pode ser reescrito pelo navegador');

select tests.authenticate_as('bbbbbbbb-0000-4000-8000-0000000000e1');
select is((select count(*) from public.notifications), 0::bigint, 'Outra conta não vê os avisos da Ana');
delete from public.notifications where id = 'e0000000-0000-4000-8000-000000000001';
select tests.clear_authentication();
select is((select count(*) from public.notifications), 1::bigint, 'Outra conta não apaga os avisos da Ana');

-- ---------------------------------------------------------------------------
-- Dados do motor
-- ---------------------------------------------------------------------------
select tests.authenticate_as('aaaaaaaa-0000-4000-8000-0000000000e1');
insert into public.tasks (id, title, due_on, priority)
  values ('e0000000-0000-4000-8000-000000000010', 'Entregar capítulo 2',
          ((now() at time zone 'America/Sao_Paulo')::date + 1), 'high');
insert into public.tasks (title, due_on)
  values ('Sem urgência', ((now() at time zone 'America/Sao_Paulo')::date + 30));
insert into public.habits (id, name) values ('e0000000-0000-4000-8000-000000000020', 'Beber água');
insert into public.habit_checkins (habit_id, local_date)
  values ('e0000000-0000-4000-8000-000000000020', (now() at time zone 'America/Sao_Paulo')::date - 1);
insert into public.goals (id, title, target_value, unit)
  values ('e0000000-0000-4000-8000-000000000030', 'Ler 6 livros', 6, 'livros');
insert into public.goal_progress_entries (goal_id, amount)
  values ('e0000000-0000-4000-8000-000000000030', 4);
insert into public.calendar_events (title, starts_at, ends_at)
  values ('Reunião do projeto', now() + interval '10 minutes', now() + interval '70 minutes');
insert into public.reminders (title, remind_at, task_id)
  values ('Pagar inscrição', now() - interval '1 minute', 'e0000000-0000-4000-8000-000000000010');

select tests.authenticate_as('bbbbbbbb-0000-4000-8000-0000000000e1');
insert into public.tasks (title, due_on) values ('Tarefa do Bruno', (now() at time zone 'America/Sao_Paulo')::date);

select tests.authenticate_as('aaaaaaaa-0000-4000-8000-0000000000e1');
select throws_ok(
  $$ select public.notification_snapshot('aaaaaaaa-0000-4000-8000-0000000000e1') $$,
  '42501', null, 'O navegador não executa o snapshot do motor');
select tests.clear_authentication();

select tests.as_service_role();
create temporary table snap on commit drop as
  select public.notification_snapshot('aaaaaaaa-0000-4000-8000-0000000000e1') as s;
select tests.clear_authentication();
grant select on snap to authenticated, service_role;

select is((select s ->> 'timezone' from snap), 'America/Sao_Paulo', 'Snapshot traz o fuso do usuário');
select is((select jsonb_array_length(s -> 'tasks') from snap), 1,
  'Só as tarefas da própria conta, abertas e vencendo até amanhã');
select is((select s -> 'tasks' -> 0 ->> 'title' from snap), 'Entregar capítulo 2',
  'A tarefa certa aparece');
select is((select s -> 'habits' -> 0 ->> 'name' from snap), 'Beber água', 'Traz os hábitos ativos');
select is((select jsonb_array_length(s -> 'habits' -> 0 -> 'checkins') from snap), 1,
  'Traz as marcações dos hábitos');
select is((select (s -> 'goals' -> 0 ->> 'current')::numeric from snap), 4::numeric,
  'Progresso das metas calculado como o próprio usuário');
select is((select s -> 'events' -> 0 ->> 'title' from snap), 'Reunião do projeto', 'Traz os eventos próximos');
select is((select s -> 'reminders' -> 0 ->> 'title' from snap), 'Pagar inscrição', 'Traz lembretes vencidos');
select is((select s -> 'preferences' ->> 'daily_limit' from snap), '4', 'Traz as preferências salvas');
select is((select jsonb_array_length(s -> 'sentToday') from snap), 1, 'Traz os avisos já enviados hoje');

select * from finish();
rollback;
