-- Las políticas de routines <-> routine_assignments (y nutrition_plans <-> nutrition_assignments)
-- se referenciaban mutuamente y provocaban "infinite recursion detected in policy".
-- Se sustituyen las subconsultas cruzadas por funciones SECURITY DEFINER que no aplican RLS.

create or replace function private.owns_routine(p_routine uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.routines r where r.id = p_routine and r.trainer_id = (select auth.uid()));
$$;

create or replace function private.is_routine_assigned_to_me(p_routine uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.routine_assignments ra
    where ra.routine_id = p_routine and ra.client_id = (select auth.uid())
  );
$$;

create or replace function private.owns_plan(p_plan uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.nutrition_plans p where p.id = p_plan and p.trainer_id = (select auth.uid()));
$$;

create or replace function private.is_plan_assigned_to_me(p_plan uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.nutrition_assignments na
    where na.plan_id = p_plan and na.client_id = (select auth.uid())
  );
$$;

revoke all on function private.owns_routine(uuid), private.is_routine_assigned_to_me(uuid),
  private.owns_plan(uuid), private.is_plan_assigned_to_me(uuid) from public, anon;
grant execute on function private.owns_routine(uuid), private.is_routine_assigned_to_me(uuid),
  private.owns_plan(uuid), private.is_plan_assigned_to_me(uuid) to authenticated;

-- Rutinas
drop policy "rutinas: el cliente ve las asignadas" on public.routines;
create policy "rutinas: el cliente ve las asignadas" on public.routines
  for select to authenticated using ((select private.is_routine_assigned_to_me(id)));

drop policy "rutina-ejercicios: el entrenador gestiona" on public.routine_exercises;
create policy "rutina-ejercicios: el entrenador gestiona" on public.routine_exercises
  for all to authenticated
  using ((select private.owns_routine(routine_id)))
  with check ((select private.owns_routine(routine_id)));

drop policy "rutina-ejercicios: el cliente ve los asignados" on public.routine_exercises;
create policy "rutina-ejercicios: el cliente ve los asignados" on public.routine_exercises
  for select to authenticated using ((select private.is_routine_assigned_to_me(routine_id)));

drop policy "asignaciones-rutina: el entrenador gestiona" on public.routine_assignments;
create policy "asignaciones-rutina: el entrenador gestiona" on public.routine_assignments
  for all to authenticated
  using (trainer_id = (select auth.uid()))
  with check (
    trainer_id = (select auth.uid())
    and (select private.is_trainer_of(client_id))
    and (select private.owns_routine(routine_id))
  );

-- Nutrición
drop policy "planes: el cliente ve los asignados" on public.nutrition_plans;
create policy "planes: el cliente ve los asignados" on public.nutrition_plans
  for select to authenticated using ((select private.is_plan_assigned_to_me(id)));

drop policy "plan-comidas: el entrenador gestiona" on public.nutrition_plan_meals;
create policy "plan-comidas: el entrenador gestiona" on public.nutrition_plan_meals
  for all to authenticated
  using ((select private.owns_plan(plan_id)))
  with check ((select private.owns_plan(plan_id)));

drop policy "plan-comidas: el cliente ve las asignadas" on public.nutrition_plan_meals;
create policy "plan-comidas: el cliente ve las asignadas" on public.nutrition_plan_meals
  for select to authenticated using ((select private.is_plan_assigned_to_me(plan_id)));

drop policy "asignaciones-plan: el entrenador gestiona" on public.nutrition_assignments;
create policy "asignaciones-plan: el entrenador gestiona" on public.nutrition_assignments
  for all to authenticated
  using (trainer_id = (select auth.uid()))
  with check (
    trainer_id = (select auth.uid())
    and (select private.is_trainer_of(client_id))
    and (select private.owns_plan(plan_id))
  );

-- Sesiones: las series se validan con una función para no depender de RLS anidada.
create or replace function private.owns_session(p_session uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.workout_sessions s where s.id = p_session and s.client_id = (select auth.uid()));
$$;
create or replace function private.can_view_session(p_session uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.workout_sessions s
    join public.trainer_clients tc on tc.client_id = s.client_id and tc.status = 'active'
    where s.id = p_session and tc.trainer_id = (select auth.uid())
  );
$$;
revoke all on function private.owns_session(uuid), private.can_view_session(uuid) from public, anon;
grant execute on function private.owns_session(uuid), private.can_view_session(uuid) to authenticated;

drop policy "series: el cliente gestiona las suyas" on public.session_sets;
create policy "series: el cliente gestiona las suyas" on public.session_sets
  for all to authenticated
  using ((select private.owns_session(session_id)))
  with check ((select private.owns_session(session_id)));

drop policy "series: el entrenador las consulta" on public.session_sets;
create policy "series: el entrenador las consulta" on public.session_sets
  for select to authenticated using ((select private.can_view_session(session_id)));
