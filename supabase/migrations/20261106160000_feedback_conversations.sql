-- Feedback: cliente y entrenador conversan sobre sesiones, comidas y medidas.
-- Hasta ahora solo escribía el entrenador. Se añade el autor y la marca de leído.

alter table public.feedback_comments
  add column author_id uuid references public.profiles (id) on delete cascade default auth.uid(),
  add column read_at timestamptz;
update public.feedback_comments set author_id = trainer_id where author_id is null;
alter table public.feedback_comments alter column author_id set not null;
create index feedback_comments_unread_idx on public.feedback_comments (client_id, trainer_id) where read_at is null;

-- El elemento comentado debe ser de ese cliente.
create or replace function private.comment_target_is_clients(p_type text, p_target uuid, p_client uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case p_type
    when 'session' then exists (select 1 from public.workout_sessions s where s.id = p_target and s.client_id = p_client)
    when 'meal_log' then exists (select 1 from public.meal_logs l where l.id = p_target and l.client_id = p_client)
    when 'measurement' then exists (select 1 from public.body_measurements m where m.id = p_target and m.client_id = p_client)
    else false
  end;
$$;
revoke all on function private.comment_target_is_clients(text, uuid, uuid) from public, anon;
grant execute on function private.comment_target_is_clients(text, uuid, uuid) to authenticated;

drop policy "comentarios: el entrenador gestiona" on public.feedback_comments;
drop policy "comentarios: el cliente ve los suyos" on public.feedback_comments;

create policy "comentarios: los participantes los ven" on public.feedback_comments
  for select to authenticated using (
    client_id = (select auth.uid())
    or (trainer_id = (select auth.uid()) and (select private.is_trainer_of(client_id)))
  );

create policy "comentarios: el entrenador escribe a sus clientes" on public.feedback_comments
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and trainer_id = (select auth.uid())
    and (select private.is_trainer_of(client_id))
    and private.comment_target_is_clients(target_type, target_id, client_id)
  );

create policy "comentarios: el cliente escribe a su entrenador" on public.feedback_comments
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and client_id = (select auth.uid())
    and trainer_id = (select private.my_trainer_id())
    and private.comment_target_is_clients(target_type, target_id, client_id)
  );

-- Marcar como leído. El contenido no se puede cambiar: solo read_at tiene permiso de escritura.
create policy "comentarios: los participantes marcan leidos" on public.feedback_comments
  for update to authenticated
  using (
    client_id = (select auth.uid())
    or (trainer_id = (select auth.uid()) and (select private.is_trainer_of(client_id)))
  )
  with check (
    client_id = (select auth.uid())
    or (trainer_id = (select auth.uid()) and (select private.is_trainer_of(client_id)))
  );
revoke update on public.feedback_comments from authenticated;
grant update (read_at) on public.feedback_comments to authenticated;

create policy "comentarios: cada uno borra los suyos" on public.feedback_comments
  for delete to authenticated using (author_id = (select auth.uid()));

-- Al borrar el elemento comentado se borra su conversación.
create or replace function private.delete_target_comments()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.feedback_comments where target_type = tg_argv[0] and target_id = old.id;
  return null;
end;
$$;
revoke all on function private.delete_target_comments() from public, anon, authenticated;

create trigger workout_sessions_delete_comments after delete on public.workout_sessions
  for each row execute function private.delete_target_comments('session');
create trigger meal_logs_delete_comments after delete on public.meal_logs
  for each row execute function private.delete_target_comments('meal_log');
create trigger body_measurements_delete_comments after delete on public.body_measurements
  for each row execute function private.delete_target_comments('measurement');
