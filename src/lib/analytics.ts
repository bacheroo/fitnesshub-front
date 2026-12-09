import { addDays, parseISODate, startOfWeek, toISODate } from './format'
import type { RoutineDay, RoutineDaySkip, RoutineSessionRef, WorkoutSession } from './types'

/** ¿Está vigente la asignación en la fecha dada? */
export function isActiveOn(a: { start_date: string; end_date: string | null }, date: string): boolean {
  return a.start_date <= date && (!a.end_date || a.end_date >= date)
}

/** Lo que necesita el cálculo de la adherencia de cada mesociclo asignado. */
export interface AdherenceAssignment {
  start_date: string
  end_date: string | null
  routine: {
    days: Pick<RoutineDay, 'id'>[]
    sessions?: RoutineSessionRef[]
    skips?: Pick<RoutineDaySkip, 'day_id' | 'created_at'>[]
  } | null
}

export interface Adherence {
  /** Sesiones que tocaban en el periodo */
  planned: number
  /** Sesiones hechas de esas (cada semana cuenta hasta lo que tocaba) */
  done: number
  /** null si todavía no tocaba ninguna */
  pct: number | null
}

/**
 * Adherencia de las últimas N semanas (de lunes a domingo). Cada semana tocan tantas sesiones como
 * días tiene el mesociclo, con o sin día fijo, menos los que el entrenador haya saltado.
 * La semana en curso, y las que el mesociclo solo cubre en parte, no penalizan:
 * únicamente suman lo que ya se ha hecho.
 */
export function adherence(assignments: AdherenceAssignment[], weeks = 4, now: Date = new Date()): Adherence {
  const today = toISODate(now)
  const thisMonday = startOfWeek(now)
  let planned = 0
  let done = 0

  for (const a of assignments) {
    const r = a.routine
    if (!r?.days.length) continue
    const ids = new Set(r.days.map((d) => d.id))
    const sessions = (r.sessions ?? []).filter((s) => s.day_id && ids.has(s.day_id) && s.performed_on >= a.start_date && s.performed_on <= today)
    const skips = (r.skips ?? []).filter((k) => ids.has(k.day_id)).map((k) => toISODate(new Date(k.created_at)))

    for (let i = weeks - 1; i >= 0; i--) {
      const monday = addDays(thisMonday, -7 * i)
      const from = toISODate(monday)
      const to = toISODate(addDays(monday, 6))
      if (to < a.start_date || (a.end_date && from > a.end_date)) continue

      const inWeek = sessions.filter((s) => s.performed_on >= from && s.performed_on <= to).length
      const wholeWeek = from >= a.start_date && to < today && (!a.end_date || to <= a.end_date)
      const skipped = skips.filter((on) => on >= from && on <= to).length
      const expected = wholeWeek ? Math.max(r.days.length - skipped, 0) : Math.min(inWeek, r.days.length)

      planned += expected
      done += Math.min(inWeek, expected)
    }
  }

  return { planned, done, pct: planned ? Math.round((done / planned) * 100) : null }
}

/** Número de sesiones por semana (últimas N semanas), para la gráfica de actividad. */
export function sessionsPerWeek(sessions: WorkoutSession[], weeks = 8) {
  const start = startOfWeek(addDays(new Date(), -7 * (weeks - 1)))
  const buckets = Array.from({ length: weeks }, (_, i) => {
    const s = addDays(start, i * 7)
    return { from: toISODate(s), to: toISODate(addDays(s, 6)), count: 0 }
  })
  for (const s of sessions) {
    const b = buckets.find((x) => s.performed_on >= x.from && s.performed_on <= x.to)
    if (b) b.count++
  }
  return buckets
}

/** Tendencia lineal simple (pendiente por semana) para resaltar tendencias frente a valores aislados. */
export function weeklyTrend(points: { date: string; value: number }[]): number | null {
  if (points.length < 2) return null
  const xs = points.map((p) => parseISODate(p.date).getTime() / (7 * 86_400_000))
  const ys = points.map((p) => p.value)
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length
  const my = ys.reduce((a, b) => a + b, 0) / ys.length
  let num = 0
  let den = 0
  for (let i = 0; i < xs.length; i++) {
    num += (xs[i] - mx) * (ys[i] - my)
    den += (xs[i] - mx) ** 2
  }
  return den ? num / den : null
}

/** Media móvil para suavizar la serie mostrada en las gráficas. */
export function movingAverage<T extends { value: number }>(points: T[], window = 3): (T & { avg: number })[] {
  return points.map((p, i) => {
    const slice = points.slice(Math.max(0, i - window + 1), i + 1)
    return { ...p, avg: slice.reduce((a, x) => a + x.value, 0) / slice.length }
  })
}
