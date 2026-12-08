-- Medidas corporales: peso diario en ayunas + perímetros una vez por semana.
-- Se eliminan grasa corporal, pulso en reposo y horas de sueño.

alter table public.body_measurements
  drop column body_fat_pct,
  drop column resting_hr,
  drop column sleep_hours;

-- Registros que se quedan vacíos tras eliminar las columnas
delete from public.body_measurements
where num_nonnulls(weight_kg, chest_cm, waist_cm, hip_cm, arm_cm, thigh_cm, notes) = 0;

alter table public.body_measurements
  add constraint body_measurements_not_empty
  check (num_nonnulls(weight_kg, chest_cm, waist_cm, hip_cm, arm_cm, thigh_cm, notes) > 0);

-- Un único registro por cliente y día: el peso del día se sustituye si se vuelve a anotar,
-- y los perímetros de la semana se guardan en el registro del día en que se toman.
drop index public.body_measurements_client_idx;
alter table public.body_measurements
  add constraint body_measurements_one_per_day unique (client_id, measured_on);
