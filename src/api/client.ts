import { useNutritionAssignments } from '@/api/nutrition'
import { isActiveOn } from '@/lib/analytics'
import { toISODate } from '@/lib/format'

/** Plan nutricional vigente más reciente del cliente. */
export function useCurrentPlan(clientId: string) {
  const q = useNutritionAssignments({ clientId })
  const today = toISODate()
  const current = (q.data ?? []).filter((a) => isActiveOn(a, today)).sort((a, b) => b.start_date.localeCompare(a.start_date))[0]
  return { ...q, current }
}
