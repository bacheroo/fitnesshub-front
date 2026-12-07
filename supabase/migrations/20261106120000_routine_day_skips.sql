-- El entrenador puede saltar un día de una semana que el cliente no pueda hacer (lesión, viaje…),
-- para que el mesociclo no se quede parado. Un día saltado cuenta como resuelto para avanzar.

create table public.routine_day_skips (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.routines (id) on delete cascade,
  day_id uuid not null references public.routine_days (id) on delete cascade,
  week int not null check (week between 1 and 16),
  created_at timestamptz not null default now(),
  unique (day_id, week)
);
create index routine_day_skips_routine_idx on public.routine_day_skips (routine_id);

alter table public.routine_day_skips enable row level security;
revoke all on public.routine_day_skips from anon;
grant select, insert, delete on public.routine_day_skips to authenticated;

create policy "saltos: el entrenador gestiona" on public.routine_day_skips
  for all to authenticated
  using ((select private.owns_routine(routine_id)))
  with check (
    (select private.owns_routine(routine_id))
    and exists (select 1 from public.routine_days d where d.id = routine_day_skips.day_id and d.routine_id = routine_day_skips.routine_id)
  );
create policy "saltos: el cliente ve los suyos" on public.routine_day_skips
  for select to authenticated using ((select private.is_routine_assigned_to_me(routine_id)));

-- La fecha de fin cuenta sesiones y saltos sin duplicar el mismo día y semana.
create or replace function private.meso_end_date(p_routine uuid, p_client uuid, p_start date)
returns date language sql stable security definer set search_path = ''
as $$
  select case
    when n.required > 0 and n.done >= n.required then greatest(n.last_session, n.last_skip, p_start)
  end
  from (
    select
      r.weeks * (select count(*) from public.routine_days d where d.routine_id = r.id) as required,
      (
        select count(*) from (
          select s.day_id, s.week from public.workout_sessions s
          join public.routine_days d on d.id = s.day_id and d.routine_id = r.id
          where s.routine_id = r.id and s.client_id = p_client and s.week between 1 and r.weeks
          union
          select k.day_id, k.week from public.routine_day_skips k
          where k.routine_id = r.id and k.week between 1 and r.weeks
        ) x
      ) as done,
      (select max(s.performed_on) from public.workout_sessions s where s.routine_id = r.id and s.client_id = p_client and s.day_id is not null) as last_session,
      (select max(k.created_at)::date from public.routine_day_skips k where k.routine_id = r.id) as last_skip
    from public.routines r
    where r.id = p_routine
  ) n;
$$;
revoke all on function private.meso_end_date(uuid, uuid, date) from public, anon, authenticated;

create or replace function private.skip_sync_meso_end()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.routine_assignments set trainer_id = trainer_id
  where routine_id = case tg_op when 'DELETE' then old.routine_id else new.routine_id end;
  return null;
end;
$$;
revoke all on function private.skip_sync_meso_end() from public, anon, authenticated;

create trigger routine_day_skips_sync_meso_end
  after insert or delete on public.routine_day_skips
  for each row execute function private.skip_sync_meso_end();
