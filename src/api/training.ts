import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { unwrap } from '@/lib/errors'
import { toISODate } from '@/lib/format'
import { sortDays } from '@/lib/mesocycle'
import { supabase } from '@/lib/supabase'
import type {
  Exercise,
  Routine,
  RoutineAssignment,
  RoutineDay,
  RoutineDaySkip,
  RoutineExerciseWithExercise,
  RoutineSessionRef,
  SessionSet,
  WeekTarget,
  WorkoutSession,
} from '@/lib/types'

// ---------------------------------------------------------------------------
// Ejercicios
// ---------------------------------------------------------------------------

export function useExercises() {
  return useQuery({
    queryKey: ['exercises'],
    staleTime: 5 * 60_000,
    queryFn: async () => unwrap(await supabase.from('exercises').select('*').order('name')) as Exercise[],
  })
}

export function useExercise(id: string | undefined) {
  return useQuery({
    queryKey: ['exercise', id],
    enabled: !!id,
    queryFn: async () => unwrap(await supabase.from('exercises').select('*').eq('id', id!).single()) as Exercise,
  })
}

export type ExerciseInput = Omit<Exercise, 'id' | 'created_at'> & { id?: string }

export function useSaveExercise() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...ex }: ExerciseInput) => {
      const q = id
        ? supabase.from('exercises').update(ex).eq('id', id).select().single()
        : supabase.from('exercises').insert(ex).select().single()
      return unwrap(await q) as Exercise
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['exercises'] }),
  })
}

export function useDeleteExercise() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('exercises').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['exercises'] }),
  })
}

// ---------------------------------------------------------------------------
// Rutinas (mesociclos)
// ---------------------------------------------------------------------------

export interface RoutineDayWithItems extends RoutineDay {
  items: RoutineExerciseWithExercise[]
}

/** Mesociclo con sus días y, en cada día, sus ejercicios con los objetivos por semana. */
export interface RoutineWithDays extends Routine {
  days: RoutineDayWithItems[]
  /** Sesiones registradas: determinan la semana y el día en curso */
  sessions: RoutineSessionRef[]
  /** Días saltados por el entrenador */
  skips: RoutineDaySkip[]
}

/** Mesociclo visto por el entrenador: incluye su programación (inicio y fin), si la tiene. */
export interface TrainerRoutine extends RoutineWithDays {
  schedule: RoutineAssignment | null
}

const ROUTINE_SELECT = '*, days:routine_days(*, items:routine_exercises(*, exercise:exercises(*))), sessions:workout_sessions(id, day_id, week, performed_on), skips:routine_day_skips(id, day_id, week, created_at)'
const TRAINER_ROUTINE_SELECT = `${ROUTINE_SELECT}, schedule:routine_assignments(*)`

function sortRoutine<T extends RoutineWithDays>(r: T): T {
  return {
    ...r,
    days: sortDays(r.days ?? []).map((d) => ({ ...d, items: [...(d.items ?? [])].sort((a, b) => a.position - b.position) })),
  }
}

/** Todos los ejercicios del mesociclo (de todos los días). */
export const allItems = (r: RoutineWithDays) => r.days.flatMap((d) => d.items)

/** PostgREST devuelve la relación 1:1 como objeto o como array según detecte la unicidad. */
export function single<T>(v: T | T[] | null | undefined): T | null {
  return Array.isArray(v) ? (v[0] ?? null) : (v ?? null)
}

const toTrainerRoutine = (r: TrainerRoutine): TrainerRoutine => sortRoutine({ ...r, schedule: single(r.schedule) })

export function useRoutines() {
  return useQuery({
    queryKey: ['routines'],
    queryFn: async () =>
      (
        unwrap(await supabase.from('routines').select(TRAINER_ROUTINE_SELECT).order('updated_at', { ascending: false })) as TrainerRoutine[]
      ).map(toTrainerRoutine),
  })
}

export function useRoutine(id: string | undefined) {
  return useQuery({
    queryKey: ['routine', id],
    enabled: !!id,
    queryFn: async () =>
      toTrainerRoutine(unwrap(await supabase.from('routines').select(TRAINER_ROUTINE_SELECT).eq('id', id!).single()) as TrainerRoutine),
  })
}

/**
 * Guarda la programación del mesociclo de un cliente (o la elimina si es una plantilla).
 * La fecha de fin la calcula la base de datos cuando se completan todas las sesiones.
 */
async function saveRoutineSchedule(routine: Routine, startDate: string | null, weekdays: number[]) {
  if (routine.client_id && startDate) {
    unwrap(
      await supabase.from('routine_assignments').upsert(
        {
          routine_id: routine.id,
          trainer_id: routine.trainer_id,
          client_id: routine.client_id,
          days_of_week: [...new Set(weekdays)].sort(),
          start_date: startDate,
        },
        { onConflict: 'routine_id' },
      ),
    )
  } else {
    unwrap(await supabase.from('routine_assignments').delete().eq('routine_id', routine.id))
  }
}

export interface RoutineItemInput {
  exercise_id: string
  rest_seconds: number | null
  notes: string | null
  week_targets: WeekTarget[]
}

export interface RoutineDayInput {
  /** id del día si ya existía (se conserva para no perder el enlace con las sesiones hechas) */
  id?: string
  name: string
  weekday: number | null
  items: RoutineItemInput[]
}

const weekdaysOf = (days: { weekday: number | null }[]) => days.flatMap((d) => (d.weekday ? [d.weekday] : []))

async function insertItems(routineId: string, dayId: string, items: RoutineItemInput[]) {
  if (!items.length) return
  unwrap(
    await supabase.from('routine_exercises').insert(items.map((it, j) => ({ ...it, routine_id: routineId, day_id: dayId, position: j }))),
  )
}

async function insertDay(routineId: string, position: number, d: RoutineDayInput) {
  const day = unwrap(
    await supabase.from('routine_days').insert({ routine_id: routineId, position, name: d.name, weekday: d.weekday }).select().single(),
  ) as RoutineDay
  await insertItems(routineId, day.id, d.items)
}

export function useSaveRoutine() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      id?: string
      trainer_id: string
      client_id: string | null
      name: string
      description: string | null
      weeks: number
      days: RoutineDayInput[]
      start_date: string | null
    }) => {
      const { id, days, start_date, ...fields } = input
      const routine = unwrap(
        await (id
          ? supabase.from('routines').update(fields).eq('id', id).select().single()
          : supabase.from('routines').insert(fields).select().single()),
      ) as Routine

      if (!id) {
        for (const [i, d] of days.entries()) await insertDay(routine.id, i, d)
      } else {
        // Se conservan los días existentes (las sesiones registradas apuntan a ellos),
        // se eliminan los quitados y se crean los nuevos. Los ejercicios se reescriben.
        const keep = days.flatMap((d) => (d.id ? [d.id] : []))
        const existing = unwrap(await supabase.from('routine_days').select('id').eq('routine_id', routine.id)) as { id: string }[]
        const removed = existing.map((d) => d.id).filter((x) => !keep.includes(x))
        if (removed.length) unwrap(await supabase.from('routine_days').delete().in('id', removed))
        unwrap(await supabase.from('routine_exercises').delete().eq('routine_id', routine.id))
        // Se liberan antes los días de la semana para poder intercambiarlos sin chocar con el índice único.
        if (keep.length) unwrap(await supabase.from('routine_days').update({ weekday: null }).in('id', keep))
        for (const [i, d] of days.entries()) {
          if (!d.id) {
            await insertDay(routine.id, i, d)
            continue
          }
          unwrap(await supabase.from('routine_days').update({ position: i, name: d.name, weekday: d.weekday }).eq('id', d.id))
          await insertItems(routine.id, d.id, d.items)
        }
      }
      await saveRoutineSchedule(routine, start_date, weekdaysOf(days))
      return routine
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['routines'] })
      qc.invalidateQueries({ queryKey: ['routine', r.id] })
      qc.invalidateQueries({ queryKey: ['routine-assignments'] })
    },
  })
}

/** Copia un mesociclo (con sus días y ejercicios) para otro cliente o como plantilla. */
export function useDuplicateRoutine() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ source, clientId, name }: { source: TrainerRoutine; clientId: string | null; name: string }) => {
      const routine = unwrap(
        await supabase
          .from('routines')
          .insert({ trainer_id: source.trainer_id, client_id: clientId, name, description: source.description, weeks: source.weeks })
          .select()
          .single(),
      ) as Routine
      for (const [i, d] of source.days.entries()) {
        await insertDay(routine.id, i, {
          name: d.name,
          weekday: d.weekday,
          items: d.items.map((it) => ({ exercise_id: it.exercise_id, rest_seconds: it.rest_seconds, notes: it.notes, week_targets: it.week_targets })),
        })
      }
      if (clientId) await saveRoutineSchedule(routine, toISODate(), weekdaysOf(source.days))
      return routine
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['routines'] })
      qc.invalidateQueries({ queryKey: ['routine-assignments'] })
    },
  })
}

export function useDeleteRoutine() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('routines').delete().eq('id', id)),
    // El mesociclo borrado no se vuelve a pedir: ya no existe.
    onSuccess: (_d, id) => qc.invalidateQueries({ predicate: (q) => !(q.queryKey[0] === 'routine' && q.queryKey[1] === id) }),
  })
}

// ---------------------------------------------------------------------------
// Asignación de rutinas
// ---------------------------------------------------------------------------

export interface AssignmentWithRoutine extends RoutineAssignment {
  routine: RoutineWithDays
}

export function useRoutineAssignments(filter: { clientId?: string; routineId?: string }) {
  return useQuery({
    queryKey: ['routine-assignments', filter],
    enabled: !!(filter.clientId || filter.routineId),
    queryFn: async () => {
      let q = supabase
        .from('routine_assignments')
        .select(`*, routine:routines(${ROUTINE_SELECT})`)
        .order('start_date', { ascending: false })
      if (filter.clientId) q = q.eq('client_id', filter.clientId)
      if (filter.routineId) q = q.eq('routine_id', filter.routineId)
      const rows = unwrap(await q) as AssignmentWithRoutine[]
      return rows.filter((r) => r.routine).map((r) => ({ ...r, routine: sortRoutine(r.routine) }))
    },
  })
}

// ---------------------------------------------------------------------------
// Sesiones de entrenamiento
// ---------------------------------------------------------------------------

export interface SessionWithSets extends WorkoutSession {
  sets: SessionSet[]
}

export function useSessions(clientId: string | undefined, opts: { from?: string; limit?: number } = {}) {
  return useQuery({
    queryKey: ['sessions', clientId, opts],
    enabled: !!clientId,
    queryFn: async () => {
      let q = supabase
        .from('workout_sessions')
        .select('*, sets:session_sets(*)')
        .eq('client_id', clientId!)
        .order('performed_on', { ascending: false })
        .order('created_at', { ascending: false })
      if (opts.from) q = q.gte('performed_on', opts.from)
      if (opts.limit) q = q.limit(opts.limit)
      const rows = unwrap(await q) as SessionWithSets[]
      return rows.map((s) => ({
        ...s,
        sets: [...s.sets].sort((a, b) => a.exercise_name.localeCompare(b.exercise_name) || a.set_number - b.set_number),
      }))
    },
  })
}

/** Las sesiones determinan el progreso del mesociclo: hay que refrescar también sus vistas. */
function invalidateSessions(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['sessions'] })
  qc.invalidateQueries({ queryKey: ['feedback'] })
  qc.invalidateQueries({ queryKey: ['routine-assignments'] })
  qc.invalidateQueries({ queryKey: ['routines'] })
  qc.invalidateQueries({ queryKey: ['routine'] })
}

export function useLogSession() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      session: Omit<WorkoutSession, 'id' | 'created_at'>
      sets: Omit<SessionSet, 'id' | 'session_id'>[]
    }) => {
      const session = unwrap(await supabase.from('workout_sessions').insert(input.session).select().single()) as WorkoutSession
      if (input.sets.length) {
        const res = await supabase.from('session_sets').insert(input.sets.map((s) => ({ ...s, session_id: session.id })))
        if (res.error) {
          await supabase.from('workout_sessions').delete().eq('id', session.id)
          throw res.error
        }
      }
      return session
    },
    onSuccess: () => invalidateSessions(qc),
  })
}

/** Corrige una sesión ya registrada: primero añade las series nuevas y luego quita las antiguas para no perder datos si algo falla. */
export function useUpdateSession() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      id: string
      oldSetIds: string[]
      session: Pick<WorkoutSession, 'performed_on' | 'perceived_effort' | 'notes'>
      sets: Omit<SessionSet, 'id' | 'session_id'>[]
    }) => {
      unwrap(await supabase.from('workout_sessions').update(input.session).eq('id', input.id))
      if (input.sets.length) unwrap(await supabase.from('session_sets').insert(input.sets.map((s) => ({ ...s, session_id: input.id }))))
      if (input.oldSetIds.length) unwrap(await supabase.from('session_sets').delete().in('id', input.oldSetIds))
    },
    onSuccess: () => invalidateSessions(qc),
  })
}

/** El entrenador salta un día de una semana para que el mesociclo pueda seguir. */
export function useSkipDay() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { routine_id: string; day_id: string; week: number }) => unwrap(await supabase.from('routine_day_skips').insert(input)),
    onSuccess: () => invalidateSessions(qc),
  })
}

export function useUndoSkip() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('routine_day_skips').delete().eq('id', id)),
    onSuccess: () => invalidateSessions(qc),
  })
}

export function useDeleteSession() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('workout_sessions').delete().eq('id', id)),
    onSuccess: () => invalidateSessions(qc),
  })
}
