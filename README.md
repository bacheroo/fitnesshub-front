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

## Base de datos

Las migraciones versionadas están en `supabase/migrations/` y se aplican en orden:

1. `initial_schema` – tablas, funciones auxiliares, políticas RLS y RPC.
2. `seed_catalog` – catálogo común de ejercicios y recetario.
3. `fix_policy_recursion` – funciones `SECURITY DEFINER` para evitar recursión entre políticas.
4. `routines_plans_per_client` – cada rutina y cada plan pertenece a un cliente o es una plantilla.
5. `mesocycles` – días de entrenamiento y objetivos por semana.

### Seguridad

- **RLS en todas las tablas.** Un cliente solo accede a sus datos; un entrenador solo a los de clientes con
  vínculo **activo**. Al desvincularse se pierde el acceso inmediatamente.
- El rol se fija al registrarse y no puede modificarse desde el cliente (privilegios por columna).
- El rol `anon` no tiene acceso a ninguna tabla.
- Las funciones auxiliares viven en el esquema `private`, no expuesto por la API.
