const dateFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
const shortFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })
const longFmt = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })

/** Fecha local en formato YYYY-MM-DD (sin desfase por zona horaria). */
export function toISODate(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseISODate(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

const toDate = (s: string) => (s.length <= 10 ? parseISODate(s) : new Date(s))
export const formatDate = (s: string) => dateFmt.format(toDate(s))
export const formatShort = (s: string) => shortFmt.format(toDate(s))
export const formatLong = (d: Date) => longFmt.format(d)

/** Día de la semana ISO: 1 = lunes … 7 = domingo. */
export const isoWeekday = (d: Date = new Date()) => ((d.getDay() + 6) % 7) + 1

export function startOfWeek(d: Date = new Date()): Date {
  return addDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), -(isoWeekday(d) - 1))
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86_400_000)
}

export function formatNumber(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—'
  return new Intl.NumberFormat('es-ES', { maximumFractionDigits: digits }).format(n)
}

/** Serie realizada: «60 kg × 8 (RIR 2)». */
export function setLabel(s: { weight_kg: number | null; reps: number | null; rir?: number | null }): string {
  return `${formatNumber(s.weight_kg)} kg × ${s.reps ?? '—'}${s.rir != null ? ` (RIR ${s.rir})` : ''}`
}

export function repsLabel(min: number | null, max: number | null): string {
  if (min && max && min !== max) return `${min}-${max}`
  return String(min ?? max ?? '—')
}

export function restLabel(seconds: number | null): string {
  if (!seconds) return 'Sin descanso'
  if (seconds < 60) return `${seconds} s`
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return s ? `${m} min ${s} s` : `${m} min`
}

export function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || '?'
  )
}

/** Convierte el valor de un input numérico en number | null. */
export function numOrNull(v: string | number | null | undefined): number | null {
  if (v === '' || v === null || v === undefined) return null
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}
