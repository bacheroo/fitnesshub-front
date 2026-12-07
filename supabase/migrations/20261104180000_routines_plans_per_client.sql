-- Cada rutina y cada plan nutricional pertenece a un único cliente (client_id).
-- client_id = null significa "plantilla": no se asigna directamente, se duplica para un cliente.
-- Cada rutina/plan tiene como máximo una programación (días y vigencia) en *_assignments.

alter table public.routines add column client_id uuid references public.profiles (id) on delete cascade;
alter table public.nutrition_plans add column client_id uuid references public.profiles (id) on delete cascade;
create index routines_client_idx on public.routines (client_id);
create index nutrition_plans_client_idx on public.nutrition_plans (client_id);

-- Migración de datos: la rutina pasa a ser del cliente al que estaba asignada.
-- Si estaba asignada a varios clientes, se duplica una copia por cliente adicional.
do $$
declare
  r record; a record; new_id uuid; first boolean;
begin
  for r in select * from public.routines loop
    first := true;
    for a in select * from public.routine_assignments where routine_id = r.id order by created_at loop
      if first then
        update public.routines set client_id = a.client_id where id = r.id;
        first := false;
      else
        insert into public.routines (trainer_id, name, description, client_id)
        values (r.trainer_id, r.name, r.description, a.client_id) returning id into new_id;
        insert into public.routine_exercises (routine_id, exercise_id, position, sets, reps_min, reps_max, weight_kg, rest_seconds, notes)
        select new_id, exercise_id, position, sets, reps_min, reps_max, weight_kg, rest_seconds, notes
        from public.routine_exercises where routine_id = r.id;
        update public.routine_assignments set routine_id = new_id where id = a.id;
      end if;
    end loop;
  end loop;

  for r in select * from public.nutrition_plans loop
    first := true;
    for a in select * from public.nutrition_assignments where plan_id = r.id order by created_at loop
      if first then
        update public.nutrition_plans set client_id = a.client_id where id = r.id;
        first := false;
      else
        insert into public.nutrition_plans (trainer_id, name, description, kcal_target, protein_target_g, carbs_target_g, fat_target_g, client_id)
        values (r.trainer_id, r.name, r.description, r.kcal_target, r.protein_target_g, r.carbs_target_g, r.fat_target_g, a.client_id)
        returning id into new_id;
        insert into public.nutrition_plan_meals (plan_id, meal_type, position, recipe_id, servings, notes)
        select new_id, meal_type, position, recipe_id, servings, notes from public.nutrition_plan_meals where plan_id = r.id;
        update public.nutrition_assignments set plan_id = new_id where id = a.id;
      end if;
    end loop;
  end loop;
end $$;

-- Una sola programación por rutina/plan.
create unique index routine_assignments_one_per_routine on public.routine_assignments (routine_id);
create unique index nutrition_assignments_one_per_plan on public.nutrition_assignments (plan_id);
drop index if exists public.routine_assignments_routine_idx;
drop index if exists public.nutrition_assignments_plan_idx;

-- Funciones auxiliares: la rutina/plan es mío y pertenece a ese cliente.
create or replace function private.owns_routine_for_client(p_routine uuid, p_client uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.routines r
    where r.id = p_routine and r.trainer_id = (select auth.uid()) and r.client_id = p_client
  );
$$;
create or replace function private.owns_plan_for_client(p_plan uuid, p_client uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.nutrition_plans p
    where p.id = p_plan and p.trainer_id = (select auth.uid()) and p.client_id = p_client
  );
$$;
revoke all on function private.owns_routine_for_client(uuid, uuid), private.owns_plan_for_client(uuid, uuid) from public, anon;
grant execute on function private.owns_routine_for_client(uuid, uuid), private.owns_plan_for_client(uuid, uuid) to authenticated;

-- Solo se crean rutinas/planes para clientes con vínculo activo (o plantillas sin cliente).
drop policy "rutinas: el entrenador gestiona las suyas" on public.routines;
create policy "rutinas: el entrenador gestiona las suyas" on public.routines
  for all to authenticated
  using (trainer_id = (select auth.uid()))
  with check (
    trainer_id = (select auth.uid()) and (select private.is_trainer())
    and (client_id is null or (select private.is_trainer_of(client_id)))
  );

drop policy "planes: el entrenador gestiona los suyos" on public.nutrition_plans;
create policy "planes: el entrenador gestiona los suyos" on public.nutrition_plans
  for all to authenticated
  using (trainer_id = (select auth.uid()))
  with check (
    trainer_id = (select auth.uid()) and (select private.is_trainer())
    and (client_id is null or (select private.is_trainer_of(client_id)))
  );

-- La programación solo puede ser para el cliente propietario de la rutina/plan.
drop policy "asignaciones-rutina: el entrenador gestiona" on public.routine_assignments;
create policy "asignaciones-rutina: el entrenador gestiona" on public.routine_assignments
  for all to authenticated
  using (trainer_id = (select auth.uid()))
  with check (
    trainer_id = (select auth.uid())
    and (select private.is_trainer_of(client_id))
    and (select private.owns_routine_for_client(routine_id, client_id))
  );

drop policy "asignaciones-plan: el entrenador gestiona" on public.nutrition_assignments;
create policy "asignaciones-plan: el entrenador gestiona" on public.nutrition_assignments
  for all to authenticated
  using (trainer_id = (select auth.uid()))
  with check (
    trainer_id = (select auth.uid())
    and (select private.is_trainer_of(client_id))
    and (select private.owns_plan_for_client(plan_id, client_id))
  );
