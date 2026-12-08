import { describe, expect, it } from 'vitest'
import { isActiveOn, movingAverage, weeklyTrend } from './analytics'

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
