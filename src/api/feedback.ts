import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { NutritionAssignmentWithPlan } from './nutrition'
import type { SessionWithSets } from './training'
import { unwrap } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import type { BodyMeasurement, FeedbackComment, FeedbackTarget } from '@/lib/types'

export interface FeedbackData {
  sessions: SessionWithSets[]
  plans: NutritionAssignmentWithPlan[]
  measurements: BodyMeasurement[]
  comments: FeedbackComment[]
}

// Por cliente, para que uno muy activo no deje fuera lo último de los demás.
const SESSIONS_PER_CLIENT = 100
const MEASUREMENTS_PER_CLIENT = 30

async function clientRecords(clientId: string) {
  const [sessions, plans, measurements] = await Promise.all([
    supabase.from('workout_sessions').select('*, sets:session_sets(*)').eq('client_id', clientId).order('performed_on', { ascending: false }).order('created_at', { ascending: false }).limit(SESSIONS_PER_CLIENT),
    supabase.from('nutrition_assignments').select('*, plan:nutrition_plans(*, meals:nutrition_plan_meals(*, recipe:recipes(*)))').eq('client_id', clientId).order('start_date', { ascending: false }),
    supabase.from('body_measurements').select('*').eq('client_id', clientId).order('measured_on', { ascending: false }).limit(MEASUREMENTS_PER_CLIENT),
  ])
  return {
    sessions: unwrap(sessions) as SessionWithSets[],
    plans: unwrap(plans) as NutritionAssignmentWithPlan[],
    measurements: unwrap(measurements) as BodyMeasurement[],
  }
}

/** Registros comentables de uno o varios clientes y sus conversaciones (RLS filtra por vínculo). */
export function useFeedback(clientIds: string[]) {
  return useQuery({
    queryKey: ['feedback', clientIds],
    enabled: clientIds.length > 0,
    refetchOnMount: 'always', // sin tiempo real: los mensajes nuevos aparecen al abrir la sección
    queryFn: async (): Promise<FeedbackData> => {
      const [records, comments] = await Promise.all([
        Promise.all(clientIds.map(clientRecords)),
        supabase.from('feedback_comments').select('*').in('client_id', clientIds).order('created_at'),
      ])
      return {
        sessions: records
          .flatMap((r) => r.sessions)
          .map((x) => ({ ...x, sets: [...x.sets].sort((a, b) => a.exercise_name.localeCompare(b.exercise_name) || a.set_number - b.set_number) })),
        plans: records.flatMap((r) => r.plans),
        measurements: records.flatMap((r) => r.measurements),
        comments: unwrap(comments) as FeedbackComment[],
      }
    },
  })
}

/** Mensajes de la otra persona aún sin leer, para el contador del menú. */
export function useFeedbackUnread(userId: string) {
  return useQuery({
    queryKey: ['feedback-unread', userId],
    queryFn: async () => {
      const { count, error } = await supabase
        .from('feedback_comments')
        .select('id', { count: 'exact', head: true })
        .is('read_at', null)
        .neq('author_id', userId)
      if (error) throw error
      return count ?? 0
    },
  })
}

export interface PendingReply {
  clientId: string
  type: FeedbackTarget
  targetId: string
  content: string
  createdAt: string
  /** De qué trata la conversación: la sesión, Comidas o Medidas */
  context: string
}

/** Conversaciones cuyo último mensaje es del cliente: están a la espera de respuesta del entrenador. */
export function usePendingReplies(trainerId: string, enabled = true) {
  return useQuery({
    queryKey: ['feedback-pending', trainerId],
    enabled,
    refetchOnMount: 'always',
    queryFn: async (): Promise<PendingReply[]> => {
      const comments = unwrap(await supabase.from('feedback_comments').select('*').order('created_at')) as FeedbackComment[]
      const lastByThread = new Map<string, FeedbackComment>()
      for (const c of comments) lastByThread.set(`${c.target_type}:${c.target_id}`, c)
      const pending = [...lastByThread.values()].filter((c) => c.author_id === c.client_id)

      const sessionIds = pending.filter((c) => c.target_type === 'session').map((c) => c.target_id)
      const sessions = sessionIds.length
        ? (unwrap(await supabase.from('workout_sessions').select('id, routine_name').in('id', sessionIds)) as { id: string; routine_name: string }[])
        : []
      const contextOf = (c: FeedbackComment) => {
        if (c.target_type === 'nutrition') return 'Comidas'
        if (c.target_type === 'body') return 'Medidas'
        const session = sessions.find((x) => x.id === c.target_id)
        return session?.routine_name || 'Entrenamiento'
      }
      return pending
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((c) => ({ clientId: c.client_id, type: c.target_type, targetId: c.target_id, content: c.content, createdAt: c.created_at, context: contextOf(c) }))
    },
  })
}

function invalidate(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['feedback'] })
  qc.invalidateQueries({ queryKey: ['feedback-pending'] })
  qc.invalidateQueries({ queryKey: ['feedback-unread'] })
  qc.invalidateQueries({ queryKey: ['comments'] })
}

export function useAddComment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (c: { author_id: string; trainer_id: string; client_id: string; target_type: FeedbackTarget; target_id: string; content: string }) =>
      unwrap(await supabase.from('feedback_comments').insert(c)),
    onSuccess: () => invalidate(qc),
  })
}

export function useDeleteComment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('feedback_comments').delete().eq('id', id)),
    onSuccess: () => invalidate(qc),
  })
}

/** Marca como leídos los mensajes de la otra persona en una conversación. */
export function useMarkRead(userId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (t: { target_type: FeedbackTarget; target_id: string }) =>
      unwrap(
        await supabase
          .from('feedback_comments')
          .update({ read_at: new Date().toISOString() })
          .eq('target_type', t.target_type)
          .eq('target_id', t.target_id)
          .is('read_at', null)
          .neq('author_id', userId),
      ),
    onSuccess: () => invalidate(qc),
  })
}
