-- El mesociclo avanza por sesiones completadas, no por calendario.
-- Una sesión completa un día de una semana concreta; end_date deja de ser una fecha prevista:
-- es nula mientras queden sesiones y toma la fecha de la última cuando se completan todas.

-- Las sesiones anteriores al inicio del mesociclo pertenecen a otra planificación:
-- la migración de mesociclos las había enlazado a la semana 1.
update public.workout_sessions s
set day_id = null, week = null
from public.routine_assignments ra
where ra.routine_id = s.routine_id
  and s.performed_on < ra.start_date
  and s.week is not null;

-- Si quedara más de una sesión para el mismo día y semana, se conserva la más reciente.
update public.workout_sessions s
set day_id = null, week = null
from (
  select id, row_number() over (partition by client_id, day_id, week order by performed_on desc, created_at desc) as n
  from public.workout_sessions
  where day_id is not null and week is not null
) d
where d.id = s.id and d.n > 1;

create unique index workout_sessions_one_per_day_week
  on public.workout_sessions (client_id, day_id, week)
  where day_id is not null and week is not null;

-- Fecha de finalización: solo cuentan las sesiones del propio cliente sobre días de este mesociclo.
create or replace function private.meso_end_date(p_routine uuid, p_client uuid, p_start date)
returns date language sql stable security definer set search_path = ''
as $$
  select case
    when n.required > 0 and n.done >= n.required then greatest(n.last_on, p_start)
  end
  from (
    select
      r.weeks * (select count(*) from public.routine_days d where d.routine_id = r.id) as required,
      count(distinct (s.day_id, s.week)) filter (where s.id is not null) as done,
      max(s.performed_on) as last_on
    from public.routines r
    left join public.workout_sessions s
      on s.routine_id = r.id
      and s.client_id = p_client
      and s.week between 1 and r.weeks
      and s.day_id in (select d.id from public.routine_days d where d.routine_id = r.id)
    where r.id = p_routine
    group by r.id, r.weeks
  ) n;
$$;
revoke all on function private.meso_end_date(uuid, uuid, date) from public, anon, authenticated;

create or replace function private.routine_assignment_set_end()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.end_date := private.meso_end_date(new.routine_id, new.client_id, new.start_date);
  return new;
end;
$$;
revoke all on function private.routine_assignment_set_end() from public, anon, authenticated;

create trigger routine_assignments_set_end
  before insert or update on public.routine_assignments
  for each row execute function private.routine_assignment_set_end();

-- El cliente no puede modificar routine_assignments: lo recalcula el trigger con privilegios propios.
create or replace function private.session_sync_meso_end()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  ids uuid[];
begin
  ids := case tg_op
    when 'INSERT' then array[new.routine_id]
    when 'DELETE' then array[old.routine_id]
    else array[old.routine_id, new.routine_id]
  end;
  update public.routine_assignments set trainer_id = trainer_id where routine_id = any (ids);
  return null;
end;
$$;
revoke all on function private.session_sync_meso_end() from public, anon, authenticated;

create trigger workout_sessions_sync_meso_end
  after insert or update of routine_id, day_id, week, performed_on or delete on public.workout_sessions
  for each row execute function private.session_sync_meso_end();

-- Recalcula los mesociclos existentes.
update public.routine_assignments set trainer_id = trainer_id;

-- Al borrar un mesociclo en cascada, sesion y dia se resuelven en pasos distintos:
-- la clave se comprueba al final de la transaccion, con la cascada ya terminada.
alter table public.workout_sessions alter constraint workout_sessions_day_id_fkey deferrable initially deferred;
