-- Perímetros semanales: muslo y brazo por lado; se elimina el pecho.
-- Los valores antiguos de brazo y muslo (sin lado) se copian a ambos lados.

alter table public.body_measurements drop constraint body_measurements_not_empty;

alter table public.body_measurements
  add column arm_right_cm numeric(5, 1) check (arm_right_cm between 10 and 100),
  add column arm_left_cm numeric(5, 1) check (arm_left_cm between 10 and 100),
  add column thigh_right_cm numeric(5, 1) check (thigh_right_cm between 20 and 150),
  add column thigh_left_cm numeric(5, 1) check (thigh_left_cm between 20 and 150);

update public.body_measurements
set arm_right_cm = arm_cm, arm_left_cm = arm_cm, thigh_right_cm = thigh_cm, thigh_left_cm = thigh_cm
where arm_cm is not null or thigh_cm is not null;

alter table public.body_measurements
  drop column chest_cm,
  drop column arm_cm,
  drop column thigh_cm;

-- Registros que se quedan vacíos (solo tenían pecho)
delete from public.body_measurements
where num_nonnulls(weight_kg, waist_cm, hip_cm, arm_right_cm, arm_left_cm, thigh_right_cm, thigh_left_cm, notes) = 0;

alter table public.body_measurements
  add constraint body_measurements_not_empty
  check (num_nonnulls(weight_kg, waist_cm, hip_cm, arm_right_cm, arm_left_cm, thigh_right_cm, thigh_left_cm, notes) > 0);
