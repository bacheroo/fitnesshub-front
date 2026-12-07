-- Mesociclos: cada rutina pasa a ser un mesociclo de N semanas con varios días de entrenamiento.
-- Cada día tiene sus ejercicios y cada ejercicio guarda sus objetivos por semana
-- (series, repeticiones, peso y RIR) en week_targets: un array con un objeto por semana.

-- ---------------------------------------------------------------------------
-- Validación de los objetivos semanales
-- ---------------------------------------------------------------------------

create or replace function private.json_num_in(v jsonb, lo numeric, hi numeric, integral boolean)
returns boolean language sql immutable set search_path = ''
as $$
  select case
    when v is null or jsonb_typeof(v) = 'null' then true
    when jsonb_typeof(v) <> 'number' then false
    else (v::text)::numeric between lo and hi
      and (not integral or (v::text)::numeric = trunc((v::text)::numeric))
  end;
$$;

create or replace function private.valid_week_targets(t jsonb)
returns boolean language sql immutable set search_path = ''
as $$
  select jsonb_typeof(t) = 'array'
    and jsonb_array_length(t) between 1 and 16
    and not exists (
      select 1 from jsonb_array_elements(t) e
      where jsonb_typeof(e) <> 'object'
        or jsonb_typeof(e -> 'sets') is distinct from 'number'
        or not private.json_num_in(e -> 'sets', 1, 20, true)
        or not private.json_num_in(e -> 'reps_min', 1, 100, true)
        or not private.json_num_in(e -> 'reps_max', 1, 100, true)
        or not private.json_num_in(e -> 'weight_kg', 0, 1000, false)
        or not private.json_num_in(e -> 'rir', 0, 10, true)
    );
$$;

revoke all on function private.json_num_in(jsonb, numeric, numeric, boolean), private.valid_week_targets(jsonb) from public, anon;
grant execute on function private.json_num_in(jsonb, numeric, numeric, boolean), private.valid_week_targets(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Estructura
-- ---------------------------------------------------------------------------

alter table public.routines add column weeks int not null default 1 check (weeks between 1 and 16);

create table public.routine_days (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.routines (id) on delete cascade,
  position int not null default 0,
  name text not null check (char_length(name) between 1 and 60),
  weekday int check (weekday between 1 and 7), -- 1 = lunes … 7 = domingo
  created_at timestamptz not null default now()
);
create index routine_days_routine_idx on public.routine_days (routine_id);
create unique index routine_days_one_per_weekday on public.routine_days (routine_id, weekday) where weekday is not null;

alter table public.routine_days enable row level security;
create policy "rutina-dias: el entrenador gestiona" on public.routine_days
  for all to authenticated
  using ((select private.owns_routine(routine_id)))
  with check ((select private.owns_routine(routine_id)));
create policy "rutina-dias: el cliente ve los asignados" on public.routine_days
  for select to authenticated using ((select private.is_routine_assigned_to_me(routine_id)));
revoke all on public.routine_days from anon;
grant select, insert, update, delete on public.routine_days to authenticated;

alter table public.routine_exercises
  add column day_id uuid references public.routine_days (id) on delete cascade,
  add column week_targets jsonb;

alter table public.workout_sessions
  add column day_id uuid references public.routine_days (id) on delete set null,
  add column week int check (week between 1 and 16);
create index workout_sessions_day_idx on public.workout_sessions (day_id);

-- ---------------------------------------------------------------------------
-- Migración de datos: un día por cada día de la semana programado
-- (sin programación, un único día sin día fijo). La primera semana conserva los objetivos.
-- ---------------------------------------------------------------------------

update public.routine_exercises
set week_targets = jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
  'sets', sets, 'reps_min', reps_min, 'reps_max', reps_max, 'weight_kg', weight_kg
)));

do $$
declare
  r record;
  wd int;
  n int;
  first_day uuid;
  new_day uuid;
begin
  for r in
    select ro.id, coalesce(ra.days_of_week, '{}') as days
    from public.routines ro left join public.routine_assignments ra on ra.routine_id = ro.id
  loop
    n := 0;
    first_day := null;
    if cardinality(r.days) = 0 then
      insert into public.routine_days (routine_id, position, name) values (r.id, 0, 'Día A') returning id into first_day;
      update public.routine_exercises set day_id = first_day where routine_id = r.id;
      continue;
    end if;
    foreach wd in array r.days loop
      insert into public.routine_days (routine_id, position, name, weekday)
      values (r.id, n, 'Día ' || chr(65 + n), wd) returning id into new_day;
      if first_day is null then
        first_day := new_day;
        update public.routine_exercises set day_id = new_day where routine_id = r.id;
      else
        insert into public.routine_exercises (routine_id, day_id, exercise_id, position, rest_seconds, notes, week_targets)
        select routine_id, new_day, exercise_id, position, rest_seconds, notes, week_targets
        from public.routine_exercises where day_id = first_day;
      end if;
      n := n + 1;
    end loop;
  end loop;
end $$;

-- Sesiones ya registradas: se enlazan con el día de la semana en que se hicieron.
update public.workout_sessions s
set day_id = d.id, week = 1
from public.routine_days d
where d.routine_id = s.routine_id
  and (d.weekday = extract(isodow from s.performed_on) or d.weekday is null);

alter table public.routine_exercises
  alter column day_id set not null,
  alter column week_targets set not null,
  add constraint routine_exercises_week_targets_valid check (private.valid_week_targets(week_targets)),
  drop column sets,
  drop column reps_min,
  drop column reps_max,
  drop column weight_kg;
create index routine_exercises_day_idx on public.routine_exercises (day_id);
