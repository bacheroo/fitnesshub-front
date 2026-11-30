-- FitnessHub · esquema inicial
-- Autorización delegada en RLS: cada tabla tiene políticas por rol y propietario.
-- Las funciones auxiliares SECURITY DEFINER viven en el esquema "private",
-- que no está expuesto por la API REST.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Perfiles y vínculo entrenador-cliente
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('trainer', 'client')),
  full_name text not null default '' check (char_length(full_name) <= 120),
  birth_year int check (birth_year between 1900 and 2100),
  height_cm numeric(5, 1) check (height_cm between 50 and 260),
  bio text check (char_length(bio) <= 1000),
  hide_calories boolean not null default false,
  onboarding_completed boolean not null default false,
  health_consent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.trainer_clients (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'ended')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  check (trainer_id <> client_id)
);
-- Un cliente solo puede tener un entrenador activo a la vez.
create unique index trainer_clients_one_active on public.trainer_clients (client_id) where status = 'active';
create index trainer_clients_trainer_idx on public.trainer_clients (trainer_id) where status = 'active';

create table public.invite_codes (
  code text primary key default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz
);
create index invite_codes_trainer_idx on public.invite_codes (trainer_id);
create index invite_codes_used_by_idx on public.invite_codes (used_by);

create table public.client_intake (
  client_id uuid primary key references public.profiles (id) on delete cascade,
  goal text not null check (goal in ('health', 'strength', 'muscle', 'fat_loss', 'endurance', 'mobility', 'other')),
  goal_details text check (char_length(goal_details) <= 1000),
  experience text not null check (experience in ('none', 'beginner', 'intermediate', 'advanced')),
  days_per_week int check (days_per_week between 1 and 7),
  minutes_per_session int check (minutes_per_session between 10 and 300),
  equipment_access text check (char_length(equipment_access) <= 500),
  injuries text check (char_length(injuries) <= 1000),
  food_preferences text check (char_length(food_preferences) <= 1000),
  allergies text check (char_length(allergies) <= 500),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Funciones auxiliares de autorización
-- ---------------------------------------------------------------------------

create or replace function private.is_trainer_of(p_client uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.trainer_clients tc
    where tc.trainer_id = (select auth.uid())
      and tc.client_id = p_client
      and tc.status = 'active'
  );
$$;

create or replace function private.my_trainer_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select tc.trainer_id from public.trainer_clients tc
  where tc.client_id = (select auth.uid()) and tc.status = 'active'
  limit 1;
$$;

create or replace function private.is_trainer()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'trainer'
  );
$$;

revoke all on function private.is_trainer_of(uuid), private.my_trainer_id(), private.is_trainer() from public, anon;
grant execute on function private.is_trainer_of(uuid), private.my_trainer_id(), private.is_trainer() to authenticated;

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Crea el perfil al registrarse. Solo se aceptan los roles trainer/client.
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_role text := coalesce(new.raw_user_meta_data ->> 'role', 'client');
begin
  if v_role not in ('trainer', 'client') then
    v_role := 'client';
  end if;
  insert into public.profiles (id, role, full_name)
  values (new.id, v_role, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();
create trigger client_intake_touch before update on public.client_intake
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Entrenamiento
-- ---------------------------------------------------------------------------

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles (id) on delete cascade, -- null = catálogo global
  name text not null check (char_length(name) between 2 and 120),
  primary_muscle text not null,
  secondary_muscles text[] not null default '{}',
  equipment text not null,
  instructions text[] not null default '{}',
  image_url text check (image_url is null or image_url ~ '^https://'),
  video_url text check (video_url is null or video_url ~ '^https://'),
  created_at timestamptz not null default now()
);
create index exercises_owner_idx on public.exercises (owner_id);

create table public.routines (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index routines_trainer_idx on public.routines (trainer_id);
create trigger routines_touch before update on public.routines
  for each row execute function private.touch_updated_at();

create table public.routine_exercises (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.routines (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id),
  position int not null default 0,
  sets int not null default 3 check (sets between 1 and 20),
  reps_min int check (reps_min between 1 and 100),
  reps_max int check (reps_max between 1 and 100),
  weight_kg numeric(6, 2) check (weight_kg >= 0),
  rest_seconds int check (rest_seconds between 0 and 900),
  notes text check (char_length(notes) <= 500)
);
create index routine_exercises_routine_idx on public.routine_exercises (routine_id);
create index routine_exercises_exercise_idx on public.routine_exercises (exercise_id);

create table public.routine_assignments (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.routines (id) on delete cascade,
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  days_of_week int[] not null default '{}', -- 1 = lunes … 7 = domingo
  start_date date not null default current_date,
  end_date date,
  created_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  check (days_of_week <@ array[1, 2, 3, 4, 5, 6, 7])
);
create index routine_assignments_client_idx on public.routine_assignments (client_id);
create index routine_assignments_trainer_idx on public.routine_assignments (trainer_id);
create index routine_assignments_routine_idx on public.routine_assignments (routine_id);

create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id) on delete cascade,
  routine_id uuid references public.routines (id) on delete set null,
  routine_name text not null default '',
  performed_on date not null default current_date,
  duration_minutes int check (duration_minutes between 0 and 600),
  perceived_effort int check (perceived_effort between 1 and 10),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now()
);
create index workout_sessions_client_idx on public.workout_sessions (client_id, performed_on desc);
create index workout_sessions_routine_idx on public.workout_sessions (routine_id);

create table public.session_sets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  exercise_id uuid references public.exercises (id) on delete set null,
  exercise_name text not null default '',
  set_number int not null check (set_number between 1 and 50),
  reps int check (reps between 0 and 500),
  weight_kg numeric(6, 2) check (weight_kg >= 0)
);
create index session_sets_session_idx on public.session_sets (session_id);
create index session_sets_exercise_idx on public.session_sets (exercise_id);

-- ---------------------------------------------------------------------------
-- Nutrición
-- ---------------------------------------------------------------------------

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles (id) on delete cascade, -- null = recetario global
  name text not null check (char_length(name) between 2 and 120),
  description text check (char_length(description) <= 1000),
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'snack', 'dinner', 'any')),
  servings int not null default 1 check (servings between 1 and 20),
  kcal numeric(7, 1) not null default 0 check (kcal >= 0),     -- por ración
  protein_g numeric(6, 1) not null default 0 check (protein_g >= 0),
  carbs_g numeric(6, 1) not null default 0 check (carbs_g >= 0),
  fat_g numeric(6, 1) not null default 0 check (fat_g >= 0),
  ingredients jsonb not null default '[]'::jsonb,              -- [{ "name": "", "quantity": "" }]
  steps text[] not null default '{}',
  prep_minutes int check (prep_minutes between 0 and 600),
  created_at timestamptz not null default now(),
  check (jsonb_typeof(ingredients) = 'array')
);
create index recipes_owner_idx on public.recipes (owner_id);

create table public.nutrition_plans (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 2000),
  kcal_target int check (kcal_target between 0 and 10000),
  protein_target_g int check (protein_target_g between 0 and 1000),
  carbs_target_g int check (carbs_target_g between 0 and 2000),
  fat_target_g int check (fat_target_g between 0 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index nutrition_plans_trainer_idx on public.nutrition_plans (trainer_id);
create trigger nutrition_plans_touch before update on public.nutrition_plans
  for each row execute function private.touch_updated_at();

create table public.nutrition_plan_meals (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.nutrition_plans (id) on delete cascade,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'snack', 'dinner')),
  position int not null default 0,
  recipe_id uuid not null references public.recipes (id),
  servings numeric(4, 2) not null default 1 check (servings > 0 and servings <= 20),
  notes text check (char_length(notes) <= 500)
);
create index nutrition_plan_meals_plan_idx on public.nutrition_plan_meals (plan_id);
create index nutrition_plan_meals_recipe_idx on public.nutrition_plan_meals (recipe_id);

create table public.nutrition_assignments (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.nutrition_plans (id) on delete cascade,
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  start_date date not null default current_date,
  end_date date,
  created_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index nutrition_assignments_client_idx on public.nutrition_assignments (client_id);
create index nutrition_assignments_trainer_idx on public.nutrition_assignments (trainer_id);
create index nutrition_assignments_plan_idx on public.nutrition_assignments (plan_id);

create table public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id) on delete cascade,
  logged_on date not null default current_date,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'snack', 'dinner')),
  recipe_id uuid references public.recipes (id) on delete set null,
  description text not null check (char_length(description) between 1 and 300),
  servings numeric(4, 2) not null default 1 check (servings > 0 and servings <= 20),
  kcal numeric(7, 1) check (kcal >= 0),
  protein_g numeric(6, 1) check (protein_g >= 0),
  carbs_g numeric(6, 1) check (carbs_g >= 0),
  fat_g numeric(6, 1) check (fat_g >= 0),
  created_at timestamptz not null default now()
);
create index meal_logs_client_idx on public.meal_logs (client_id, logged_on desc);
create index meal_logs_recipe_idx on public.meal_logs (recipe_id);

-- ---------------------------------------------------------------------------
-- Registro corporal
-- ---------------------------------------------------------------------------

create table public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id) on delete cascade,
  measured_on date not null default current_date,
  weight_kg numeric(5, 2) check (weight_kg between 20 and 400),
  body_fat_pct numeric(4, 1) check (body_fat_pct between 2 and 70),
  chest_cm numeric(5, 1) check (chest_cm between 30 and 250),
  waist_cm numeric(5, 1) check (waist_cm between 30 and 250),
  hip_cm numeric(5, 1) check (hip_cm between 30 and 250),
  arm_cm numeric(5, 1) check (arm_cm between 10 and 100),
  thigh_cm numeric(5, 1) check (thigh_cm between 20 and 150),
  resting_hr int check (resting_hr between 25 and 220),
  sleep_hours numeric(3, 1) check (sleep_hours between 0 and 24),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now()
);
create index body_measurements_client_idx on public.body_measurements (client_id, measured_on desc);

-- ---------------------------------------------------------------------------
-- Hábitos, notas privadas y comentarios
-- ---------------------------------------------------------------------------

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 500),
  target_per_week int not null default 7 check (target_per_week between 1 and 7),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index habits_client_idx on public.habits (client_id);
create index habits_trainer_idx on public.habits (trainer_id);

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  logged_on date not null default current_date,
  unique (habit_id, logged_on)
);
create index habit_logs_client_idx on public.habit_logs (client_id, logged_on desc);

create table public.trainer_notes (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index trainer_notes_client_idx on public.trainer_notes (client_id);
create index trainer_notes_trainer_idx on public.trainer_notes (trainer_id);

-- Comentarios visibles para el cliente sobre un elemento concreto.
create table public.feedback_comments (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('session', 'meal_log', 'measurement')),
  target_id uuid not null,
  content text not null check (char_length(content) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index feedback_comments_target_idx on public.feedback_comments (target_type, target_id);
create index feedback_comments_client_idx on public.feedback_comments (client_id);
create index feedback_comments_trainer_idx on public.feedback_comments (trainer_id);

-- ---------------------------------------------------------------------------
-- Privilegios: nada para anon, columnas sensibles protegidas
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

-- El rol no se puede cambiar desde el cliente (solo columnas editables).
revoke update on public.profiles from authenticated;
grant update (full_name, birth_year, height_cm, bio, hide_calories, onboarding_completed, health_consent_at)
  on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.trainer_clients enable row level security;
alter table public.invite_codes enable row level security;
alter table public.client_intake enable row level security;
alter table public.exercises enable row level security;
alter table public.routines enable row level security;
alter table public.routine_exercises enable row level security;
alter table public.routine_assignments enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.session_sets enable row level security;
alter table public.recipes enable row level security;
alter table public.nutrition_plans enable row level security;
alter table public.nutrition_plan_meals enable row level security;
alter table public.nutrition_assignments enable row level security;
alter table public.meal_logs enable row level security;
alter table public.body_measurements enable row level security;
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.trainer_notes enable row level security;
alter table public.feedback_comments enable row level security;

-- profiles
create policy "profiles: ver el propio, clientes vinculados y mi entrenador" on public.profiles
  for select to authenticated using (
    id = (select auth.uid())
    or (select private.is_trainer_of(id))
    or id = (select private.my_trainer_id())
  );
create policy "profiles: editar el propio" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- trainer_clients: el alta se hace solo con redeem_invite(); cualquiera de las partes puede finalizar.
create policy "vinculos: ver los propios" on public.trainer_clients
  for select to authenticated using (trainer_id = (select auth.uid()) or client_id = (select auth.uid()));
create policy "vinculos: finalizar los propios" on public.trainer_clients
  for update to authenticated
  using ((trainer_id = (select auth.uid()) or client_id = (select auth.uid())) and status = 'active')
  with check ((trainer_id = (select auth.uid()) or client_id = (select auth.uid())) and status = 'ended');
revoke update on public.trainer_clients from authenticated;
grant update (status, ended_at) on public.trainer_clients to authenticated;

-- invite_codes
create policy "invitaciones: el entrenador gestiona las suyas" on public.invite_codes
  for select to authenticated using (trainer_id = (select auth.uid()));
create policy "invitaciones: crear (solo entrenadores)" on public.invite_codes
  for insert to authenticated with check (trainer_id = (select auth.uid()) and (select private.is_trainer()));
create policy "invitaciones: borrar las no usadas" on public.invite_codes
  for delete to authenticated using (trainer_id = (select auth.uid()) and used_by is null);
revoke update on public.invite_codes from authenticated;
revoke insert on public.invite_codes from authenticated;
grant insert (trainer_id, expires_at) on public.invite_codes to authenticated;

-- client_intake
create policy "valoracion: el cliente la gestiona" on public.client_intake
  for all to authenticated using (client_id = (select auth.uid())) with check (client_id = (select auth.uid()));
create policy "valoracion: el entrenador la consulta" on public.client_intake
  for select to authenticated using ((select private.is_trainer_of(client_id)));

-- exercises
create policy "ejercicios: ver catalogo, propios y de mi entrenador" on public.exercises
  for select to authenticated using (
    owner_id is null or owner_id = (select auth.uid()) or owner_id = (select private.my_trainer_id())
  );
create policy "ejercicios: crear propios (entrenador)" on public.exercises
  for insert to authenticated with check (owner_id = (select auth.uid()) and (select private.is_trainer()));
create policy "ejercicios: editar propios" on public.exercises
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "ejercicios: borrar propios" on public.exercises
  for delete to authenticated using (owner_id = (select auth.uid()));

-- routines
create policy "rutinas: el entrenador gestiona las suyas" on public.routines
  for all to authenticated
  using (trainer_id = (select auth.uid()))
  with check (trainer_id = (select auth.uid()) and (select private.is_trainer()));
create policy "rutinas: el cliente ve las asignadas" on public.routines
  for select to authenticated using (
    exists (
      select 1 from public.routine_assignments ra
      where ra.routine_id = routines.id and ra.client_id = (select auth.uid())
    )
  );

-- routine_exercises
create policy "rutina-ejercicios: el entrenador gestiona" on public.routine_exercises
  for all to authenticated
  using (exists (select 1 from public.routines r where r.id = routine_id and r.trainer_id = (select auth.uid())))
  with check (exists (select 1 from public.routines r where r.id = routine_id and r.trainer_id = (select auth.uid())));
create policy "rutina-ejercicios: el cliente ve los asignados" on public.routine_exercises
  for select to authenticated using (
    exists (
      select 1 from public.routine_assignments ra
      where ra.routine_id = routine_exercises.routine_id and ra.client_id = (select auth.uid())
    )
  );

-- routine_assignments
create policy "asignaciones-rutina: el entrenador gestiona" on public.routine_assignments
  for all to authenticated
  using (trainer_id = (select auth.uid()))
  with check (
    trainer_id = (select auth.uid())
    and (select private.is_trainer_of(client_id))
    and exists (select 1 from public.routines r where r.id = routine_id and r.trainer_id = (select auth.uid()))
  );
create policy "asignaciones-rutina: el cliente ve las suyas" on public.routine_assignments
  for select to authenticated using (client_id = (select auth.uid()));

-- workout_sessions
create policy "sesiones: el cliente gestiona las suyas" on public.workout_sessions
  for all to authenticated using (client_id = (select auth.uid())) with check (client_id = (select auth.uid()));
create policy "sesiones: el entrenador las consulta" on public.workout_sessions
  for select to authenticated using ((select private.is_trainer_of(client_id)));

-- session_sets
create policy "series: el cliente gestiona las suyas" on public.session_sets
  for all to authenticated
  using (exists (select 1 from public.workout_sessions s where s.id = session_id and s.client_id = (select auth.uid())))
  with check (exists (select 1 from public.workout_sessions s where s.id = session_id and s.client_id = (select auth.uid())));
create policy "series: el entrenador las consulta" on public.session_sets
  for select to authenticated using (
    exists (select 1 from public.workout_sessions s where s.id = session_id and (select private.is_trainer_of(s.client_id)))
  );

-- recipes
create policy "recetas: ver recetario, propias y de mi entrenador" on public.recipes
  for select to authenticated using (
    owner_id is null or owner_id = (select auth.uid()) or owner_id = (select private.my_trainer_id())
  );
create policy "recetas: crear propias (entrenador)" on public.recipes
  for insert to authenticated with check (owner_id = (select auth.uid()) and (select private.is_trainer()));
create policy "recetas: editar propias" on public.recipes
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "recetas: borrar propias" on public.recipes
  for delete to authenticated using (owner_id = (select auth.uid()));

-- nutrition_plans
create policy "planes: el entrenador gestiona los suyos" on public.nutrition_plans
  for all to authenticated
  using (trainer_id = (select auth.uid()))
  with check (trainer_id = (select auth.uid()) and (select private.is_trainer()));
create policy "planes: el cliente ve los asignados" on public.nutrition_plans
  for select to authenticated using (
    exists (
      select 1 from public.nutrition_assignments na
      where na.plan_id = nutrition_plans.id and na.client_id = (select auth.uid())
    )
  );

-- nutrition_plan_meals
create policy "plan-comidas: el entrenador gestiona" on public.nutrition_plan_meals
  for all to authenticated
  using (exists (select 1 from public.nutrition_plans p where p.id = plan_id and p.trainer_id = (select auth.uid())))
  with check (exists (select 1 from public.nutrition_plans p where p.id = plan_id and p.trainer_id = (select auth.uid())));
create policy "plan-comidas: el cliente ve las asignadas" on public.nutrition_plan_meals
  for select to authenticated using (
    exists (
      select 1 from public.nutrition_assignments na
      where na.plan_id = nutrition_plan_meals.plan_id and na.client_id = (select auth.uid())
    )
  );

-- nutrition_assignments
create policy "asignaciones-plan: el entrenador gestiona" on public.nutrition_assignments
  for all to authenticated
  using (trainer_id = (select auth.uid()))
  with check (
    trainer_id = (select auth.uid())
    and (select private.is_trainer_of(client_id))
    and exists (select 1 from public.nutrition_plans p where p.id = plan_id and p.trainer_id = (select auth.uid()))
  );
create policy "asignaciones-plan: el cliente ve las suyas" on public.nutrition_assignments
  for select to authenticated using (client_id = (select auth.uid()));

-- meal_logs
create policy "comidas: el cliente gestiona las suyas" on public.meal_logs
  for all to authenticated using (client_id = (select auth.uid())) with check (client_id = (select auth.uid()));
create policy "comidas: el entrenador las consulta" on public.meal_logs
  for select to authenticated using ((select private.is_trainer_of(client_id)));

-- body_measurements
create policy "medidas: el cliente gestiona las suyas" on public.body_measurements
  for all to authenticated using (client_id = (select auth.uid())) with check (client_id = (select auth.uid()));
create policy "medidas: el entrenador las consulta" on public.body_measurements
  for select to authenticated using ((select private.is_trainer_of(client_id)));

-- habits
create policy "habitos: el entrenador gestiona" on public.habits
  for all to authenticated
  using (trainer_id = (select auth.uid()) and (select private.is_trainer_of(client_id)))
  with check (trainer_id = (select auth.uid()) and (select private.is_trainer_of(client_id)));
create policy "habitos: el cliente ve los suyos" on public.habits
  for select to authenticated using (client_id = (select auth.uid()));

-- habit_logs
create policy "habitos-registro: el cliente gestiona" on public.habit_logs
  for all to authenticated
  using (client_id = (select auth.uid()))
  with check (
    client_id = (select auth.uid())
    and exists (select 1 from public.habits h where h.id = habit_id and h.client_id = (select auth.uid()) and h.active)
  );
create policy "habitos-registro: el entrenador consulta" on public.habit_logs
  for select to authenticated using ((select private.is_trainer_of(client_id)));

-- trainer_notes: privadas, solo el entrenador con vínculo activo
create policy "notas: solo el entrenador" on public.trainer_notes
  for all to authenticated
  using (trainer_id = (select auth.uid()) and (select private.is_trainer_of(client_id)))
  with check (trainer_id = (select auth.uid()) and (select private.is_trainer_of(client_id)));

-- feedback_comments
create policy "comentarios: el entrenador gestiona" on public.feedback_comments
  for all to authenticated
  using (trainer_id = (select auth.uid()) and (select private.is_trainer_of(client_id)))
  with check (trainer_id = (select auth.uid()) and (select private.is_trainer_of(client_id)));
create policy "comentarios: el cliente ve los suyos" on public.feedback_comments
  for select to authenticated using (client_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- RPC
-- ---------------------------------------------------------------------------

-- Canjea un código de invitación: crea el vínculo y marca el código como usado.
create or replace function public.redeem_invite(p_code text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_invite public.invite_codes%rowtype;
  v_link uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid and role = 'client') then
    raise exception 'only_clients' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.trainer_clients where client_id = v_uid and status = 'active') then
    raise exception 'already_linked' using errcode = 'P0001';
  end if;

  select * into v_invite from public.invite_codes
  where code = upper(trim(p_code))
  for update;

  if not found or v_invite.used_by is not null or v_invite.expires_at < now() then
    raise exception 'invalid_code' using errcode = 'P0001';
  end if;

  update public.invite_codes set used_by = v_uid, used_at = now() where code = v_invite.code;
  insert into public.trainer_clients (trainer_id, client_id) values (v_invite.trainer_id, v_uid)
  returning id into v_link;
  return v_link;
end;
$$;

-- Derecho de supresión: borra la cuenta y, en cascada, todos sus datos.
create or replace function public.delete_my_account()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.redeem_invite(text), public.delete_my_account() from public, anon;
grant execute on function public.redeem_invite(text), public.delete_my_account() to authenticated;
