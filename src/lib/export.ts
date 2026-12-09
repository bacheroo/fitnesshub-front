import type { Role } from './types'

export interface ExportTable {
  table: string
  /** Columna que debe coincidir con el usuario; sin ella, basta con el filtro de RLS */
  column?: string
}

/** Registros personales del cliente. El entrenador puede leerlos, pero no son datos suyos. */
const CLIENT_RECORDS = ['client_intake', 'body_measurements', 'workout_sessions', 'session_sets', 'meal_logs', 'habit_logs']

const SHARED = [
  'trainer_clients',
  'habits',
  'routine_assignments',
  'nutrition_assignments',
  'routines',
  'routine_days',
  'routine_exercises',
  'routine_day_skips',
  'nutrition_plans',
  'nutrition_plan_meals',
  'invite_codes',
]

/**
 * Tablas de la descarga de datos según el rol. RLS limita las filas a las accesibles, pero
 * lo accesible no siempre es propio: el entrenador ve además los registros de sus clientes.
 */
export function exportTables(role: Role): ExportTable[] {
  const isTrainer = role === 'trainer'
  return [
    { table: 'profiles', column: 'id' },
    { table: 'exercises', column: 'owner_id' },
    { table: 'recipes', column: 'owner_id' },
    // El cliente descarga sus conversaciones; el entrenador, solo los mensajes que ha escrito.
    isTrainer ? { table: 'feedback_comments', column: 'author_id' } : { table: 'feedback_comments' },
    ...SHARED.map((table) => ({ table })),
    ...(isTrainer ? [] : CLIENT_RECORDS.map((table) => ({ table }))),
  ]
}
