# FitnessHub

Plataforma web que conecta a entrenadores/as con sus clientes para gestionar de forma individualizada el
entrenamiento, la nutrición y el registro de parámetros corporales. Trabajo Final de Grado (UOC).

## Funcionalidades

**Comunes:** registro con rol, inicio de sesión, recuperación y restablecimiento de contraseña, onboarding,
perfil, configuración (seguridad, preferencias, exportar y eliminar datos) y feedback entre cliente y
entrenador/a con avisos de mensajes sin leer.

**Entrenador/a:** panel de inicio (actividad reciente, tareas pendientes y comentarios por responder), clientes
con invitación por código y filtros, ficha del cliente (resumen, entrenamiento, nutrición, medidas, hábitos,
valoración y notas privadas), biblioteca de ejercicios, mesociclos con objetivos por semana, recetario, planes
nutricionales, plantillas reutilizables y hábitos.

**Cliente:** panel del día, mesociclos y registro de sesión con temporizador de descanso, plan nutricional y
registro de comidas, peso diario y medidas semanales, hábitos, evolución con gráficas e historial.

## Tecnologías

- React 19 + TypeScript + Vite
- Tailwind CSS 4
- Supabase (Auth, PostgreSQL, API REST y Row Level Security)
- TanStack Query, React Router, Recharts, Lucide
- Vitest para las pruebas unitarias

## Puesta en marcha

Aplicación publicada: <https://fitnesshub-pi.vercel.app>

### Requisitos

Todo lo necesario es gratuito:

- [Node.js](https://nodejs.org) 22 o superior (incluye npm)
- [Git](https://git-scm.com), o el código descargado en un ZIP
- Una cuenta de [Supabase](https://supabase.com) (sirve el plan gratuito)

### Instalación en local

1. Descarga el proyecto e instala las dependencias:

   ```bash
   git clone https://github.com/bacheroo/fitnesshub-front.git
   cd fitnesshub-front
   npm install
   ```

2. Crea un proyecto nuevo en Supabase. En **SQL Editor**, ejecuta uno a uno y por orden de nombre los ficheros de
   `supabase/migrations/`. Crean las tablas, las políticas de seguridad y el catálogo de ejercicios y recetas.
3. En **Authentication → URL Configuration**, añade `http://localhost:5173/**` a *Redirect URLs*.
4. Para probar en local sin depender del correo, puedes desactivar **Confirm email** en el proveedor *Email* de
   **Authentication**. Déjalo activado en producción.
5. Copia `.env.example` como `.env.local` y rellena las dos variables de la tabla siguiente.
6. Arranca la aplicación y abre <http://localhost:5173>:

   ```bash
   npm run dev
   ```

7. Crea una cuenta de entrenador/a y otra de cliente, y vincúlalas con el código de invitación.

Variables (`.env.local`, nunca se suben al repositorio):

| Variable | Descripción |
| --- | --- |
| `VITE_SUPABASE_URL` | URL del proyecto Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Clave **publicable** (nunca la `service_role`) |

### Publicación

`npm run build` genera la versión de producción en `dist/` y `npm run preview` permite probarla. En Vercel basta con
importar el repositorio y definir las dos variables: `vercel.json` ya incluye la redirección de rutas y las
cabeceras de seguridad. En otro servidor hay que redirigir todas las rutas a `index.html`.

Scripts: `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm test` y
`npm run test:coverage`.

## Base de datos

Las migraciones versionadas están en `supabase/migrations/` y se aplican en orden:

1. `initial_schema` – tablas, funciones auxiliares, políticas RLS y RPC.
2. `seed_catalog` – catálogo común de ejercicios y recetario.
3. `fix_policy_recursion` – funciones `SECURITY DEFINER` para evitar recursión entre políticas.
4. `routines_plans_per_client` – cada rutina y cada plan pertenece a un cliente o es una plantilla.
5. `flexible_nutrition_plans` – objetivos diarios de kcal y macros con opciones de receta por comida.
6. `intake_sex` – sexo en la valoración inicial para el cálculo nutricional.
7. `daily_weight_weekly_measures` – peso diario y perímetros semanales.
8. `bilateral_measures` – perímetros de brazo y muslo por lado.
9. `mesocycles` – días de entrenamiento y objetivos por semana.
10. `session_based_progress` – el mesociclo avanza por sesiones completadas.
11. `routine_day_skips` – el entrenador puede saltar días del mesociclo.
12. `session_sets_rir` – repeticiones en reserva en cada serie.
13. `feedback_conversations` – conversaciones entre cliente y entrenador con marca de leído.
14. `feedback_single_threads` – un hilo único por cliente para comidas y otro para medidas.
15. `ingredient_amounts` – gramos exactos de los ingredientes que se miden por piezas.
16. `delete_account_own_content` – borrar la cuenta de un entrenador aunque sus ejercicios o recetas propios estén en uso.

### Seguridad

- **RLS en todas las tablas.** Un cliente solo accede a sus datos; un entrenador solo a los de clientes con
  vínculo **activo**. Al desvincularse se pierde el acceso inmediatamente.
- El rol se fija al registrarse y no puede modificarse desde el cliente (privilegios por columna).
- El rol `anon` no tiene acceso a ninguna tabla.
- Las funciones auxiliares viven en el esquema `private`, no expuesto por la API.
- Los errores se muestran al usuario sin detalles técnicos.
- `vercel.json` incluye cabeceras de seguridad (CSP, HSTS, etc.) para el despliegue.

## Pruebas

- **Unitarias** (`npm test`): cálculos de nutrición, ingredientes, mesociclos, adherencia, exportación de datos y
  mensajes de error.
- **Seguridad** (`supabase/tests/rls_test.sql`): 56 pruebas de las políticas. Crea usuarios ficticios, simula
  cada rol y deshace todo con `ROLLBACK`. Se ejecuta desde el SQL Editor de Supabase; todas las filas deben
  devolver `ok = true`.

### Configuración de Supabase en producción

- **Authentication → URL Configuration:** *Site URL* con el dominio de producción y, en *Redirect URLs*,
  `http://localhost:5173/**` y el dominio de producción, para los enlaces de confirmación y recuperación.
- **Authentication → Emails:** el SMTP integrado del plan gratuito tiene un límite muy bajo de envíos por hora.
  Para usuarios reales conviene configurar un SMTP propio.
- **Authentication → Passwords:** se recomienda activar la protección frente a contraseñas filtradas.

## Privacidad y diseño responsable

Las medidas son opcionales, no hay objetivos de peso por defecto, las gráficas priorizan la tendencia (media
móvil) frente a valores aislados y el cliente puede ocultar las calorías. Los datos de salud requieren
consentimiento explícito en el onboarding y pueden exportarse o eliminarse desde Configuración.

## Licencia

El código se distribuye con licencia MIT. El texto completo está en el fichero [LICENSE](LICENSE).
