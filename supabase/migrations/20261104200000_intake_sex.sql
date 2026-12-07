-- Sexo para el cálculo nutricional (opcional). null = el cliente prefiere no indicarlo.
-- Se usa solo para proponer el reparto de macros por defecto en los planes nutricionales.
alter table public.client_intake
  add column sex text check (sex in ('female', 'male'));

comment on column public.client_intake.sex is 'Sexo para el cálculo nutricional por defecto (female | male). Opcional.';
