import { describe, expect, it } from 'vitest'
import { exportTables } from './export'

const PERSONAL = ['client_intake', 'body_measurements', 'workout_sessions', 'session_sets', 'meal_logs', 'habit_logs']

describe('exportTables', () => {
  it('el entrenador no descarga los registros de sus clientes', () => {
    const names = exportTables('trainer').map((t) => t.table)
    for (const t of PERSONAL) expect(names).not.toContain(t)
  })

  it('el entrenador solo descarga su perfil y los mensajes que ha escrito', () => {
    const tables = exportTables('trainer')
    expect(tables).toContainEqual({ table: 'profiles', column: 'id' })
    expect(tables).toContainEqual({ table: 'feedback_comments', column: 'author_id' })
  })

  it('el cliente descarga todos sus registros y sus conversaciones, pero no otros perfiles', () => {
    const tables = exportTables('client')
    for (const t of PERSONAL) expect(tables).toContainEqual({ table: t })
    expect(tables).toContainEqual({ table: 'feedback_comments' })
    expect(tables).toContainEqual({ table: 'profiles', column: 'id' })
  })
})
