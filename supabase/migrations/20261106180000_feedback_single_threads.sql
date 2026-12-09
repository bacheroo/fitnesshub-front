-- Comidas y medidas pasan a tener un único hilo por cliente; las sesiones siguen con el suyo.
-- En esos hilos, target_id es el propio cliente.

update public.feedback_comments set target_type = 'nutrition', target_id = client_id where target_type = 'meal_log';
update public.feedback_comments set target_type = 'body', target_id = client_id where target_type = 'measurement';

alter table public.feedback_comments drop constraint feedback_comments_target_type_check;
alter table public.feedback_comments
  add constraint feedback_comments_target_type_check check (target_type in ('session', 'nutrition', 'body'));

create or replace function private.comment_target_is_clients(p_type text, p_target uuid, p_client uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case p_type
    when 'session' then exists (select 1 from public.workout_sessions s where s.id = p_target and s.client_id = p_client)
    when 'nutrition' then p_target = p_client
    when 'body' then p_target = p_client
    else false
  end;
$$;
revoke all on function private.comment_target_is_clients(text, uuid, uuid) from public, anon;
grant execute on function private.comment_target_is_clients(text, uuid, uuid) to authenticated;

-- Borrar una comida o una medida ya no afecta a la conversación del cliente.
drop trigger meal_logs_delete_comments on public.meal_logs;
drop trigger body_measurements_delete_comments on public.body_measurements;
