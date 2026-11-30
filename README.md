# FitnessHub

Plataforma web que conecta a entrenadores/as con sus clientes para gestionar de forma individualizada el
entrenamiento, la nutrición y el registro de parámetros corporales. Trabajo Final de Grado (UOC).

## Tecnologías

- React 19 + TypeScript + Vite
- Tailwind CSS 4
- Supabase (Auth, PostgreSQL, API REST y Row Level Security)

## Puesta en marcha

```bash
npm install
cp .env.example .env.local   # y rellena las variables
npm run dev
```

Variables (`.env.local`, nunca se suben al repositorio):

| Variable | Descripción |
| --- | --- |
| `VITE_SUPABASE_URL` | URL del proyecto Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Clave **publicable** (nunca la `service_role`) |

Scripts: `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`.
