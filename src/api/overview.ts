import { useQuery } from '@tanstack/react-query'
import type { AdherenceAssignment } from '@/lib/analytics'
import { unwrap } from '@/lib/errors'
import { addDays, toISODate } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import type { BodyMeasurement, MealLog, NutritionAssignment, RoutineAssignment, WorkoutSession } from '@/lib/types'

export interface ClientsOverview {
  sessions: WorkoutSession[]
  measurements: BodyMeasurement[]
  meals: MealLog[]
  routineAssignments: (RoutineAssignment & AdherenceAssignment)[]
  nutritionAssignments: NutritionAssignment[]
}

/** Actividad reciente de todos los clientes del entrenador en pocas consultas (RLS filtra por vínculo activo). */
export function useClientsOverview(clientIds: string[]) {
  const from = toISODate(addDays(new Date(), -28))
  return useQuery({
    queryKey: ['overview', clientIds, from],
    enabled: clientIds.length > 0,
    queryFn: async (): Promise<ClientsOverview> => {
      const [sessions, measurements, meals, ra, na] = await Promise.all([
        supabase.from('workout_sessions').select('*').in('client_id', clientIds).gte('performed_on', from).order('performed_on', { ascending: false }),
        supabase.from('body_measurements').select('*').in('client_id', clientIds).gte('measured_on', from).order('measured_on', { ascending: false }),
        supabase.from('meal_logs').select('*').in('client_id', clientIds).gte('logged_on', toISODate(addDays(new Date(), -7))),
        supabase
          .from('routine_assignments')
          .select('*, routine:routines(weeks, days:routine_days(id, position, weekday), sessions:workout_sessions(id, day_id, week, performed_on), skips:routine_day_skips(id, day_id, week, created_at))')
          .in('client_id', clientIds),
        supabase.from('nutrition_assignments').select('*').in('client_id', clientIds),
      ])
      return {
        sessions: unwrap(sessions) as WorkoutSession[],
        measurements: unwrap(measurements) as BodyMeasurement[],
        meals: unwrap(meals) as MealLog[],
        routineAssignments: unwrap(ra) as ClientsOverview['routineAssignments'],
        nutritionAssignments: unwrap(na) as NutritionAssignment[],
      }
    },
  })
}
