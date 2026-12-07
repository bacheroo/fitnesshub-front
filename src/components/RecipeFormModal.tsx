import { Minus, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useSaveRecipe } from '@/api/nutrition'
import { useMe } from '@/auth/AuthProvider'
import { Alert, Button, Field, IconButton, Input, Modal, Select, Textarea } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { RECIPE_MEAL_TYPES } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'
import { numOrNull } from '@/lib/format'
import type { Ingredient, Recipe } from '@/lib/types'

export function RecipeFormModal({ open, onClose, recipe }: { open: boolean; onClose: () => void; recipe?: Recipe }) {
  const me = useMe()
  const toast = useToast()
  const save = useSaveRecipe()
  const [name, setName] = useState(recipe?.name ?? '')
  const [description, setDescription] = useState(recipe?.description ?? '')
  const [mealType, setMealType] = useState<string>(recipe?.meal_type ?? 'lunch')
  const [servings, setServings] = useState(String(recipe?.servings ?? 1))
  const [prep, setPrep] = useState(recipe?.prep_minutes?.toString() ?? '')
  const [kcal, setKcal] = useState(String(recipe?.kcal ?? ''))
  const [protein, setProtein] = useState(String(recipe?.protein_g ?? ''))
  const [carbs, setCarbs] = useState(String(recipe?.carbs_g ?? ''))
  const [fat, setFat] = useState(String(recipe?.fat_g ?? ''))
  const [ingredients, setIngredients] = useState<Ingredient[]>(recipe?.ingredients.length ? recipe.ingredients : [{ name: '', quantity: '' }])
  const [steps, setSteps] = useState<string[]>(recipe?.steps.length ? recipe.steps : [''])
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) return setError('Escribe un nombre.')
    const macros = [kcal, protein, carbs, fat].map(numOrNull)
    if (macros.some((m) => m === null || m < 0)) return setError('Indica calorías y macronutrientes por ración (0 si no aplica).')
    setError(null)
    try {
      await save.mutateAsync({
        id: recipe?.id,
        owner_id: me.id,
        name: name.trim(),
        description: description.trim() || null,
        meal_type: mealType as Recipe['meal_type'],
        servings: Math.max(1, numOrNull(servings) ?? 1),
        prep_minutes: numOrNull(prep),
        kcal: macros[0]!,
        protein_g: macros[1]!,
        carbs_g: macros[2]!,
        fat_g: macros[3]!,
        ingredients: ingredients
          .filter((i) => i.name.trim())
          .map((i) => {
            const amount = i.amount != null && i.amount > 0 ? i.amount : null
            return amount
              ? {
                  name: i.name.trim(),
                  quantity: i.quantity.trim(),
                  amount,
                  unit: i.unit ?? 'g',
                }
              : { name: i.name.trim(), quantity: i.quantity.trim() }
          }),
        steps: steps.map((s) => s.trim()).filter(Boolean),
      })
      toast.success(recipe ? 'Receta actualizada' : 'Receta creada')
      onClose()
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={recipe ? 'Editar receta' : 'Nueva receta'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="recipe-form" loading={save.isPending}>
            Guardar
          </Button>
        </>
      }
    >
      <form id="recipe-form" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-4" noValidate>
        {error && (
          <div className="sm:col-span-4">
            <Alert tone="error">{error}</Alert>
          </div>
        )}
        <Field label="Nombre" className="sm:col-span-4">
          {(p) => <Input {...p} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Descripción" optional className="sm:col-span-4">
          {(p) => <Textarea {...p} rows={2} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />}
        </Field>
        <Field label="Momento del día" className="sm:col-span-2">
          {(p) => (
            <Select {...p} value={mealType} onChange={(e) => setMealType(e.target.value)}>
              {Object.entries(RECIPE_MEAL_TYPES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Raciones">{(p) => <Input {...p} type="number" min={1} max={20} value={servings} onChange={(e) => setServings(e.target.value)} />}</Field>
        <Field label="Minutos" optional>
          {(p) => <Input {...p} type="number" min={0} max={600} value={prep} onChange={(e) => setPrep(e.target.value)} />}
        </Field>
        <p className="text-sm font-semibold sm:col-span-4">Valores nutricionales por ración</p>
        <Field label="Calorías (kcal)">
          {(p) => <Input {...p} type="number" min={0} inputMode="decimal" value={kcal} onChange={(e) => setKcal(e.target.value)} />}
        </Field>
        <Field label="Proteína (g)">
          {(p) => <Input {...p} type="number" min={0} inputMode="decimal" value={protein} onChange={(e) => setProtein(e.target.value)} />}
        </Field>
        <Field label="Hidratos (g)">
          {(p) => <Input {...p} type="number" min={0} inputMode="decimal" value={carbs} onChange={(e) => setCarbs(e.target.value)} />}
        </Field>
        <Field label="Grasas (g)">
          {(p) => <Input {...p} type="number" min={0} inputMode="decimal" value={fat} onChange={(e) => setFat(e.target.value)} />}
        </Field>

        <fieldset className="sm:col-span-4">
          <legend className="mb-1 text-sm font-semibold">Ingredientes</legend>
          <p className="mb-2 text-xs text-muted">
            Si una cantidad va por piezas («1 unidad», «2 rebanadas», «1 cucharada»), indica también su peso: al adaptar la receta se mostrarán los gramos
            exactos y la pieza como aproximación.
          </p>
          <ul className="flex flex-col gap-2">
            {ingredients.map((ing, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <div className="w-full sm:w-auto sm:flex-1">
                  <Input
                    aria-label={`Ingrediente ${i + 1}`}
                    placeholder="Ingrediente"
                    value={ing.name}
                    maxLength={100}
                    onChange={(e) => setIngredients(ingredients.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                  />
                </div>
                <div className="min-w-0 flex-1 sm:w-32 sm:flex-none">
                  <Input
                    aria-label={`Cantidad del ingrediente ${i + 1}`}
                    placeholder="Cantidad"
                    value={ing.quantity}
                    maxLength={40}
                    onChange={(e) => setIngredients(ingredients.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))}
                  />
                </div>
                <div className="w-20">
                  <Input
                    aria-label={`Peso del ingrediente ${i + 1}`}
                    placeholder="Peso"
                    title="Peso o volumen de esa cantidad. Opcional, para las que se miden por piezas."
                    type="number"
                    inputMode="decimal"
                    min={0}
                    value={ing.amount ?? ''}
                    onChange={(e) => setIngredients(ingredients.map((x, j) => (j === i ? { ...x, amount: numOrNull(e.target.value) } : x)))}
                  />
                </div>
                <div className="w-20">
                  <Select
                    aria-label={`Unidad del peso del ingrediente ${i + 1}`}
                    value={ing.unit ?? 'g'}
                    onChange={(e) => setIngredients(ingredients.map((x, j) => (j === i ? { ...x, unit: e.target.value as 'g' | 'ml' } : x)))}
                  >
                    <option value="g">g</option>
                    <option value="ml">ml</option>
                  </Select>
                </div>
                <IconButton
                  label="Quitar ingrediente"
                  disabled={ingredients.length === 1}
                  onClick={() => setIngredients(ingredients.filter((_, j) => j !== i))}
                >
                  <Minus className="size-4" />
                </IconButton>
              </li>
            ))}
          </ul>
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => setIngredients([...ingredients, { name: '', quantity: '' }])}>
            <Plus className="size-4" /> Añadir ingrediente
          </Button>
        </fieldset>

        <fieldset className="sm:col-span-4">
          <legend className="mb-2 text-sm font-semibold">Pasos</legend>
          <ol className="flex flex-col gap-2">
            {steps.map((s, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-5 text-right text-sm font-bold text-muted">{i + 1}.</span>
                <Input aria-label={`Paso ${i + 1}`} value={s} maxLength={300} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? e.target.value : x)))} />
                <IconButton label="Quitar paso" disabled={steps.length === 1} onClick={() => setSteps(steps.filter((_, j) => j !== i))}>
                  <Minus className="size-4" />
                </IconButton>
              </li>
            ))}
          </ol>
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => setSteps([...steps, ''])}>
            <Plus className="size-4" /> Añadir paso
          </Button>
        </fieldset>
      </form>
    </Modal>
  )
}
