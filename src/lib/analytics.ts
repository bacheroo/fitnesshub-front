/** ¿Está vigente la asignación en la fecha dada? */
export function isActiveOn(a: { start_date: string; end_date: string | null }, date: string): boolean {
  return a.start_date <= date && (!a.end_date || a.end_date >= date)
}
