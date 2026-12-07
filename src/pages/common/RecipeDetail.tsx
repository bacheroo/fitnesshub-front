import { Clock, Pencil, Scale, Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { scaled, useDeleteRecipe, useRecipe } from '@/api/nutrition'
import { useMe } from '@/auth/AuthProvider'
import { MacroRow } from '@/components/nutrition'
import { RecipeFormModal } from '@/components/RecipeFormModal'
import { Badge, Button, Card, CardHeader, ErrorState, PageHeader, Spinner } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { MEAL_TYPES, RECIPE_MEAL_TYPES } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'
import { formatNumber, numOrNull } from '@/lib/format'
import { ingredientAmount } from '@/lib/ingredients'
import type { MealType } from '@/lib/types'

const servingsLabel = (n: number) => `${formatNumber(n, 2)} ${n === 1 ? 'ración' : 'raciones'}`

export default function RecipeDetail() {
  const { recipeId } = useParams()
  const [params] = useSearchParams()
  const me = useMe()
  const navigate = useNavigate()
  const toast = useToast()
  const { data: recipe, isLoading, error, refetch } = useRecipe(recipeId)
  const del = useDeleteRecipe()
  const [editing, setEditing] = useState(false)
  const [showOriginal, setShowOriginal] = useState(false)
  const canEdit = me.role === 'trainer' && recipe?.owner_id === me.id

  // Ración ajustada al objetivo de una comida del plan (?raciones=1.25&comida=breakfast).
  const portionParam = numOrNull(params.get('raciones'))
  const portion = portionParam && portionParam >= 0.25 && portionParam <= 20 ? portionParam : null
  const mealParam = params.get('comida') as MealType | null
  const meal = mealParam && mealParam in MEAL_TYPES ? mealParam : null
  const adjusted = portion != null && !showOriginal

  const onDelete = async () => {
    if (!recipe || !confirm(`¿Eliminar "${recipe.name}"?`)) return
    try {
      await del.mutateAsync(recipe.id)
      toast.success('Receta eliminada')
      navigate('/recetas')
    } catch (err) {
      toast.error((err as { code?: string }).code === '23503' ? 'No se puede eliminar: está incluida en algún plan.' : friendlyError(err))
    }
  }

  // Los ingredientes están escritos para recipe.servings raciones; los macros, por ración.
  const factor = recipe && adjusted ? portion / recipe.servings : 1
  const macros = recipe ? scaled(recipe, adjusted ? portion : 1) : null

  return (
    <>
      <PageHeader
        title={recipe?.name ?? 'Receta'}
        back={me.role === 'trainer' ? '/recetas' : '/nutricion'}
        actions={
          canEdit && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                <Pencil className="size-4" /> Editar
              </Button>
              <Button variant="ghost" size="sm" onClick={onDelete} loading={del.isPending}>
                <Trash2 className="size-4" /> Eliminar
              </Button>
            </>
          )
        }
      />
      {isLoading ? (
        <Spinner />
      ) : error || !recipe || !macros ? (
        <ErrorState error={friendlyError(error)} onRetry={() => refetch()} />
      ) : (
        <div className="flex flex-col gap-6">
          {portion != null && (
            <div
              role="status"
              className="flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border border-brand-200 bg-brand-50 px-5 py-4"
            >
              <Scale className="size-5 shrink-0 text-brand-700" aria-hidden />
              <p className="min-w-0 flex-1 text-sm">
                {adjusted ? (
                  <>
                    Cantidades ajustadas a {meal ? `tu ${MEAL_TYPES[meal].toLowerCase()}` : 'tu ración'}: <strong>{servingsLabel(portion)}</strong>
                    {!me.hide_calories && <> (≈ {formatNumber(macros.kcal, 0)} kcal)</>}.
                  </>
                ) : (
                  <>Estás viendo la receta original ({servingsLabel(recipe.servings)}).</>
                )}
              </p>
              <Button variant="secondary" size="sm" onClick={() => setShowOriginal(!showOriginal)}>
                {adjusted ? 'Ver receta original' : 'Ver mi ración'}
              </Button>
            </div>
          )}
          <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
            <div className="flex flex-col gap-6">
              <Card className="p-5">
                <div className="flex flex-wrap gap-2">
                  <Badge tone="brand">{RECIPE_MEAL_TYPES[recipe.meal_type]}</Badge>
                  {recipe.prep_minutes != null && (
                    <Badge>
                      <Clock className="size-3" aria-hidden /> {recipe.prep_minutes} min
                    </Badge>
                  )}
                  <Badge>
                    <Users className="size-3" aria-hidden /> {servingsLabel(adjusted ? portion : recipe.servings)}
                  </Badge>
                </div>
                {recipe.description && <p className="mt-3 text-ink/85">{recipe.description}</p>}
              </Card>
              <Card>
                <CardHeader title="Preparación" />
                <ol className="divide-y divide-line px-5 pb-3">
                  {recipe.steps.map((s, i) => (
                    <li key={i} className="flex gap-4 py-3">
                      <span className="w-5 shrink-0 font-bold">{i + 1}.</span>
                      {s}
                    </li>
                  ))}
                  {!recipe.steps.length && <li className="py-3 text-sm text-muted">Sin pasos indicados.</li>}
                </ol>
              </Card>
            </div>
            <div className="flex flex-col gap-6">
              <Card>
                <CardHeader title={adjusted ? 'Tu ración' : 'Por ración'} subtitle={adjusted ? servingsLabel(portion) : undefined} />
                <div className="p-5">
                  <MacroRow kcal={macros.kcal} protein={macros.protein} carbs={macros.carbs} fat={macros.fat} hideCalories={me.hide_calories} />
                </div>
              </Card>
              <Card>
                <CardHeader
                  title="Ingredientes"
                  subtitle={adjusted ? `Para tu ración (${servingsLabel(portion)})` : `Para ${servingsLabel(recipe.servings)}`}
                />
                <ul className="divide-y divide-line px-5 pb-3">
                  {recipe.ingredients.map((ing, i) => {
                    const { main, approx } = ingredientAmount(ing, factor)
                    return (
                      <li key={i} className="flex justify-between gap-3 py-2.5 text-sm">
                        <span>{ing.name}</span>
                        <span className="text-right">
                          <span className={adjusted ? 'font-semibold text-ink' : 'text-muted'}>{main}</span>
                          {approx && <span className="block text-xs text-muted">({approx})</span>}
                        </span>
                      </li>
                    )
                  })}
                </ul>
                {adjusted && <p className="px-5 pb-4 text-xs text-muted">Cantidades redondeadas para que sean fáciles de medir.</p>}
              </Card>
            </div>
          </div>
        </div>
      )}
      {editing && recipe && <RecipeFormModal open onClose={() => setEditing(false)} recipe={recipe} />}
    </>
  )
}
