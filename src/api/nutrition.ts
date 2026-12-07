import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { unwrap } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import type { Recipe } from '@/lib/types'

// ---------------------------------------------------------------------------
// Recetas
// ---------------------------------------------------------------------------

export function useRecipes() {
  return useQuery({
    queryKey: ['recipes'],
    staleTime: 5 * 60_000,
    queryFn: async () => unwrap(await supabase.from('recipes').select('*').order('name')) as Recipe[],
  })
}

export function useRecipe(id: string | undefined) {
  return useQuery({
    queryKey: ['recipe', id],
    enabled: !!id,
    queryFn: async () => unwrap(await supabase.from('recipes').select('*').eq('id', id!).single()) as Recipe,
  })
}

export type RecipeInput = Omit<Recipe, 'id' | 'created_at'> & { id?: string }

export function useSaveRecipe() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...r }: RecipeInput) =>
      unwrap(
        await (id
          ? supabase.from('recipes').update(r).eq('id', id).select().single()
          : supabase.from('recipes').insert(r).select().single()),
      ) as Recipe,
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['recipes'] })
      qc.invalidateQueries({ queryKey: ['recipe', r.id] })
    },
  })
}

export function useDeleteRecipe() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('recipes').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recipes'] }),
  })
}

/** Valores nutricionales de una receta para un número de raciones. */
export function scaled(recipe: Pick<Recipe, 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g'>, servings: number) {
  return {
    kcal: recipe.kcal * servings,
    protein: recipe.protein_g * servings,
    carbs: recipe.carbs_g * servings,
    fat: recipe.fat_g * servings,
  }
}
