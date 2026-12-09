-- Borrar la cuenta de un entrenador fallaba si sus recetas o ejercicios propios estaban
-- en uso en sus planes o mesociclos: nutrition_plan_meals.recipe_id y
-- routine_exercises.exercise_id no tienen borrado en cascada (a propósito, para que no se
-- pueda borrar una receta o un ejercicio en uso desde la aplicación). Al eliminar la cuenta
-- se quitan antes esas referencias; el resto de datos se borra en cascada como hasta ahora.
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
  delete from public.nutrition_plan_meals
    where recipe_id in (select id from public.recipes where owner_id = v_uid);
  delete from public.routine_exercises
    where exercise_id in (select id from public.exercises where owner_id = v_uid);
  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
