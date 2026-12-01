import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { unwrap } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import type { ClientIntake, FeedbackComment, InviteCode, Profile, TrainerClient, TrainerNote } from '@/lib/types'

export interface ClientLink extends TrainerClient {
  client: Profile
}
export interface TrainerLink extends TrainerClient {
  trainer: Profile
}

// ---------------------------------------------------------------------------
// Vínculo entrenador-cliente
// ---------------------------------------------------------------------------

export function useMyClients() {
  return useQuery({
    queryKey: ['clients'],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('trainer_clients')
          .select('*, client:profiles!trainer_clients_client_id_fkey(*)')
          .eq('status', 'active')
          .order('started_at', { ascending: false }),
      ) as ClientLink[],
  })
}

export function useClientProfile(clientId: string | undefined) {
  return useQuery({
    queryKey: ['profile', clientId],
    enabled: !!clientId,
    queryFn: async () =>
      unwrap(await supabase.from('profiles').select('*').eq('id', clientId!).single()) as Profile,
  })
}

export function useMyTrainer(clientId: string | undefined) {
  return useQuery({
    queryKey: ['my-trainer', clientId],
    enabled: !!clientId,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('trainer_clients')
          .select('*, trainer:profiles!trainer_clients_trainer_id_fkey(*)')
          .eq('client_id', clientId!)
          .eq('status', 'active')
          .maybeSingle(),
      ) as TrainerLink | null,
  })
}

export function useEndLink() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (linkId: string) =>
      unwrap(
        await supabase
          .from('trainer_clients')
          .update({ status: 'ended', ended_at: new Date().toISOString() })
          .eq('id', linkId)
          .select()
          .single(),
      ),
    onSuccess: () => qc.invalidateQueries(),
  })
}

export function useRedeemInvite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (code: string) => unwrap(await supabase.rpc('redeem_invite', { p_code: code })),
    onSuccess: () => qc.invalidateQueries(),
  })
}

export function useInviteCodes() {
  return useQuery({
    queryKey: ['invites'],
    queryFn: async () =>
      unwrap(await supabase.from('invite_codes').select('*').order('created_at', { ascending: false })) as InviteCode[],
  })
}

export function useCreateInvite(trainerId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () =>
      unwrap(await supabase.from('invite_codes').insert({ trainer_id: trainerId }).select().single()) as InviteCode,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['invites'] }),
  })
}

export function useDeleteInvite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (code: string) => unwrap(await supabase.from('invite_codes').delete().eq('code', code)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['invites'] }),
  })
}

// ---------------------------------------------------------------------------
// Valoración inicial
// ---------------------------------------------------------------------------

export function useIntake(clientId: string | undefined) {
  return useQuery({
    queryKey: ['intake', clientId],
    enabled: !!clientId,
    queryFn: async () =>
      unwrap(await supabase.from('client_intake').select('*').eq('client_id', clientId!).maybeSingle()) as ClientIntake | null,
  })
}

export function useSaveIntake() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (intake: Omit<ClientIntake, 'updated_at'>) =>
      unwrap(await supabase.from('client_intake').upsert(intake).select().single()),
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['intake', v.client_id] }),
  })
}

export function useUpdateProfile() {
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<Profile> & { id: string }) => {
      // Solo columnas editables (el rol está protegido en la base de datos).
      const allowed: (keyof Profile)[] = [
        'full_name',
        'birth_year',
        'height_cm',
        'bio',
        'hide_calories',
        'onboarding_completed',
        'health_consent_at',
      ]
      const clean = Object.fromEntries(Object.entries(patch).filter(([k]) => allowed.includes(k as keyof Profile)))
      return unwrap(await supabase.from('profiles').update(clean).eq('id', id).select().single()) as Profile
    },
  })
}

// ---------------------------------------------------------------------------
// Notas privadas del entrenador
// ---------------------------------------------------------------------------

export function useTrainerNotes(clientId: string) {
  return useQuery({
    queryKey: ['notes', clientId],
    queryFn: async () =>
      unwrap(
        await supabase.from('trainer_notes').select('*').eq('client_id', clientId).order('created_at', { ascending: false }),
      ) as TrainerNote[],
  })
}

export function useAddTrainerNote(trainerId: string, clientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (content: string) =>
      unwrap(await supabase.from('trainer_notes').insert({ trainer_id: trainerId, client_id: clientId, content })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notes', clientId] }),
  })
}

export function useDeleteTrainerNote(clientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('trainer_notes').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notes', clientId] }),
  })
}

// ---------------------------------------------------------------------------
// Comentarios del entrenador visibles para el cliente
// ---------------------------------------------------------------------------

export function useComments(clientId: string | undefined) {
  return useQuery({
    queryKey: ['comments', clientId],
    enabled: !!clientId,
    queryFn: async () =>
      unwrap(
        await supabase.from('feedback_comments').select('*').eq('client_id', clientId!).order('created_at'),
      ) as FeedbackComment[],
  })
}

