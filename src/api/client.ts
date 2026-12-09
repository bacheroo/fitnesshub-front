import { useNutritionAssignments } from './nutrition'
import { useRoutineAssignments, type AssignmentWithRoutine, type RoutineDayWithItems } from './training'
import { isActiveOn } from '@/lib/analytics'
import { toISODate } from '@/lib/format'
import { mesoProgress, type MesoProgress } from '@/lib/mesocycle'

/** Plan nutricional vigente más reciente del cliente. */
export function useCurrentPlan(clientId: string) {
  const q = useNutritionAssignments({ clientId })
  const today = toISODate()
  const current = (q.data ?? []).filter((a) => isActiveOn(a, today)).sort((a, b) => b.start_date.localeCompare(a.start_date))[0]
  return { ...q, current }
}

/** Mesociclos vigentes del cliente. */
export function useActiveRoutines(clientId: string) {
  const q = useRoutineAssignments({ clientId })
  const today = toISODate()
  return { ...q, active: (q.data ?? []).filter((a) => isActiveOn(a, today)) }
}

export interface NextTraining {
  assignment: AssignmentWithRoutine
  progress: MesoProgress
  day: RoutineDayWithItems | null
  week: number
}

/** Siguiente día por hacer de cada mesociclo vigente. */
export function nextTrainings(active: AssignmentWithRoutine[]): NextTraining[] {
  return active.map((assignment) => {
    const progress = mesoProgress(assignment.routine)
    return {
      assignment,
      progress,
      day: assignment.routine.days.find((d) => d.id === progress.nextDay) ?? null,
      week: progress.currentWeek,
    }
  })
}
