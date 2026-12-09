-- FitnessHub · pruebas de seguridad RLS
-- Ejecutar en el SQL Editor de Supabase. Crea usuarios ficticios, simula cada rol
-- con request.jwt.claims y deshace todo al final (ROLLBACK). Todas las filas deben dar ok = true.

begin;
create temp table r(n serial, test text, ok boolean);
create temp table v(code text);
grant all on r, v to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.local','{"role":"trainer","full_name":"T1"}'),
 ('00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t2@test.local','{"role":"trainer","full_name":"T2"}'),
 ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','c1@test.local','{"role":"client","full_name":"C1"}'),
 ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-000000000000','authenticated','authenticated','c2@test.local','{"role":"admin","full_name":"C2"}');
insert into r(test, ok) select 'trigger crea perfiles y fuerza rol valido', (select count(*) from public.profiles where id::text like '00000000-0000-0000-0000-0000000000%') = 4 and (select role from public.profiles where full_name='C2')='client';

-- T1 genera un código de invitación
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
insert into public.invite_codes(trainer_id) values ('00000000-0000-0000-0000-0000000000a1');
reset role;
insert into v select code from public.invite_codes where trainer_id='00000000-0000-0000-0000-0000000000a1';

-- C1 canjea el código
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
insert into r(test,ok) select 'cliente NO ve invitaciones ajenas', (select count(*) from public.invite_codes)=0;
do $$ begin
  begin insert into public.invite_codes(trainer_id) values ('00000000-0000-0000-0000-0000000000c1'); insert into r(test,ok) values ('cliente NO puede crear invitacion', false);
  exception when others then insert into r(test,ok) values ('cliente NO puede crear invitacion', true); end;
end $$;
select public.redeem_invite((select code from v));
do $$ begin
  begin perform public.redeem_invite((select code from v)); insert into r(test,ok) values ('codigo usado no se reutiliza', false);
  exception when others then insert into r(test,ok) values ('codigo usado no se reutiliza', true); end;
end $$;
reset role;
insert into r(test,ok) select 'codigo canjeado crea vinculo', exists(select 1 from public.trainer_clients where client_id='00000000-0000-0000-0000-0000000000c1' and status='active');

-- C1 registra datos e intenta acciones no permitidas
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
insert into public.body_measurements(client_id, weight_kg) values ('00000000-0000-0000-0000-0000000000c1', 70);
insert into public.workout_sessions(id, client_id, routine_name) values ('00000000-0000-0000-0000-00000000e001','00000000-0000-0000-0000-0000000000c1','Libre');
insert into public.session_sets(session_id, exercise_name, set_number, reps, weight_kg) values ('00000000-0000-0000-0000-00000000e001','X',1,10,50);
do $$ begin
  begin update public.profiles set role='trainer' where id='00000000-0000-0000-0000-0000000000c1'; insert into r(test,ok) values ('cliente NO puede cambiar su rol', false);
  exception when others then insert into r(test,ok) values ('cliente NO puede cambiar su rol', true); end;
  begin insert into public.body_measurements(client_id, weight_kg) values ('00000000-0000-0000-0000-0000000000c2', 70); insert into r(test,ok) values ('cliente NO puede escribir medidas ajenas', false);
  exception when others then insert into r(test,ok) values ('cliente NO puede escribir medidas ajenas', true); end;
end $$;
reset role;

-- T1 consulta y planifica
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
insert into r(test,ok) select 'entrenador vinculado ve medidas y series del cliente', (select count(*) from public.body_measurements)=1 and (select count(*) from public.session_sets)=1;
insert into r(test,ok) select 'entrenador ve perfil del cliente', (select count(*) from public.profiles)=2;
insert into public.routines(id, trainer_id, client_id, name) values ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','R1');
insert into public.routines(id, trainer_id, name) values ('00000000-0000-0000-0000-00000000f002','00000000-0000-0000-0000-0000000000a1','Plantilla');
insert into public.routine_days(id, routine_id, name, weekday) values ('00000000-0000-0000-0000-00000000f101', '00000000-0000-0000-0000-00000000f001', 'Día A', 1);
insert into public.routine_exercises(routine_id, day_id, exercise_id, week_targets) select '00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-00000000f101', id, '[{"sets":3,"reps_min":8,"reps_max":10},{"sets":4,"reps_min":8,"reps_max":10,"rir":1}]' from public.exercises where owner_id is null limit 2;
do $$ begin
  begin insert into public.routine_exercises(routine_id, day_id, exercise_id, week_targets) select '00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-00000000f101', id, '[{"sets":0}]' from public.exercises limit 1; insert into r(test,ok) values ('objetivos semanales no validos se rechazan', false);
  exception when others then insert into r(test,ok) values ('objetivos semanales no validos se rechazan', true); end;
end $$;
insert into public.routine_assignments(routine_id, trainer_id, client_id, days_of_week) values ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','{1,3}');
insert into public.nutrition_plans(id, trainer_id, client_id, name, kcal_target) values ('00000000-0000-0000-0000-00000000d001','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','P1',2000);
insert into public.nutrition_plan_meals(plan_id, meal_type, recipe_id) select '00000000-0000-0000-0000-00000000d001','lunch', id from public.recipes where owner_id is null limit 1;
insert into public.nutrition_assignments(plan_id, trainer_id, client_id) values ('00000000-0000-0000-0000-00000000d001','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1');
insert into public.trainer_notes(trainer_id, client_id, content) values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','privada');
insert into public.feedback_comments(trainer_id, client_id, target_type, target_id, content) values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','session','00000000-0000-0000-0000-00000000e001','Bien');
do $$ begin
  begin insert into public.routine_assignments(routine_id, trainer_id, client_id) values ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c2'); insert into r(test,ok) values ('entrenador NO asigna a cliente no vinculado', false);
  exception when others then insert into r(test,ok) values ('entrenador NO asigna a cliente no vinculado', true); end;
  begin insert into public.routines(trainer_id, client_id, name) values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c2','X'); insert into r(test,ok) values ('entrenador NO crea rutinas para cliente no vinculado', false);
  exception when others then insert into r(test,ok) values ('entrenador NO crea rutinas para cliente no vinculado', true); end;
  begin insert into public.routine_assignments(routine_id, trainer_id, client_id) values ('00000000-0000-0000-0000-00000000f002','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1'); insert into r(test,ok) values ('una plantilla NO se asigna directamente', false);
  exception when others then insert into r(test,ok) values ('una plantilla NO se asigna directamente', true); end;
  begin insert into public.routine_assignments(routine_id, trainer_id, client_id) values ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1'); insert into r(test,ok) values ('solo una programacion por rutina', false);
  exception when others then insert into r(test,ok) values ('solo una programacion por rutina', true); end;
end $$;
reset role;

-- T2 (otro entrenador)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;
insert into r(test,ok) select 'otro entrenador NO ve datos de C1', (select count(*) from public.body_measurements)=0 and (select count(*) from public.profiles)=1 and (select count(*) from public.routines)=0 and (select count(*) from public.session_sets)=0 and (select count(*) from public.nutrition_plans)=0;
do $$ begin
  begin insert into public.routine_exercises(routine_id, day_id, exercise_id, week_targets) select '00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-00000000f101', id, '[{"sets":3}]' from public.exercises limit 1; insert into r(test,ok) values ('otro entrenador NO modifica rutina ajena', false);
  exception when others then insert into r(test,ok) values ('otro entrenador NO modifica rutina ajena', true); end;
  begin insert into public.routine_days(routine_id, name) values ('00000000-0000-0000-0000-00000000f001', 'X'); insert into r(test,ok) values ('otro entrenador NO añade dias a mesociclo ajeno', false);
  exception when others then insert into r(test,ok) values ('otro entrenador NO añade dias a mesociclo ajeno', true); end;
end $$;
reset role;

-- C1 consulta lo asignado
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
insert into r(test,ok) select 'cliente ve rutina asignada, sus dias y ejercicios', (select count(*) from public.routines)=1 and (select count(*) from public.routine_days)=1 and (select count(*) from public.routine_exercises)=2;
insert into r(test,ok) select 'cliente ve plan asignado y sus comidas', (select count(*) from public.nutrition_plans)=1 and (select count(*) from public.nutrition_plan_meals)=1;
insert into r(test,ok) select 'cliente ve comentarios pero NO notas privadas', (select count(*) from public.feedback_comments)=1 and (select count(*) from public.trainer_notes)=0;
insert into r(test,ok) select 'cliente ve perfil de su entrenador', (select count(*) from public.profiles)=2;
update public.routines set name='hack';
delete from public.routine_exercises;
delete from public.routine_days;
reset role;
insert into r(test,ok) select 'cliente NO edita ni vacia la rutina', (select name from public.routines where id='00000000-0000-0000-0000-00000000f001')='R1' and (select count(*) from public.routine_exercises where routine_id='00000000-0000-0000-0000-00000000f001')=2 and (select count(*) from public.routine_days where routine_id='00000000-0000-0000-0000-00000000f001')=1;

-- C2 (cliente ajeno)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
set local role authenticated;
insert into r(test,ok) select 'cliente ajeno NO ve rutina, plan ni series', (select count(*) from public.routines)=0 and (select count(*) from public.routine_days)=0 and (select count(*) from public.routine_exercises)=0 and (select count(*) from public.nutrition_plans)=0 and (select count(*) from public.session_sets)=0;
reset role;

-- Progreso por sesiones: la fecha de fin la calcula la base de datos
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
set local role authenticated;
insert into public.workout_sessions(client_id, routine_id, day_id, week, routine_name) values ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-00000000f101',1,'X');
reset role;
insert into r(test,ok) select 'sesiones de otro cliente NO completan el mesociclo', (select end_date from public.routine_assignments where routine_id='00000000-0000-0000-0000-00000000f001') is null;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
insert into public.workout_sessions(id, client_id, routine_id, day_id, week, routine_name) values ('00000000-0000-0000-0000-00000000e002','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-00000000f101',1,'R1');
do $$ begin
  begin insert into public.workout_sessions(client_id, routine_id, day_id, week, routine_name) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-00000000f101',1,'R1'); insert into r(test,ok) values ('solo una sesion por dia y semana', false);
  exception when others then insert into r(test,ok) values ('solo una sesion por dia y semana', true); end;
end $$;
update public.routine_assignments set start_date = current_date - 30;
reset role;
insert into r(test,ok) select 'completar todas las sesiones finaliza el mesociclo', (select end_date from public.routine_assignments where routine_id='00000000-0000-0000-0000-00000000f001') = current_date;
insert into r(test,ok) select 'cliente NO modifica su programacion', (select start_date from public.routine_assignments where routine_id='00000000-0000-0000-0000-00000000f001') = current_date;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
delete from public.workout_sessions where id='00000000-0000-0000-0000-00000000e002';
reset role;
insert into r(test,ok) select 'borrar una sesion reabre el mesociclo', (select end_date from public.routine_assignments where routine_id='00000000-0000-0000-0000-00000000f001') is null;

-- Saltar días: solo el entrenador del mesociclo
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  begin insert into public.routine_day_skips(routine_id, day_id, week) values ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-00000000f101', 1); insert into r(test,ok) values ('cliente NO salta dias', false);
  exception when others then insert into r(test,ok) values ('cliente NO salta dias', true); end;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  begin insert into public.routine_day_skips(routine_id, day_id, week) values ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-00000000f101', 1); insert into r(test,ok) values ('otro entrenador NO salta dias', false);
  exception when others then insert into r(test,ok) values ('otro entrenador NO salta dias', true); end;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  begin insert into public.routine_day_skips(routine_id, day_id, week) values ('00000000-0000-0000-0000-00000000f002', '00000000-0000-0000-0000-00000000f101', 1); insert into r(test,ok) values ('NO se salta un dia de otro mesociclo', false);
  exception when others then insert into r(test,ok) values ('NO se salta un dia de otro mesociclo', true); end;
end $$;
insert into public.routine_day_skips(routine_id, day_id, week) values ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-00000000f101', 1);
reset role;
insert into r(test,ok) select 'saltar el ultimo dia finaliza el mesociclo', (select end_date from public.routine_assignments where routine_id='00000000-0000-0000-0000-00000000f001') = current_date;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
insert into r(test,ok) select 'cliente ve el dia saltado', (select count(*) from public.routine_day_skips)=1;
delete from public.routine_day_skips;
reset role;
insert into r(test,ok) select 'cliente NO deshace un salto', (select count(*) from public.routine_day_skips where routine_id='00000000-0000-0000-0000-00000000f001')=1;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
delete from public.routine_day_skips;
reset role;
insert into r(test,ok) select 'deshacer el salto reabre el mesociclo', (select end_date from public.routine_assignments where routine_id='00000000-0000-0000-0000-00000000f001') is null;

-- Feedback: conversación entre cliente y entrenador
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
insert into public.feedback_comments(id, author_id, trainer_id, client_id, target_type, target_id, content) values ('00000000-0000-0000-0000-00000000fc01', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', 'session', '00000000-0000-0000-0000-00000000e001', 'Me molesto el hombro');
do $$ begin
  begin insert into public.feedback_comments(author_id, trainer_id, client_id, target_type, target_id, content) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', 'session', '00000000-0000-0000-0000-00000000e001', 'x'); insert into r(test,ok) values ('cliente NO escribe en nombre del entrenador', false);
  exception when others then insert into r(test,ok) values ('cliente NO escribe en nombre del entrenador', true); end;
  begin insert into public.feedback_comments(author_id, trainer_id, client_id, target_type, target_id, content) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c1', 'session', '00000000-0000-0000-0000-00000000e001', 'x'); insert into r(test,ok) values ('cliente NO escribe a un entrenador ajeno', false);
  exception when others then insert into r(test,ok) values ('cliente NO escribe a un entrenador ajeno', true); end;
  begin insert into public.feedback_comments(author_id, trainer_id, client_id, target_type, target_id, content) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', 'session', '00000000-0000-0000-0000-00000000dead', 'x'); insert into r(test,ok) values ('NO se comenta un elemento que no existe', false);
  exception when others then insert into r(test,ok) values ('NO se comenta un elemento que no existe', true); end;
  begin update public.feedback_comments set content='hack' where id='00000000-0000-0000-0000-00000000fc01'; insert into r(test,ok) values ('NO se edita el texto de un comentario', false);
  exception when others then insert into r(test,ok) values ('NO se edita el texto de un comentario', true); end;
end $$;
update public.feedback_comments set read_at = now() where author_id <> '00000000-0000-0000-0000-0000000000c1';
insert into r(test,ok) select 'cliente marca como leidos los mensajes recibidos', (select count(*) from public.feedback_comments where author_id <> '00000000-0000-0000-0000-0000000000c1' and read_at is null) = 0;
delete from public.feedback_comments where author_id <> '00000000-0000-0000-0000-0000000000c1';
reset role;
insert into r(test,ok) select 'cliente NO borra comentarios del entrenador', (select count(*) from public.feedback_comments where client_id='00000000-0000-0000-0000-0000000000c1' and author_id='00000000-0000-0000-0000-0000000000a1') = 1;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
set local role authenticated;
insert into r(test,ok) select 'cliente ajeno NO ve la conversacion', (select count(*) from public.feedback_comments)=0;
do $$ begin
  begin insert into public.feedback_comments(author_id, trainer_id, client_id, target_type, target_id, content) values ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c2', 'session', '00000000-0000-0000-0000-00000000e001', 'x'); insert into r(test,ok) values ('cliente sin vinculo NO comenta', false);
  exception when others then insert into r(test,ok) values ('cliente sin vinculo NO comenta', true); end;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
insert into r(test,ok) select 'entrenador ve el comentario del cliente', (select count(*) from public.feedback_comments where author_id='00000000-0000-0000-0000-0000000000c1')=1;
delete from public.feedback_comments where author_id='00000000-0000-0000-0000-0000000000c1';
reset role;
insert into r(test,ok) select 'entrenador NO borra comentarios del cliente', (select count(*) from public.feedback_comments where author_id='00000000-0000-0000-0000-0000000000c1')=1;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  begin insert into public.feedback_comments(author_id, trainer_id, client_id, target_type, target_id, content) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', 'session', '00000000-0000-0000-0000-00000000dead', 'x'); insert into r(test,ok) values ('entrenador NO comenta elementos ajenos', false);
  exception when others then insert into r(test,ok) values ('entrenador NO comenta elementos ajenos', true); end;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
delete from public.workout_sessions where id='00000000-0000-0000-0000-00000000e001';
reset role;
insert into r(test,ok) select 'borrar la sesion borra su conversacion', (select count(*) from public.feedback_comments where target_id='00000000-0000-0000-0000-00000000e001')=0;

-- Hilos únicos de comidas y medidas
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
insert into public.feedback_comments(author_id, trainer_id, client_id, target_type, target_id, content) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', 'nutrition', '00000000-0000-0000-0000-0000000000c1', 'Plan');
do $$ begin
  begin insert into public.feedback_comments(author_id, trainer_id, client_id, target_type, target_id, content) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', 'body', '00000000-0000-0000-0000-0000000000c2', 'x'); insert into r(test,ok) values ('el hilo de medidas debe ser del propio cliente', false);
  exception when others then insert into r(test,ok) values ('el hilo de medidas debe ser del propio cliente', true); end;
  begin insert into public.feedback_comments(author_id, trainer_id, client_id, target_type, target_id, content) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', 'meal_log', '00000000-0000-0000-0000-0000000000c1', 'x'); insert into r(test,ok) values ('ya no se comentan comidas sueltas', false);
  exception when others then insert into r(test,ok) values ('ya no se comentan comidas sueltas', true); end;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
insert into public.feedback_comments(author_id, trainer_id, client_id, target_type, target_id, content) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', 'body', '00000000-0000-0000-0000-0000000000c1', 'Medidas');
insert into r(test,ok) select 'cliente conversa en sus hilos de comidas y medidas', (select count(*) from public.feedback_comments where target_type in ('nutrition','body'))=2;
delete from public.body_measurements;
reset role;
insert into r(test,ok) select 'borrar una medida conserva el hilo del cliente', (select count(*) from public.feedback_comments where target_type='body' and client_id='00000000-0000-0000-0000-0000000000c1')=1;

-- Desvinculación y borrado de cuenta
-- T1 usa un ejercicio y una receta propios en su mesociclo y su plan (no se borran en cascada)
insert into public.exercises(id, owner_id, name, primary_muscle, equipment) values ('00000000-0000-0000-0000-00000000e001','00000000-0000-0000-0000-0000000000a1','Ejercicio T1','chest','barbell');
insert into public.recipes(id, owner_id, name, meal_type, kcal) values ('00000000-0000-0000-0000-00000000e002','00000000-0000-0000-0000-0000000000a1','Receta T1','lunch',500);
insert into public.routine_exercises(routine_id, day_id, exercise_id, week_targets) values ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-00000000f101','00000000-0000-0000-0000-00000000e001','[{"sets":3}]');
insert into public.nutrition_plan_meals(plan_id, meal_type, recipe_id) values ('00000000-0000-0000-0000-00000000d001','dinner','00000000-0000-0000-0000-00000000e002');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
update public.trainer_clients set status='ended', ended_at=now() where client_id='00000000-0000-0000-0000-0000000000c1';
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
insert into r(test,ok) select 'tras desvincular el entrenador pierde acceso', (select count(*) from public.body_measurements)=0 and (select count(*) from public.trainer_notes)=0 and (select count(*) from public.profiles)=1 and (select count(*) from public.session_sets)=0;
select public.delete_my_account();
set constraints all immediate;
reset role;
insert into r(test,ok) select 'borrar cuenta elimina usuario y datos en cascada', not exists(select 1 from auth.users where id='00000000-0000-0000-0000-0000000000a1') and not exists(select 1 from public.routines where trainer_id='00000000-0000-0000-0000-0000000000a1');
insert into r(test,ok) select 'borrar cuenta de entrenador con ejercicios y recetas propios en uso', not exists(select 1 from public.exercises where owner_id='00000000-0000-0000-0000-0000000000a1') and not exists(select 1 from public.recipes where owner_id='00000000-0000-0000-0000-0000000000a1') and not exists(select 1 from public.nutrition_plans where trainer_id='00000000-0000-0000-0000-0000000000a1');

-- Usuario anónimo
set local role anon;
do $$ begin
  begin perform 1 from public.exercises; insert into r(test,ok) values ('anon NO accede a tablas', false);
  exception when others then insert into r(test,ok) values ('anon NO accede a tablas', true); end;
  begin perform public.redeem_invite('X'); insert into r(test,ok) values ('anon NO ejecuta RPC', false);
  exception when others then insert into r(test,ok) values ('anon NO ejecuta RPC', true); end;
end $$;
reset role;

select n, test, ok from r order by n;
rollback;
