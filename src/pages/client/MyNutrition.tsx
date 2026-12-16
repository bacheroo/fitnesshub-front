import { clsx } from 'clsx'
import { Check, ChevronLeft, ChevronRight, Loader2, Plus, Salad } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useCurrentPlan } from '@/api/client'
import { mealTarget, portionFor, scaled, useAddMealLog, useChooseMeal, useDeleteMealLog, useMealLogs, useRecipes } from '@/api/nutrition'
import { useMe } from '@/auth/AuthProvider'
import { MealLogList } from '@/components/evolution'
import { MacroProgress } from '@/components/nutrition'
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { MEAL_ORDER, MEAL_TYPES } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'
import { addDays, formatLong, formatNumber, numOrNull, parseISODate, toISODate } from '@/lib/format'
import type { MealType, NutritionPlanMealWithRecipe, Recipe } from '@/lib/types'

function AddMealModal({ date, onClose, defaultType }: { date: string; onClose: () => void; defaultType: MealType }) {
  const me = useMe()
  const toast = useToast()
  const add = useAddMealLog()
  const { data: recipes = [] } = useRecipes()
  const [mealType, setMealType] = useState<MealType>(defaultType)
  const [recipeId, setRecipeId] = useState('')
  const [description, setDescription] = useState('')
  const [servings, setServings] = useState('1')
  const [kcal, setKcal] = useState('')
  const [protein, setProtein] = useState('')
  const [carbs, setCarbs] = useState('')
  const [fat, setFat] = useState('')
  const [error, setError] = useState<string | null>(null)

  const recipe = recipes.find((r) => r.id === recipeId)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const s = numOrNull(servings)
    if (!s || s <= 0) return setError('Indica las raciones.')
    const desc = recipe ? recipe.name : description.trim()
    if (!desc) return setError('Describe qué has comido o elige una receta.')
    setError(null)
    try {
      await add.mutateAsync({
        client_id: me.id,
        logged_on: date,
        meal_type: mealType,
        recipe_id: recipe?.id ?? null,
        description: desc,
        servings: s,
        kcal: recipe ? recipe.kcal * s : numOrNull(kcal),
        protein_g: recipe ? recipe.protein_g * s : numOrNull(protein),
        carbs_g: recipe ? recipe.carbs_g * s : numOrNull(carbs),
        fat_g: recipe ? recipe.fat_g * s : numOrNull(fat),
      })
      toast.success('Comida registrada')
      onClose()
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Registrar comida"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="meal-form" loading={add.isPending}>
            Guardar
          </Button>
        </>
      }
    >
      <form id="meal-form" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
        {error && <p className="text-sm text-danger-600 sm:col-span-2" role="alert">{error}</p>}
        <Field label="Comida">
          {(p) => (
            <Select {...p} value={mealType} onChange={(e) => setMealType(e.target.value as MealType)}>
              {MEAL_ORDER.map((m) => (
                <option key={m} value={m}>
                  {MEAL_TYPES[m]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Raciones">
          {(p) => <Input {...p} type="number" inputMode="decimal" min={0.25} max={20} step={0.25} value={servings} onChange={(e) => setServings(e.target.value)} />}
        </Field>
        <Field label="Receta del recetario" optional className="sm:col-span-2">
          {(p) => (
            <Select {...p} value={recipeId} onChange={(e) => setRecipeId(e.target.value)}>
              <option value="">Otra comida (escribir)</option>
              {recipes.map((r: Recipe) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {!recipe && (
          <>
            <Field label="¿Qué has comido?" className="sm:col-span-2">
              {(p) => <Input {...p} maxLength={300} placeholder="Ej.: Ensalada de pasta con atún" value={description} onChange={(e) => setDescription(e.target.value)} />}
            </Field>
            <p className="text-xs text-muted sm:col-span-2">Los valores nutricionales son opcionales.</p>
            {!me.hide_calories && (
              <Field label="Calorías (kcal)" optional>
                {(p) => <Input {...p} type="number" min={0} value={kcal} onChange={(e) => setKcal(e.target.value)} />}
              </Field>
            )}
            <Field label="Proteína (g)" optional>
              {(p) => <Input {...p} type="number" min={0} value={protein} onChange={(e) => setProtein(e.target.value)} />}
            </Field>
            <Field label="Hidratos (g)" optional>
              {(p) => <Input {...p} type="number" min={0} value={carbs} onChange={(e) => setCarbs(e.target.value)} />}
            </Field>
            <Field label="Grasas (g)" optional>
              {(p) => <Input {...p} type="number" min={0} value={fat} onChange={(e) => setFat(e.target.value)} />}
            </Field>
          </>
        )}
      </form>
    </Modal>
  )
}

export default function MyNutrition() {
  const me = useMe()
  const toast = useToast()
  const [date, setDate] = useState(toISODate())
  const { current, isLoading } = useCurrentPlan(me.id)
  const { data: logs = [] } = useMealLogs(me.id, { from: date, to: date })
  const choose = useChooseMeal(me.id)
  const del = useDeleteMealLog()
  const [adding, setAdding] = useState<MealType | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const isToday = date === toISODate()
  const plan = current?.plan

  const consumed = logs.reduce(
    (a, l) => ({ kcal: a.kcal + (l.kcal ?? 0), protein: a.protein + (l.protein_g ?? 0), carbs: a.carbs + (l.carbs_g ?? 0), fat: a.fat + (l.fat_g ?? 0) }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  )
  const extras = logs.filter((l) => !l.plan_choice)
  const kcalText = (n: number) => (me.hide_calories ? '' : `${formatNumber(n, 0)} kcal · `)

  const pick = async (meal: MealType, option: NutritionPlanMealWithRecipe, servings: number) => {
    const currentChoice = logs.find((l) => l.plan_choice && l.meal_type === meal)
    setPending(option.id)
    try {
      await choose.mutateAsync({ date, meal, recipe: option.recipe, servings, current: currentChoice })
    } catch (err) {
      toast.error(err)
    } finally {
      setPending(null)
    }
  }

  // Se espera al plan para mostrar la página completa, sin saltos de contenido.
  if (isLoading) {
    return (
      <>
        <PageHeader title="Nutrición" />
        <Spinner />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Nutrición"
        subtitle={plan ? `${plan.name} · elige una opción para cada comida` : undefined}
        actions={
          <Button variant="secondary" onClick={() => setAdding('lunch')}>
            <Plus className="size-4" /> Otra comida
          </Button>
        }
      />

      <div className="mb-6 flex items-center justify-between gap-2 rounded-2xl border border-line bg-surface p-2">
        <Button variant="ghost" size="sm" aria-label="Día anterior" onClick={() => setDate(toISODate(addDays(parseISODate(date), -1)))}>
          <ChevronLeft className="size-5" />
        </Button>
        <p className="font-semibold first-letter:uppercase">{isToday ? 'Hoy' : formatLong(parseISODate(date))}</p>
        <Button variant="ghost" size="sm" aria-label="Día siguiente" disabled={isToday} onClick={() => setDate(toISODate(addDays(parseISODate(date), 1)))}>
          <ChevronRight className="size-5" />
        </Button>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="flex flex-col gap-6">
          {!plan ? (
            <Card>
              <EmptyState icon={<Salad className="size-6" />} title="Sin plan nutricional asignado" description="Puedes registrar igualmente lo que comes; tu entrenador/a lo verá." />
            </Card>
          ) : (
            <>
              {plan.description && (
                <Card className="p-5">
                  <h2 className="mb-1 font-bold">Indicaciones</h2>
                  <p className="text-sm whitespace-pre-wrap text-ink/85">{plan.description}</p>
                </Card>
              )}
              {MEAL_ORDER.map((type) => {
                const opts = plan.meals.filter((m) => m.meal_type === type && m.recipe)
                const t = mealTarget(plan, type)
                if (!opts.length) return null
                const chosen = logs.find((l) => l.plan_choice && l.meal_type === type)
                return (
                  <Card key={type}>
                    <CardHeader
                      title={MEAL_TYPES[type]}
                      subtitle={
                        t.kcal != null
                          ? `Tu objetivo: ${kcalText(t.kcal)}P ${formatNumber(t.protein, 0)} g · H ${formatNumber(t.carbs, 0)} g · G ${formatNumber(t.fat, 0)} g`
                          : undefined
                      }
                      action={chosen ? <Badge tone="brand"><Check className="size-3" /> Elegida</Badge> : <Badge tone="neutral">Elige una</Badge>}
                    />
                    <div role="radiogroup" aria-label={`Opciones de ${MEAL_TYPES[type].toLowerCase()}`} className="flex flex-col gap-2 p-5">
                      {opts.map((o) => {
                        const servings = portionFor(o.recipe, t.kcal)
                        const v = scaled(o.recipe, servings)
                        const selected = chosen?.recipe_id === o.recipe_id
                        return (
                          <div
                            key={o.id}
                            className={clsx(
                              'flex items-center gap-3 rounded-xl border-2 p-3 transition-colors',
                              selected ? 'border-brand-700 bg-brand-50' : 'border-transparent bg-canvas hover:border-brand-200',
                            )}
                          >
                            <button
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              disabled={pending !== null}
                              onClick={() => pick(type, o, servings)}
                              className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-70"
                            >
                              <span
                                aria-hidden
                                className={clsx(
                                  'inline-flex size-6 shrink-0 items-center justify-center rounded-full border-2',
                                  selected ? 'border-brand-700 bg-brand-700 text-white' : 'border-line bg-surface',
                                )}
                              >
                                {pending === o.id ? <Loader2 className="size-3.5 animate-spin" /> : selected && <Check className="size-3.5" />}
                              </span>
                              <span className="min-w-0">
                                <span className="block font-semibold">{o.recipe.name}</span>
                                <span className="block text-xs text-muted">
                                  {formatNumber(servings, 2)} {servings === 1 ? 'ración' : 'raciones'} · {kcalText(v.kcal)}P {formatNumber(v.protein, 0)} g · H{' '}
                                  {formatNumber(v.carbs, 0)} g · G {formatNumber(v.fat, 0)} g
                                </span>
                              </span>
                            </button>
                            <Link to={`/recetas/${o.recipe_id}?raciones=${servings}&comida=${type}`} className="shrink-0 text-xs font-semibold text-brand-700 hover:underline">
                              Ver receta
                            </Link>
                          </div>
                        )
                      })}
                      <p className="text-xs text-muted">Pulsa otra opción para cambiarla, o la misma para quitarla.</p>
                    </div>
                  </Card>
                )
              })}
            </>
          )}

          {(extras.length > 0 || !plan) && (
            <Card>
              <CardHeader title="Otras comidas de este día" subtitle="Lo que has anotado fuera del plan." />
              <div className="px-5">
                <MealLogList
                  logs={extras}
                  hideCalories={me.hide_calories}
                  showDate={false}
                  onDelete={(id) => del.mutate(id, { onError: (e) => toast.error(e) })}
                />
              </div>
            </Card>
          )}
        </div>

        <aside className="order-first xl:order-none xl:sticky xl:top-10 xl:self-start">
          <Card className="p-5">
            <h2 className="mb-4 font-bold">Resumen del día</h2>
            <MacroProgress
              consumed={consumed}
              hideCalories={me.hide_calories}
              target={{
                kcal: plan?.kcal_target ?? null,
                protein: plan?.protein_target_g ?? null,
                carbs: plan?.carbs_target_g ?? null,
                fat: plan?.fat_target_g ?? null,
              }}
            />
            <p className="mt-4 text-xs text-muted">Los objetivos son orientativos. Escucha a tu cuerpo y consulta cualquier duda con tu entrenador/a.</p>
          </Card>
        </aside>
      </div>

      {adding && <AddMealModal date={date} defaultType={adding} onClose={() => setAdding(null)} />}
    </>
  )
}
