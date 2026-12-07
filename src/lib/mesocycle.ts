// Utilidades de mesociclo: progreso, objetivos por semana y progresión automática.
import { formatNumber, repsLabel } from './format'
import type { RoutineDay, RoutineDaySkip, RoutineExercise, RoutineSessionRef, WeekTarget } from './types'

export const MAX_WEEKS = 16

export interface MesoProgress {
  /** Semana en curso: la primera con días sin completar (la última si está terminado) */
  currentWeek: number
  /** Siguiente día por hacer en la semana en curso */
  nextDay: string | null
  finished: boolean
  completed: number
  total: number
  /** Sesión registrada de este día en esta semana */
  sessionFor: (week: number, dayId: string) => RoutineSessionRef | undefined
  /** ¿Lo ha saltado el entrenador (y no se llegó a hacer)? */
  isSkipped: (week: number, dayId: string) => boolean
  /** ¿Están hechos o saltados todos los días de la semana? */
  weekDone: (week: number) => boolean
}

/** Progreso del mesociclo: se avanza al completar las sesiones, no por calendario. */
export function mesoProgress(routine: {
  weeks: number
  days: Pick<RoutineDay, 'id' | 'position'>[]
  sessions?: RoutineSessionRef[]
  skips?: Pick<RoutineDaySkip, 'day_id' | 'week'>[]
}): MesoProgress {
  const days = sortDays(routine.days)
  const byKey = new Map((routine.sessions ?? []).flatMap((s) => (s.day_id && s.week ? [[`${s.week}:${s.day_id}`, s] as const] : [])))
  const sessionFor = (week: number, dayId: string) => byKey.get(`${week}:${dayId}`)
  const skips = new Set((routine.skips ?? []).map((k) => `${k.week}:${k.day_id}`))
  const isSkipped = (week: number, dayId: string) => !sessionFor(week, dayId) && skips.has(`${week}:${dayId}`)
  const resolved = (week: number, dayId: string) => !!sessionFor(week, dayId) || isSkipped(week, dayId)
  const weekDone = (week: number) => days.length > 0 && days.every((d) => resolved(week, d.id))
  const weeks = Array.from({ length: routine.weeks }, (_, i) => i + 1)
  const pending = weeks.find((w) => !weekDone(w))
  const finished = days.length > 0 && pending === undefined
  const currentWeek = pending ?? routine.weeks
  const total = routine.weeks * days.length
  const completed = weeks.reduce((a, w) => a + days.filter((d) => resolved(w, d.id)).length, 0)
  return {
    currentWeek,
    nextDay: finished ? null : (days.find((d) => !resolved(currentWeek, d.id))?.id ?? null),
    finished,
    completed,
    total,
    sessionFor,
    isSkipped,
    weekDone,
  }
}

/** Objetivo de un ejercicio en una semana (si faltan semanas, se usa la última definida). */
export function targetFor(item: Pick<RoutineExercise, 'week_targets'>, week: number): WeekTarget {
  const t = item.week_targets
  return t[Math.min(Math.max(week, 1), t.length) - 1] ?? { sets: 1 }
}

/** Ajusta la lista de objetivos a `weeks` semanas: recorta o repite la última. */
export function resizeTargets(targets: WeekTarget[], weeks: number): WeekTarget[] {
  const base = targets.length ? targets : [{ sets: 3, reps_min: 8, reps_max: 12 }]
  return Array.from({ length: weeks }, (_, i) => ({ ...(base[i] ?? base[base.length - 1]) }))
}

export const dayLetter = (position: number) => String.fromCharCode(65 + (position % 26))

/** Días ordenados por posición. */
export const sortDays = <T extends Pick<RoutineDay, 'position'>>(days: T[]) => [...days].sort((a, b) => a.position - b.position)

/** Texto compacto del objetivo: «4 × 8–10 · 62,5 kg · RIR 2». */
export function targetLabel(t: WeekTarget): string {
  const parts = [`${t.sets} × ${repsLabel(t.reps_min ?? null, t.reps_max ?? null)}`]
  if (t.weight_kg != null) parts.push(`${formatNumber(t.weight_kg)} kg`)
  if (t.rir != null) parts.push(`RIR ${t.rir}`)
  return parts.join(' · ')
}

export interface Progression {
  /** kg que se suman cada semana (puede ser negativo) */
  kgPerWeek: number
  /** repeticiones que se suman cada semana a mín. y máx. */
  repsPerWeek: number
  /** cada cuántas semanas se añade una serie (0 = nunca) */
  addSetEvery: number
  /** RIR de la primera y última semana de carga (se reparte de forma lineal) */
  rirFrom: number | null
  rirTo: number | null
  /** La última semana es de descarga */
  deload: boolean
  /** Porcentaje del peso de la semana anterior en la descarga */
  deloadPct: number
}

export const DEFAULT_PROGRESSION: Progression = {
  kgPerWeek: 2.5,
  repsPerWeek: 0,
  addSetEvery: 0,
  rirFrom: null,
  rirTo: null,
  deload: false,
  deloadPct: 60,
}

const roundKg = (kg: number, step = 0.25) => Math.max(0, Math.round(kg / step) * step)
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** Genera los objetivos de todas las semanas a partir de la semana 1 y una regla de progresión. */
export function applyProgression(base: WeekTarget, weeks: number, p: Progression): WeekTarget[] {
  const loadWeeks = p.deload && weeks > 1 ? weeks - 1 : weeks
  const out: WeekTarget[] = []
  for (let i = 0; i < loadWeeks; i++) {
    const rir =
      p.rirFrom != null && p.rirTo != null
        ? Math.round(loadWeeks > 1 ? p.rirFrom + ((p.rirTo - p.rirFrom) * i) / (loadWeeks - 1) : p.rirFrom)
        : (base.rir ?? null)
    out.push({
      sets: clamp(base.sets + (p.addSetEvery > 0 ? Math.floor(i / p.addSetEvery) : 0), 1, 20),
      reps_min: base.reps_min != null ? clamp(base.reps_min + p.repsPerWeek * i, 1, 100) : null,
      reps_max: base.reps_max != null ? clamp(base.reps_max + p.repsPerWeek * i, 1, 100) : null,
      weight_kg: base.weight_kg != null ? roundKg(base.weight_kg + p.kgPerWeek * i) : null,
      rir: rir != null ? clamp(rir, 0, 10) : null,
    })
  }
  if (loadWeeks < weeks) {
    const last = out[out.length - 1] ?? base
    out.push({
      sets: Math.max(1, Math.ceil(last.sets * 0.6)),
      reps_min: last.reps_min ?? null,
      reps_max: last.reps_max ?? null,
      weight_kg: last.weight_kg != null ? roundKg((last.weight_kg * p.deloadPct) / 100, 2.5) : null,
      rir: last.rir != null ? Math.min(10, last.rir + 2) : null,
    })
  }
  return out
}

/** Series totales de un día en una semana. */
export const daySets = (items: Pick<RoutineExercise, 'week_targets'>[], week: number) =>
  items.reduce((a, it) => a + targetFor(it, week).sets, 0)

const WD = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

/** «Lun · Torso, Mar · Pierna…» */
export const daysLabel = (days: Pick<RoutineDay, 'name' | 'weekday'>[]) =>
  days.map((d) => (d.weekday ? `${WD[d.weekday - 1]} · ${d.name}` : d.name)).join(', ')

/** «4 días · 6 semanas» */
export const mesoSize = (days: number, weeks: number) =>
  `${days} ${days === 1 ? 'día' : 'días'} · ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}`
