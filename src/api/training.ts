import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { unwrap } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import type { Exercise } from '@/lib/types'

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
