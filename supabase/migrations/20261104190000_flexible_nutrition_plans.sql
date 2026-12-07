-- Planes nutricionales flexibles:
--  * El plan fija kcal y macros diarios y el reparto (%) por comida.
--  * nutrition_plan_meals pasa a ser la lista de OPCIONES de receta de cada comida.
--  * El cliente elige una opción por comida y día: se guarda en meal_logs con plan_choice = true.

alter table public.nutrition_plans
  add column breakfast_pct int not null default 25 check (breakfast_pct between 0 and 100),
  add column lunch_pct int not null default 35 check (lunch_pct between 0 and 100),
  add column snack_pct int not null default 15 check (snack_pct between 0 and 100),
  add column dinner_pct int not null default 25 check (dinner_pct between 0 and 100),
  add constraint nutrition_plans_split_100 check (breakfast_pct + lunch_pct + snack_pct + dinner_pct = 100);

comment on table public.nutrition_plan_meals is 'Opciones de receta permitidas para cada comida del plan. La ración se calcula según el objetivo de la comida.';

-- Sin opciones duplicadas dentro de una misma comida.
delete from public.nutrition_plan_meals a using public.nutrition_plan_meals b
where a.plan_id = b.plan_id and a.meal_type = b.meal_type and a.recipe_id = b.recipe_id and a.id > b.id;
create unique index nutrition_plan_meals_unique_option on public.nutrition_plan_meals (plan_id, meal_type, recipe_id);

-- Elección del cliente: como mucho una opción del plan por comida y día.
alter table public.meal_logs add column plan_choice boolean not null default false;
create unique index meal_logs_one_choice_per_meal on public.meal_logs (client_id, logged_on, meal_type) where plan_choice;
