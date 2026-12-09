import { afterEach, describe, expect, it, vi } from 'vitest'
import { adherence, isActiveOn, movingAverage, sessionsPerWeek, weeklyTrend, type AdherenceAssignment } from './analytics'
import type { WorkoutSession } from './types'

// Miércoles 18 de noviembre de 2026: la semana en curso empieza el lunes 16.
const NOW = new Date(2026, 10, 18, 12)
const days = [{ id: 'a' }, { id: 'b' }]
const s = (performed_on: string, day_id = 'a') => ({ id: performed_on + day_id, day_id, week: 1, performed_on })

function assignment(sessions: ReturnType<typeof s>[], extra: Partial<AdherenceAssignment> = {}, skips: { day_id: string; created_at: string }[] = []): AdherenceAssignment {
  return { start_date: '2026-10-26', end_date: null, routine: { days, sessions, skips }, ...extra }
}

describe('adherence', () => {
  it('cuenta las semanas completas y la semana en curso no penaliza', () => {
    const a = assignment([
      s('2026-10-27'), s('2026-10-29', 'b'), // semana del 26/10: 2 de 2
      s('2026-11-03'), // semana del 2/11: 1 de 2
      s('2026-11-10'), s('2026-11-12', 'b'), // semana del 9/11: 2 de 2
      s('2026-11-17'), // semana en curso: solo suma lo hecho
    ])
    expect(adherence([a], 4, NOW)).toEqual({ planned: 7, done: 6, pct: 86 })
  })

  it('los días saltados por el entrenador no se exigen', () => {
    const a = assignment(
      [s('2026-10-27'), s('2026-10-29', 'b'), s('2026-11-03'), s('2026-11-10'), s('2026-11-12', 'b')],
      {},
      [{ day_id: 'b', created_at: '2026-11-04T10:00:00Z' }],
    )
    expect(adherence([a], 4, NOW)).toEqual({ planned: 5, done: 5, pct: 100 })
  })

  it('un mesociclo que empieza a mitad de semana no penaliza esa semana', () => {
    const a = assignment([], { start_date: '2026-11-11' })
    expect(adherence([a], 4, NOW)).toEqual({ planned: 0, done: 0, pct: null })
  })

  it('no cuenta sesiones anteriores al inicio ni de días ajenos al mesociclo', () => {
    const a = assignment([s('2026-10-20'), s('2026-10-27', 'otro')], { start_date: '2026-10-26', end_date: '2026-11-01' })
    expect(adherence([a], 4, NOW)).toEqual({ planned: 2, done: 0, pct: 0 })
  })

  it('sin asignaciones ni días no hay adherencia que calcular', () => {
    expect(adherence([], 4, NOW).pct).toBeNull()
    expect(adherence([{ start_date: '2026-10-26', end_date: null, routine: { days: [] } }], 4, NOW).pct).toBeNull()
  })
})

describe('isActiveOn', () => {
  it('respeta inicio y fin, y un fin vacío no caduca', () => {
    expect(isActiveOn({ start_date: '2026-11-01', end_date: '2026-11-30' }, '2026-11-15')).toBe(true)
    expect(isActiveOn({ start_date: '2026-11-01', end_date: '2026-11-30' }, '2026-12-01')).toBe(false)
    expect(isActiveOn({ start_date: '2026-11-01', end_date: null }, '2027-05-01')).toBe(true)
    expect(isActiveOn({ start_date: '2026-11-01', end_date: null }, '2026-10-31')).toBe(false)
  })
})

describe('weeklyTrend y movingAverage', () => {
  it('calcula la pendiente por semana', () => {
    const t = weeklyTrend([
      { date: '2026-11-02', value: 80 },
      { date: '2026-11-09', value: 79.5 },
      { date: '2026-11-16', value: 79 },
    ])
    expect(t).toBeCloseTo(-0.5, 5)
  })

  it('detecta una tendencia positiva con puntos irregulares', () => {
    expect(weeklyTrend([
      { date: '2026-11-02', value: 70 },
      { date: '2026-11-04', value: 70.6 },
      { date: '2026-11-16', value: 72 },
    ])).toBeGreaterThan(0)
  })

  it('con menos de dos puntos, o todos el mismo día, no hay tendencia', () => {
    expect(weeklyTrend([{ date: '2026-11-02', value: 80 }])).toBeNull()
    expect(weeklyTrend([
      { date: '2026-11-02', value: 80 },
      { date: '2026-11-02', value: 81 },
    ])).toBeNull()
  })

  it('la media móvil usa los puntos disponibles al principio', () => {
    const r = movingAverage([1, 2, 3, 4].map((value) => ({ value })), 3)
    expect(r.map((p) => p.avg)).toEqual([1, 1.5, 2, 3])
  })
})

describe('sessionsPerWeek', () => {
  afterEach(() => vi.useRealTimers())

  it('agrupa las sesiones por semana de lunes a domingo', () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    const ws = ['2026-11-10', '2026-11-17', '2026-11-18', '2026-10-01'].map((d) => ({ performed_on: d }) as WorkoutSession)
    expect(sessionsPerWeek(ws, 2)).toEqual([
      { from: '2026-11-09', to: '2026-11-15', count: 1 },
      { from: '2026-11-16', to: '2026-11-22', count: 2 },
    ])
  })
})
