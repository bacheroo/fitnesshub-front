import { describe, expect, it } from 'vitest'
import { applyProgression, DEFAULT_PROGRESSION, daySets, mesoProgress, resizeTargets, targetFor, targetLabel } from './mesocycle'
import type { RoutineSessionRef, WeekTarget } from './types'

const days = [
  { id: 'b', position: 1 },
  { id: 'a', position: 0 },
]
const session = (week: number, day_id: string): RoutineSessionRef => ({ id: `${week}${day_id}`, day_id, week, performed_on: '2026-11-10' })

describe('mesoProgress', () => {
  it('sin sesiones empieza en la semana 1 por el primer día', () => {
    const p = mesoProgress({ weeks: 2, days })
    expect(p).toMatchObject({ currentWeek: 1, nextDay: 'a', finished: false, completed: 0, total: 4 })
  })

  it('avanza al siguiente día al completar una sesión', () => {
    const p = mesoProgress({ weeks: 2, days, sessions: [session(1, 'a')] })
    expect(p.nextDay).toBe('b')
    expect(p.completed).toBe(1)
  })

  it('un día saltado cuenta como resuelto y la semana avanza', () => {
    const p = mesoProgress({ weeks: 2, days, sessions: [session(1, 'a')], skips: [{ week: 1, day_id: 'b' }] })
    expect(p.isSkipped(1, 'b')).toBe(true)
    expect(p.weekDone(1)).toBe(true)
    expect(p).toMatchObject({ currentWeek: 2, nextDay: 'a', completed: 2 })
  })

  it('si el día saltado se llegó a hacer, cuenta como hecho y no como saltado', () => {
    const p = mesoProgress({ weeks: 1, days, sessions: [session(1, 'a')], skips: [{ week: 1, day_id: 'a' }] })
    expect(p.isSkipped(1, 'a')).toBe(false)
    expect(p.sessionFor(1, 'a')?.id).toBe('1a')
  })

  it('con todos los días hechos el mesociclo termina', () => {
    const p = mesoProgress({ weeks: 1, days, sessions: [session(1, 'a'), session(1, 'b')] })
    expect(p).toMatchObject({ finished: true, nextDay: null, currentWeek: 1, completed: 2, total: 2 })
  })

  it('un mesociclo sin días no se da por terminado', () => {
    const p = mesoProgress({ weeks: 3, days: [] })
    expect(p).toMatchObject({ finished: false, total: 0, nextDay: null })
  })

  it('ignora sesiones sin día o semana', () => {
    const p = mesoProgress({ weeks: 1, days, sessions: [{ id: 'x', day_id: null, week: null, performed_on: '2026-11-10' }] })
    expect(p.completed).toBe(0)
  })
})

describe('targetFor y resizeTargets', () => {
  const t1: WeekTarget = { sets: 3, reps_min: 8, reps_max: 10 }
  const t2: WeekTarget = { sets: 4, reps_min: 8, reps_max: 10 }

  it('usa la última semana definida si se pide una posterior', () => {
    expect(targetFor({ week_targets: [t1, t2] }, 5)).toBe(t2)
  })

  it('las semanas fuera de rango por abajo usan la primera', () => {
    expect(targetFor({ week_targets: [t1, t2] }, 0)).toBe(t1)
  })

  it('sin objetivos devuelve una serie por defecto', () => {
    expect(targetFor({ week_targets: [] }, 1)).toEqual({ sets: 1 })
  })

  it('al ampliar repite la última semana como copia independiente', () => {
    const r = resizeTargets([t1, t2], 3)
    expect(r).toEqual([t1, t2, t2])
    expect(r[2]).not.toBe(t2)
  })

  it('al reducir recorta las semanas sobrantes', () => {
    expect(resizeTargets([t1, t2], 1)).toEqual([t1])
  })

  it('sin objetivos previos crea 3 × 8-12', () => {
    expect(resizeTargets([], 2)).toEqual([
      { sets: 3, reps_min: 8, reps_max: 12 },
      { sets: 3, reps_min: 8, reps_max: 12 },
    ])
  })
})

describe('applyProgression', () => {
  const base: WeekTarget = { sets: 3, reps_min: 8, reps_max: 10, weight_kg: 60, rir: 2 }

  it('suma kg cada semana y mantiene el resto', () => {
    const r = applyProgression(base, 4, DEFAULT_PROGRESSION)
    expect(r.map((t) => t.weight_kg)).toEqual([60, 62.5, 65, 67.5])
    expect(r.every((t) => t.sets === 3 && t.rir === 2)).toBe(true)
  })

  it('suma repeticiones a mínimo y máximo', () => {
    const r = applyProgression(base, 3, { ...DEFAULT_PROGRESSION, kgPerWeek: 0, repsPerWeek: 1 })
    expect(r.map((t) => [t.reps_min, t.reps_max])).toEqual([
      [8, 10],
      [9, 11],
      [10, 12],
    ])
  })

  it('añade una serie cada N semanas', () => {
    const r = applyProgression(base, 4, { ...DEFAULT_PROGRESSION, addSetEvery: 2 })
    expect(r.map((t) => t.sets)).toEqual([3, 3, 4, 4])
  })

  it('reparte el RIR de forma lineal entre la primera y la última semana', () => {
    const r = applyProgression(base, 3, { ...DEFAULT_PROGRESSION, rirFrom: 3, rirTo: 1 })
    expect(r.map((t) => t.rir)).toEqual([3, 2, 1])
  })

  it('la semana de descarga reduce series, peso y esfuerzo', () => {
    const r = applyProgression(base, 4, { ...DEFAULT_PROGRESSION, deload: true, deloadPct: 60 })
    expect(r).toHaveLength(4)
    expect(r.slice(0, 3).map((t) => t.weight_kg)).toEqual([60, 62.5, 65])
    // 60 % de 65 kg = 39 kg, redondeado a 2,5 kg; 60 % de 3 series = 1,8 → 2; RIR + 2
    expect(r[3]).toEqual({ sets: 2, reps_min: 8, reps_max: 10, weight_kg: 40, rir: 4 })
  })

  it('con una sola semana no hay descarga', () => {
    const r = applyProgression(base, 1, { ...DEFAULT_PROGRESSION, deload: true })
    expect(r).toEqual([{ ...base }])
  })

  it('redondea el peso a 0,25 kg y nunca baja de 0', () => {
    expect(applyProgression({ ...base, weight_kg: 61.1 }, 1, DEFAULT_PROGRESSION)[0].weight_kg).toBe(61)
    const r = applyProgression({ ...base, weight_kg: 40 }, 3, { ...DEFAULT_PROGRESSION, kgPerWeek: -30 })
    expect(r.map((t) => t.weight_kg)).toEqual([40, 10, 0])
  })

  it('limita series a 1–20 y RIR a 0–10', () => {
    const r = applyProgression({ ...base, sets: 19 }, 3, { ...DEFAULT_PROGRESSION, addSetEvery: 1, rirFrom: 12, rirTo: 12 })
    expect(r.map((t) => t.sets)).toEqual([19, 20, 20])
    expect(r.every((t) => t.rir === 10)).toBe(true)
  })

  it('respeta los campos vacíos de la semana base', () => {
    const r = applyProgression({ sets: 3 }, 2, DEFAULT_PROGRESSION)
    expect(r[1]).toEqual({ sets: 3, reps_min: null, reps_max: null, weight_kg: null, rir: null })
  })
})

describe('daySets y targetLabel', () => {
  it('suma las series de un día en la semana indicada', () => {
    const items = [{ week_targets: [{ sets: 3 }, { sets: 4 }] }, { week_targets: [{ sets: 2 }] }]
    expect(daySets(items, 1)).toBe(5)
    expect(daySets(items, 2)).toBe(6)
  })

  it('compone el texto del objetivo', () => {
    expect(targetLabel({ sets: 4, reps_min: 8, reps_max: 10, weight_kg: 62.5, rir: 2 })).toBe('4 × 8-10 · 62,5 kg · RIR 2')
    expect(targetLabel({ sets: 3, reps_min: 12, reps_max: 12 })).toBe('3 × 12')
  })
})
