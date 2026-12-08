import { parseISODate } from './format'

/** ¿Está vigente la asignación en la fecha dada? */
export function isActiveOn(a: { start_date: string; end_date: string | null }, date: string): boolean {
  return a.start_date <= date && (!a.end_date || a.end_date >= date)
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
