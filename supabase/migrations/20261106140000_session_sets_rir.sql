-- RIR real de cada serie (repeticiones en reserva). Nulo en las series anteriores a este cambio;
-- la aplicación lo exige al registrar sesiones nuevas.
alter table public.session_sets add column rir int check (rir between 0 and 10);
