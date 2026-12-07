import { AlertTriangle, Copy, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { defaultMacros, mealTarget, portionFor, scaled, useDeletePlan, usePlan, useRecipes, useSavePlan, MEAL_PCT_KEY } from '@/api/nutrition'
import { useIntake, useMyClients } from '@/api/people'
import { useMe } from '@/auth/AuthProvider'
import { DuplicateModal, OwnerSelect, TEMPLATE } from '@/components/ownership'
import { RecipeFormModal } from '@/components/RecipeFormModal'
import { Alert, Badge, Button, Card, CardHeader, ErrorState, Field, IconButton, Input, Modal, PageHeader, Select, Spinner, Textarea } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { DEFAULT_MACRO_SPLIT, MEAL_ORDER, MEAL_TYPES, SEX_LABELS } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'
import { formatNumber, numOrNull, toISODate } from '@/lib/format'
import type { MealType, Recipe, Sex } from '@/lib/types'

interface OptionItem {
  key: string
  meal_type: MealType
  recipe: Recipe
}
let seq = 0
const newKey = () => `m${++seq}`

const DEFAULT_SPLIT: Record<MealType, string> = { breakfast: '25', lunch: '35', snack: '15', dinner: '25' }
const fmt0 = (n: number | null) => (n == null ? '—' : formatNumber(n, 0))
/** Desviación de proteína (en tanto por uno) a partir de la cual se avisa en una opción. */
const PROTEIN_TOLERANCE = 0.25

function RecipePicker({
  mealType,
  exclude,
  onPick,
  onClose,
}: {
  mealType: MealType
  exclude: string[]
  onPick: (r: Recipe) => void
  onClose: () => void
}) {
  const { data, isLoading } = useRecipes()
  const [query, setQuery] = useState('')
  const [all, setAll] = useState(false)
  const [creating, setCreating] = useState(false)
  const list = useMemo(
    () =>
      (data ?? []).filter(
        (r) =>
          !exclude.includes(r.id) &&
          (all || r.meal_type === mealType || r.meal_type === 'any') &&
          r.name.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [data, mealType, all, query, exclude],
  )
  return (
    <Modal open onClose={onClose} title={`Añadir opción · ${MEAL_TYPES[mealType]}`} size="lg">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Input type="search" aria-label="Buscar receta" placeholder="Buscar receta" value={query} onChange={(e) => setQuery(e.target.value)} className="flex-1" />
          <Button variant={all ? 'soft' : 'secondary'} onClick={() => setAll(!all)} aria-pressed={all}>
            Todas las comidas
          </Button>
          <Button variant="secondary" onClick={() => setCreating(true)}>
            <Plus className="size-4" /> Nueva receta
          </Button>
        </div>
        {isLoading ? (
          <Spinner />
        ) : (
          <ul className="divide-y divide-line">
            {list.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => onPick(r)} className="flex w-full items-center justify-between gap-3 px-1 py-3 text-left hover:bg-canvas">
                  <span>
                    <span className="block font-semibold">{r.name}</span>
                    <span className="text-xs text-muted">
                      Por ración: {formatNumber(r.kcal, 0)} kcal · P {formatNumber(r.protein_g, 0)} g · H {formatNumber(r.carbs_g, 0)} g · G{' '}
                      {formatNumber(r.fat_g, 0)} g
                    </span>
                  </span>
                  <Plus className="size-5 text-brand-700" aria-hidden />
                </button>
              </li>
            ))}
            {!list.length && <li className="py-6 text-center text-sm text-muted">No hay recetas que coincidan.</li>}
          </ul>
        )}
      </div>
      {creating && <RecipeFormModal open onClose={() => setCreating(false)} />}
    </Modal>
  )
}

export default function PlanEditor() {
  const { planId } = useParams()
  const [params] = useSearchParams()
  const me = useMe()
  const navigate = useNavigate()
  const toast = useToast()
  const { data: plan, isLoading, error, refetch } = usePlan(planId)
  const { data: clients } = useMyClients()
  const save = useSavePlan()
  const del = useDeletePlan()

  const [owner, setOwner] = useState<string>(params.get('cliente') ?? TEMPLATE)
  const [start, setStart] = useState(toISODate())
  const [end, setEnd] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [kcal, setKcal] = useState('')
  const [protein, setProtein] = useState('')
  const [carbs, setCarbs] = useState('')
  const [fat, setFat] = useState('')
  const [split, setSplit] = useState<Record<MealType, string>>(DEFAULT_SPLIT)
  const [options, setOptions] = useState<OptionItem[]>([])
  const [picker, setPicker] = useState<MealType | null>(null)
  const [duplicateOpen, setDuplicateOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)

  const ownerName = clients?.find((c) => c.client_id === owner)?.client.full_name
  const backTo = owner && !planId ? `/clientes/${owner}` : '/nutricion'

  // Macros por defecto según el sexo indicado en la valoración del cliente (o el elegido aquí).
  const { data: intake } = useIntake(owner || undefined)
  const clientSex = owner ? (intake?.sex ?? null) : null
  const [sexChoice, setSexChoice] = useState<Sex>('female')
  const sex: Sex = clientSex ?? sexChoice
  const [macrosAuto, setMacrosAuto] = useState(true)

  const applyDefaults = (kcalValue: string, s: Sex) => {
    const k = numOrNull(kcalValue)
    if (!k) return
    const m = defaultMacros(k, s)
    setProtein(String(m.protein))
    setCarbs(String(m.carbs))
    setFat(String(m.fat))
  }

  // Si cambia el sexo de referencia (otro cliente o el selector), se recalculan los macros automáticos.
  useEffect(() => {
    if (macrosAuto) applyDefaults(kcal, sex)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sex])

  const onKcalChange = (v: string) => {
    setKcal(v)
    setDirty(true)
    if (macrosAuto) applyDefaults(v, sex)
  }
  const onMacroChange = (setter: (v: string) => void) => (v: string) => {
    setter(v)
    setMacrosAuto(false)
    setDirty(true)
  }
  const recalc = () => {
    setMacrosAuto(true)
    applyDefaults(kcal, sex)
    setDirty(true)
  }

  useEffect(() => {
    if (!plan) return
    setOwner(plan.client_id ?? TEMPLATE)
    setStart(plan.schedule?.start_date ?? toISODate())
    setEnd(plan.schedule?.end_date ?? '')
    setName(plan.name)
    setDescription(plan.description ?? '')
    setKcal(plan.kcal_target?.toString() ?? '')
    setProtein(plan.protein_target_g?.toString() ?? '')
    setCarbs(plan.carbs_target_g?.toString() ?? '')
    setFat(plan.fat_target_g?.toString() ?? '')
    // Un plan guardado con macros conserva los valores del entrenador.
    setMacrosAuto(plan.protein_target_g == null && plan.carbs_target_g == null && plan.fat_target_g == null)
    setSplit({
      breakfast: String(plan.breakfast_pct),
      lunch: String(plan.lunch_pct),
      snack: String(plan.snack_pct),
      dinner: String(plan.dinner_pct),
    })
    setOptions(plan.meals.filter((m) => m.recipe).map((m) => ({ key: newKey(), meal_type: m.meal_type, recipe: m.recipe })))
    setDirty(false)
  }, [plan])

  const touch =
    <T,>(setter: (v: T) => void) =>
    (v: T) => {
      setter(v)
      setDirty(true)
    }

  const targets = {
    kcal_target: numOrNull(kcal),
    protein_target_g: numOrNull(protein),
    carbs_target_g: numOrNull(carbs),
    fat_target_g: numOrNull(fat),
    breakfast_pct: numOrNull(split.breakfast) ?? 0,
    lunch_pct: numOrNull(split.lunch) ?? 0,
    snack_pct: numOrNull(split.snack) ?? 0,
    dinner_pct: numOrNull(split.dinner) ?? 0,
  }
  const splitSum = MEAL_ORDER.reduce((a, m) => a + (targets[MEAL_PCT_KEY[m]] ?? 0), 0)

  const onSave = async () => {
    if (!name.trim()) return setFormError('Ponle un nombre al plan.')
    if (splitSum !== 100) return setFormError(`El reparto por comidas debe sumar 100 % (ahora suma ${splitSum} %).`)
    if (owner && end && end < start) return setFormError('La fecha de fin debe ser posterior a la de inicio.')
    const empty = MEAL_ORDER.filter((m) => targets[MEAL_PCT_KEY[m]] > 0 && !options.some((o) => o.meal_type === m))
    if (empty.length) return setFormError(`Añade al menos una opción en: ${empty.map((m) => MEAL_TYPES[m]).join(', ')}.`)
    setFormError(null)
    try {
      const saved = await save.mutateAsync({
        id: planId,
        trainer_id: me.id,
        client_id: owner || null,
        schedule: owner ? { start_date: start, end_date: end || null } : null,
        name: name.trim(),
        description: description.trim() || null,
        ...targets,
        meals: MEAL_ORDER.flatMap((t) => options.filter((o) => o.meal_type === t)).map((o) => ({
          meal_type: o.meal_type,
          recipe_id: o.recipe.id,
          servings: 1,
          notes: null,
        })),
      })
      setDirty(false)
      toast.success('Plan guardado')
      if (!planId) navigate(`/nutricion/${saved.id}`, { replace: true })
    } catch (err) {
      setFormError(friendlyError(err))
    }
  }

  const onDelete = async () => {
    if (!planId || !confirm('Se eliminará el plan. Las comidas que ya registró el cliente se conservan. ¿Continuar?')) return
    try {
      await del.mutateAsync(planId)
      toast.success('Plan eliminado')
      navigate('/nutricion')
    } catch (err) {
      toast.error(err)
    }
  }

  if (planId && isLoading) return <Spinner />
  if (planId && (error || !plan)) return <ErrorState error={friendlyError(error)} onRetry={() => refetch()} />

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
      <div className="min-w-0">
        <PageHeader
          title={planId ? 'Editar plan' : 'Crear plan nutricional'}
          subtitle={owner ? `Para ${ownerName ?? 'cliente'}` : 'Plantilla (sin cliente)'}
          back={backTo}
          actions={
            <>
              {planId && (
                <Button variant="soft" onClick={() => setDuplicateOpen(true)} disabled={dirty} title={dirty ? 'Guarda antes de duplicar' : undefined}>
                  <Copy className="size-4" /> Duplicar
                </Button>
              )}
              <Button onClick={onSave} loading={save.isPending} disabled={planId ? !dirty : false}>
                Guardar plan
              </Button>
            </>
          }
        />
        <div className="flex flex-col gap-4">
          {formError && <Alert tone="error">{formError}</Alert>}
          <Card className="flex flex-col gap-4 p-5">
            <OwnerSelect
              value={owner}
              onChange={touch(setOwner)}
              hint={owner ? 'Solo este cliente verá el plan.' : 'Las plantillas no las ve ningún cliente: duplícalas para crear planes.'}
            />
            {owner && (
              <div className="grid grid-cols-2 gap-4">
                <Field label="Inicio">{(p) => <Input {...p} type="date" value={start} onChange={(e) => touch(setStart)(e.target.value)} />}</Field>
                <Field label="Fin" optional>
                  {(p) => <Input {...p} type="date" min={start} value={end} onChange={(e) => touch(setEnd)(e.target.value)} />}
                </Field>
              </div>
            )}
          </Card>
          <Field label="Nombre del plan">
            {(p) => <Input {...p} maxLength={120} placeholder="Ej.: Plan definición 2.000 kcal" value={name} onChange={(e) => touch(setName)(e.target.value)} />}
          </Field>
          <Field label="Indicaciones generales" optional>
            {(p) => (
              <Textarea {...p} rows={2} maxLength={2000} placeholder="Hidratación, horarios, sustituciones permitidas…" value={description} onChange={(e) => touch(setDescription)(e.target.value)} />
            )}
          </Field>

          <Card className="p-5">
            <h2 className="font-bold">Objetivos diarios</h2>
            <p className="mb-3 text-sm text-muted">El cliente elegirá cada día una opción por comida y la ración se ajustará a estos objetivos.</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Calorías (kcal)">{(p) => <Input {...p} type="number" min={0} value={kcal} onChange={(e) => onKcalChange(e.target.value)} />}</Field>
              <Field label="Proteína (g)">
                {(p) => <Input {...p} type="number" min={0} value={protein} onChange={(e) => onMacroChange(setProtein)(e.target.value)} />}
              </Field>
              <Field label="Hidratos (g)">
                {(p) => <Input {...p} type="number" min={0} value={carbs} onChange={(e) => onMacroChange(setCarbs)(e.target.value)} />}
              </Field>
              <Field label="Grasas (g)">
                {(p) => <Input {...p} type="number" min={0} value={fat} onChange={(e) => onMacroChange(setFat)(e.target.value)} />}
              </Field>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-canvas p-3 text-sm">
              {clientSex ? (
                <span className="flex-1">
                  Reparto por defecto para <strong>{SEX_LABELS[clientSex].toLowerCase()}</strong>, según la valoración de {ownerName ?? 'tu cliente'}:{' '}
                  {DEFAULT_MACRO_SPLIT[clientSex].protein} % proteína · {DEFAULT_MACRO_SPLIT[clientSex].carbs} % hidratos · {DEFAULT_MACRO_SPLIT[clientSex].fat} % grasas.
                </span>
              ) : (
                <label className="flex flex-1 flex-wrap items-center gap-2">
                  <span>{owner ? 'El cliente no ha indicado su sexo. Valores por defecto para' : 'Valores por defecto para'}</span>
                  <Select aria-label="Sexo de referencia para los macros" value={sexChoice} onChange={(e) => setSexChoice(e.target.value as Sex)} className="h-9 max-w-36">
                    {Object.entries(SEX_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </Select>
                  <span className="text-muted">
                    ({DEFAULT_MACRO_SPLIT[sex].protein} / {DEFAULT_MACRO_SPLIT[sex].carbs} / {DEFAULT_MACRO_SPLIT[sex].fat} %)
                  </span>
                </label>
              )}
              {macrosAuto ? (
                <Badge tone="brand">Automático</Badge>
              ) : (
                <Button variant="secondary" size="sm" onClick={recalc} disabled={!numOrNull(kcal)}>
                  <RefreshCw className="size-4" /> Recalcular macros
                </Button>
              )}
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-bold">Reparto por comidas</h2>
                <p className="text-sm text-muted">Porcentaje del objetivo diario que corresponde a cada comida.</p>
              </div>
              <Badge tone={splitSum === 100 ? 'brand' : 'danger'}>Total {splitSum} %</Badge>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {MEAL_ORDER.map((m) => {
                const t = mealTarget(targets, m)
                return (
                  <Field key={m} label={`${MEAL_TYPES[m]} (%)`} hint={t.kcal != null ? `≈ ${fmt0(t.kcal)} kcal` : undefined}>
                    {(p) => (
                      <Input
                        {...p}
                        type="number"
                        min={0}
                        max={100}
                        value={split[m]}
                        onChange={(e) => {
                          setSplit({ ...split, [m]: e.target.value })
                          setDirty(true)
                        }}
                      />
                    )}
                  </Field>
                )
              })}
            </div>
          </Card>

          {MEAL_ORDER.map((type) => {
            const list = options.filter((o) => o.meal_type === type)
            const t = mealTarget(targets, type)
            if (!t.pct && !list.length) return null
            return (
              <Card key={type}>
                <CardHeader
                  title={MEAL_TYPES[type]}
                  subtitle={
                    t.kcal != null
                      ? `Objetivo ≈ ${fmt0(t.kcal)} kcal · P ${fmt0(t.protein)} g · H ${fmt0(t.carbs)} g · G ${fmt0(t.fat)} g`
                      : `${t.pct} % del día`
                  }
                  action={
                    <Button variant="soft" size="sm" onClick={() => setPicker(type)}>
                      <Plus className="size-4" /> Opción
                    </Button>
                  }
                />
                <ul className="flex flex-col gap-2 p-5">
                  {list.map((o) => {
                    const servings = portionFor(o.recipe, t.kcal)
                    const v = scaled(o.recipe, servings)
                    const off = t.kcal ? Math.abs(v.kcal - t.kcal) / t.kcal : 0
                    // Las kcal se ajustan con la ración, pero la proteína depende de la receta:
                    // se avisa si se aleja más de un 25 % del objetivo de esta comida.
                    const proteinDev = t.protein ? (v.protein - t.protein) / t.protein : 0
                    const proteinOff = Math.abs(proteinDev) > PROTEIN_TOLERANCE
                    return (
                      <li key={o.key} className="flex flex-wrap items-center gap-3 rounded-xl bg-canvas p-3">
                        <div className="min-w-0 flex-1">
                          <Link to={`/recetas/${o.recipe.id}?raciones=${servings}&comida=${type}`} className="font-semibold hover:underline">
                            {o.recipe.name}
                          </Link>
                          <p className="text-xs text-muted">
                            {formatNumber(servings, 2)} {servings === 1 ? 'ración' : 'raciones'} → {fmt0(v.kcal)} kcal · P {fmt0(v.protein)} g · H {fmt0(v.carbs)} g · G{' '}
                            {fmt0(v.fat)} g
                          </p>
                        </div>
                        <span className="flex flex-col items-end gap-0.5 text-xs font-semibold">
                          {off > 0.1 && <span className="text-warn-700">Ajuste aproximado</span>}
                          {proteinOff && (
                            <span
                              className="inline-flex items-center gap-1 text-warn-700"
                              title={`Objetivo de proteína de esta comida: ${fmt0(t.protein)} g`}
                            >
                              <AlertTriangle className="size-3.5" aria-hidden />
                              {proteinDev < 0 ? 'Poca' : 'Mucha'} proteína ({proteinDev > 0 ? '+' : '−'}
                              {Math.round(Math.abs(proteinDev) * 100)} %)
                            </span>
                          )}
                          {off <= 0.1 && !proteinOff && <span className="text-brand-700">Encaja</span>}
                        </span>
                        <IconButton
                          label={`Quitar ${o.recipe.name}`}
                          onClick={() => {
                            setOptions(options.filter((x) => x.key !== o.key))
                            setDirty(true)
                          }}
                        >
                          <X className="size-4" />
                        </IconButton>
                      </li>
                    )
                  })}
                  {!list.length && <li className="text-sm text-muted">Añade una o varias opciones para que el cliente elija.</li>}
                </ul>
              </Card>
            )
          })}

          {planId && (
            <div>
              <Button variant="ghost" onClick={onDelete} loading={del.isPending} className="text-danger-600">
                <Trash2 className="size-4" /> Eliminar plan
              </Button>
            </div>
          )}
        </div>
      </div>

      <aside className="xl:sticky xl:top-10 xl:self-start">
        <Card className="p-5">
          <h2 className="mb-1 font-bold">Objetivo por comida</h2>
          <p className="mb-4 text-sm text-muted">Las raciones de cada opción se calculan a partir de estas kcal.</p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className="pb-2 font-semibold">
                  Comida
                </th>
                <th scope="col" className="pb-2 text-right font-semibold">
                  kcal
                </th>
                <th scope="col" className="pb-2 text-right font-semibold">
                  P
                </th>
                <th scope="col" className="pb-2 text-right font-semibold">
                  Opciones
                </th>
              </tr>
            </thead>
            <tbody>
              {MEAL_ORDER.map((m) => {
                const t = mealTarget(targets, m)
                return (
                  <tr key={m} className="border-t border-line">
                    <th scope="row" className="py-2 text-left font-medium">
                      {MEAL_TYPES[m]} <span className="text-muted">· {t.pct} %</span>
                    </th>
                    <td className="py-2 text-right tabular-nums">{fmt0(t.kcal)}</td>
                    <td className="py-2 text-right tabular-nums">{fmt0(t.protein)}</td>
                    <td className="py-2 text-right tabular-nums">{options.filter((o) => o.meal_type === m).length}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </Card>
      </aside>

      {picker && (
        <RecipePicker
          mealType={picker}
          exclude={options.filter((o) => o.meal_type === picker).map((o) => o.recipe.id)}
          onClose={() => setPicker(null)}
          onPick={(r) => {
            setOptions([...options, { key: newKey(), meal_type: picker, recipe: r }])
            setDirty(true)
            setPicker(null)
          }}
        />
      )}
      {duplicateOpen && plan && <DuplicateModal kind="plan" source={plan} onClose={() => setDuplicateOpen(false)} />}
    </div>
  )
}
