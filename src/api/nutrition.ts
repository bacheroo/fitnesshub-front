import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { single } from '@/api/training'
import { DEFAULT_MACRO_SPLIT } from '@/lib/constants'
import { unwrap } from '@/lib/errors'
import { toISODate } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import type { MealLog, MealType, NutritionAssignment, NutritionPlan, NutritionPlanMealWithRecipe, Recipe, Sex } from '@/lib/types'

/** Macros por defecto (g) a partir de las kcal: proteína e hidratos 4 kcal/g, grasa 9 kcal/g. */
export function defaultMacros(kcal: number, sex: Sex) {
  const s = DEFAULT_MACRO_SPLIT[sex]
  return {
    protein: Math.round((kcal * s.protein) / 100 / 4),
    carbs: Math.round((kcal * s.carbs) / 100 / 4),
    fat: Math.round((kcal * s.fat) / 100 / 9),
  }
}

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

// ---------------------------------------------------------------------------
// Planes nutricionales
// ---------------------------------------------------------------------------

export interface PlanWithMeals extends NutritionPlan {
  meals: NutritionPlanMealWithRecipe[]
}

/** Plan visto por el entrenador: incluye su vigencia, si la tiene. */
export interface TrainerPlan extends PlanWithMeals {
  schedule: NutritionAssignment | null
}

const PLAN_SELECT = '*, meals:nutrition_plan_meals(*, recipe:recipes(*))'
const TRAINER_PLAN_SELECT = `${PLAN_SELECT}, schedule:nutrition_assignments(*)`

function sortMeals<T extends PlanWithMeals>(p: T): T {
  return { ...p, meals: [...(p.meals ?? [])].sort((a, b) => a.position - b.position) }
}

const toTrainerPlan = (p: TrainerPlan): TrainerPlan => sortMeals({ ...p, schedule: single(p.schedule) })

export interface PlanScheduleInput {
  start_date: string
  end_date: string | null
}

/** Guarda la vigencia del plan de un cliente, o la elimina si es una plantilla. */
async function savePlanSchedule(plan: NutritionPlan, schedule: PlanScheduleInput | null) {
  if (plan.client_id && schedule) {
    unwrap(
      await supabase
        .from('nutrition_assignments')
        .upsert({ plan_id: plan.id, trainer_id: plan.trainer_id, client_id: plan.client_id, ...schedule }, { onConflict: 'plan_id' }),
    )
  } else {
    unwrap(await supabase.from('nutrition_assignments').delete().eq('plan_id', plan.id))
  }
}

export const MEAL_PCT_KEY: Record<MealType, 'breakfast_pct' | 'lunch_pct' | 'snack_pct' | 'dinner_pct'> = {
  breakfast: 'breakfast_pct',
  lunch: 'lunch_pct',
  snack: 'snack_pct',
  dinner: 'dinner_pct',
}

export interface MealTarget {
  pct: number
  kcal: number | null
  protein: number | null
  carbs: number | null
  fat: number | null
}

type PlanTargets = Pick<
  NutritionPlan,
  'kcal_target' | 'protein_target_g' | 'carbs_target_g' | 'fat_target_g' | 'breakfast_pct' | 'lunch_pct' | 'snack_pct' | 'dinner_pct'
>

/** Objetivo de una comida: el objetivo diario multiplicado por su porcentaje del reparto. */
export function mealTarget(plan: PlanTargets, meal: MealType): MealTarget {
  const pct = plan[MEAL_PCT_KEY[meal]] ?? 0
  const part = (v: number | null) => (v == null ? null : (v * pct) / 100)
  return {
    pct,
    kcal: part(plan.kcal_target),
    protein: part(plan.protein_target_g),
    carbs: part(plan.carbs_target_g),
    fat: part(plan.fat_target_g),
  }
}

/**
 * Ración que ajusta la receta a las kcal de la comida, en pasos de 0,05 (0,25–20).
 * El paso es fino para que las kcal casi coincidan; los ingredientes se muestran en gramos,
 * así que la ración no necesita ser un número redondo.
 */
export function portionFor(recipe: Pick<Recipe, 'kcal'>, targetKcal: number | null): number {
  if (!targetKcal || !recipe.kcal) return 1
  return Math.min(20, Math.max(0.25, Math.round((targetKcal / recipe.kcal) * 20) / 20))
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

export function usePlans() {
  return useQuery({
    queryKey: ['plans'],
    queryFn: async () =>
      (
        unwrap(await supabase.from('nutrition_plans').select(TRAINER_PLAN_SELECT).order('updated_at', { ascending: false })) as TrainerPlan[]
      ).map(toTrainerPlan),
  })
}

export function usePlan(id: string | undefined) {
  return useQuery({
    queryKey: ['plan', id],
    enabled: !!id,
    queryFn: async () =>
      toTrainerPlan(unwrap(await supabase.from('nutrition_plans').select(TRAINER_PLAN_SELECT).eq('id', id!).single()) as TrainerPlan),
  })
}

export interface PlanMealInput {
  meal_type: string
  recipe_id: string
  servings: number
  notes: string | null
}

export function useSavePlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (
      input: Omit<NutritionPlan, 'id' | 'created_at' | 'updated_at'> & {
        id?: string
        meals: PlanMealInput[]
        schedule: PlanScheduleInput | null
      },
    ) => {
      const { id, meals, schedule, ...fields } = input
      const plan = unwrap(
        await (id
          ? supabase.from('nutrition_plans').update(fields).eq('id', id).select().single()
          : supabase.from('nutrition_plans').insert(fields).select().single()),
      ) as NutritionPlan
      if (id) unwrap(await supabase.from('nutrition_plan_meals').delete().eq('plan_id', plan.id))
      if (meals.length) {
        unwrap(await supabase.from('nutrition_plan_meals').insert(meals.map((m, i) => ({ ...m, plan_id: plan.id, position: i }))))
      }
      await savePlanSchedule(plan, schedule)
      return plan
    },
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['plans'] })
      qc.invalidateQueries({ queryKey: ['plan', p.id] })
      qc.invalidateQueries({ queryKey: ['nutrition-assignments'] })
    },
  })
}

/** Copia un plan (con sus comidas) para otro cliente o como plantilla. */
export function useDuplicatePlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ source, clientId, name }: { source: TrainerPlan; clientId: string | null; name: string }) => {
      const plan = unwrap(
        await supabase
          .from('nutrition_plans')
          .insert({
            trainer_id: source.trainer_id,
            client_id: clientId,
            name,
            description: source.description,
            kcal_target: source.kcal_target,
            protein_target_g: source.protein_target_g,
            carbs_target_g: source.carbs_target_g,
            fat_target_g: source.fat_target_g,
            breakfast_pct: source.breakfast_pct,
            lunch_pct: source.lunch_pct,
            snack_pct: source.snack_pct,
            dinner_pct: source.dinner_pct,
          })
          .select()
          .single(),
      ) as NutritionPlan
      if (source.meals.length) {
        unwrap(
          await supabase.from('nutrition_plan_meals').insert(
            source.meals.map((m, i) => ({
              plan_id: plan.id,
              meal_type: m.meal_type,
              recipe_id: m.recipe_id,
              servings: m.servings,
              notes: m.notes,
              position: i,
            })),
          ),
        )
      }
      if (clientId) await savePlanSchedule(plan, { start_date: toISODate(), end_date: null })
      return plan
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['plans'] })
      qc.invalidateQueries({ queryKey: ['nutrition-assignments'] })
    },
  })
}

export function useDeletePlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('nutrition_plans').delete().eq('id', id)),
    // El plan borrado no se vuelve a pedir: ya no existe.
    onSuccess: (_d, id) => qc.invalidateQueries({ predicate: (q) => !(q.queryKey[0] === 'plan' && q.queryKey[1] === id) }),
  })
}

// ---------------------------------------------------------------------------
// Asignación de planes
// ---------------------------------------------------------------------------

export interface NutritionAssignmentWithPlan extends NutritionAssignment {
  plan: PlanWithMeals
}

export function useNutritionAssignments(filter: { clientId?: string; planId?: string }) {
  return useQuery({
    queryKey: ['nutrition-assignments', filter],
    enabled: !!(filter.clientId || filter.planId),
    queryFn: async () => {
      let q = supabase
        .from('nutrition_assignments')
        .select(`*, plan:nutrition_plans(${PLAN_SELECT})`)
        .order('start_date', { ascending: false })
      if (filter.clientId) q = q.eq('client_id', filter.clientId)
      if (filter.planId) q = q.eq('plan_id', filter.planId)
      const rows = unwrap(await q) as NutritionAssignmentWithPlan[]
      return rows.filter((r) => r.plan).map((r) => ({ ...r, plan: sortMeals(r.plan) }))
    },
  })
}

// ---------------------------------------------------------------------------
// Registro de comidas
// ---------------------------------------------------------------------------

export function useMealLogs(clientId: string | undefined, range: { from: string; to?: string }) {
  return useQuery({
    queryKey: ['meal-logs', clientId, range],
    enabled: !!clientId,
    queryFn: async () => {
      let q = supabase
        .from('meal_logs')
        .select('*')
        .eq('client_id', clientId!)
        .gte('logged_on', range.from)
        .order('logged_on', { ascending: false })
        .order('created_at')
      if (range.to) q = q.lte('logged_on', range.to)
      return unwrap(await q) as MealLog[]
    },
  })
}

export function useAddMealLog() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (m: Omit<MealLog, 'id' | 'created_at' | 'plan_choice'>) =>
      unwrap(await supabase.from('meal_logs').insert({ ...m, plan_choice: false })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['meal-logs'] }),
  })
}

/**
 * Elige una opción del plan para una comida y día (sustituye la elección anterior).
 * Si se vuelve a pulsar la opción ya elegida, se quita la elección.
 */
export function useChooseMeal(clientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      date,
      meal,
      recipe,
      servings,
      current,
    }: {
      date: string
      meal: MealType
      recipe: Recipe
      servings: number
      current: MealLog | undefined
    }) => {
      if (current) unwrap(await supabase.from('meal_logs').delete().eq('id', current.id))
      if (current?.recipe_id === recipe.id) return null
      const v = scaled(recipe, servings)
      return unwrap(
        await supabase.from('meal_logs').insert({
          client_id: clientId,
          logged_on: date,
          meal_type: meal,
          recipe_id: recipe.id,
          description: recipe.name,
          servings,
          kcal: v.kcal,
          protein_g: v.protein,
          carbs_g: v.carbs,
          fat_g: v.fat,
          plan_choice: true,
        }),
      )
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['meal-logs'] }),
  })
}

export function useDeleteMealLog() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('meal_logs').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['meal-logs'] }),
  })
}
