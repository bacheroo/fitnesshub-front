// Utilidades de mesociclo: semana actual, objetivos por semana y progresión automática.
import { addDays, daysBetween, formatNumber, isoWeekday, parseISODate, repsLabel, startOfWeek, toISODate } from './format'
import type { RoutineDay, RoutineExercise, WeekTarget } from './types'

export const MAX_WEEKS = 16

/** Lunes de la semana en que empieza el mesociclo: las semanas van de lunes a domingo. */
export function mesoStart(startDate: string): string {
  return toISODate(startOfWeek(parseISODate(startDate)))
}

/** Último día (domingo) de un mesociclo de `weeks` semanas. */
export function mesoEnd(startDate: string, weeks: number): string {
  return toISODate(addDays(parseISODate(mesoStart(startDate)), weeks * 7 - 1))
}

/**
 * Semana del mesociclo (1…weeks) que corresponde a una fecha. Antes del inicio devuelve 1;
 * pasada la última semana se mantiene la última (los objetivos siguen vigentes).
 */
export function mesoWeek(startDate: string, weeks: number, date: string = toISODate()): number {
  const n = Math.floor(daysBetween(mesoStart(startDate), date) / 7) + 1
  return Math.min(Math.max(n, 1), Math.max(weeks, 1))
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

/** Día del mesociclo programado para una fecha, si lo hay. */
export function dayOn<T extends Pick<RoutineDay, 'weekday'>>(days: T[], date: Date = new Date()): T | undefined {
  const wd = isoWeekday(date)
  return days.find((d) => d.weekday === wd)
}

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
