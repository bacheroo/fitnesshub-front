import { clsx } from 'clsx'
import { ArrowDown, ArrowUp, CalendarDays, Copy, CopyPlus, MessageSquareText, Plus, Trash2, TrendingUp, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMyClients } from '@/api/people'
import { useDeleteRoutine, useExercises, useRoutine, useSaveRoutine, type TrainerRoutine } from '@/api/training'
import { useMe } from '@/auth/AuthProvider'
import { ExerciseFormModal } from '@/components/ExerciseFormModal'
import { ExerciseLibraryPanel, ExerciseThumb, MuscleSummary } from '@/components/exercises'
import { DuplicateModal, OwnerSelect, TEMPLATE } from '@/components/ownership'
import { Alert, Button, Card, ErrorState, Field, IconButton, Input, Modal, PageHeader, Select, Spinner, Textarea } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { WEEKDAYS, WEEKDAYS_LONG } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'
import { formatLong, numOrNull, parseISODate, toISODate } from '@/lib/format'
import { applyProgression, dayLetter, DEFAULT_PROGRESSION, MAX_WEEKS, mesoEnd, mesoStart, type Progression } from '@/lib/mesocycle'
import type { Exercise, WeekTarget } from '@/lib/types'

// ---------------------------------------------------------------------------
// Estado del editor (todo como texto para poder editar libremente las celdas)
// ---------------------------------------------------------------------------

interface Cell {
  sets: string
  reps: string // "8" o "8-10"
  kg: string
  rir: string
}
interface ItemDraft {
  key: string
  exercise: Exercise
  rest_seconds: string
  notes: string
  showNotes: boolean
  cells: Cell[] // una por semana
}
interface DayDraft {
  key: string
  id?: string
  name: string
  weekday: number | null
  items: ItemDraft[]
}

const REST_OPTIONS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300]
const restText = (s: number) => (s === 0 ? 'Sin descanso' : s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`)
let seq = 0
const newKey = () => `k${++seq}`

const toCell = (t: WeekTarget): Cell => ({
  sets: String(t.sets),
  reps: t.reps_min != null && t.reps_max != null && t.reps_min !== t.reps_max ? `${t.reps_min}-${t.reps_max}` : String(t.reps_min ?? t.reps_max ?? ''),
  kg: t.weight_kg?.toString() ?? '',
  rir: t.rir?.toString() ?? '',
})

function parseReps(s: string): { min: number | null; max: number | null } | null {
  const v = s.trim()
  if (!v) return { min: null, max: null }
  const range = v.match(/^(\d{1,3})\s*[-–]\s*(\d{1,3})$/)
  if (range) return { min: Number(range[1]), max: Number(range[2]) }
  return /^\d{1,3}$/.test(v) ? { min: Number(v), max: Number(v) } : null
}

/** Convierte una celda a objetivo. Devuelve un mensaje si hay algún valor no válido. */
function toTarget(c: Cell): WeekTarget | string {
  const sets = numOrNull(c.sets)
  if (!sets || !Number.isInteger(sets) || sets < 1 || sets > 20) return 'las series deben ser entre 1 y 20'
  const reps = parseReps(c.reps)
  if (!reps) return 'las repeticiones deben ser un número o un rango (p. ej. 8-10)'
  if (reps.min != null && (reps.min < 1 || reps.max! > 100 || reps.min > reps.max!)) return 'revisa el rango de repeticiones'
  const kg = numOrNull(c.kg)
  if (c.kg.trim() && (kg == null || kg < 0 || kg > 1000)) return 'el peso no es válido'
  const rir = numOrNull(c.rir)
  if (c.rir.trim() && (rir == null || !Number.isInteger(rir) || rir < 0 || rir > 10)) return 'el RIR debe ser un entero entre 0 y 10'
  return { sets, reps_min: reps.min, reps_max: reps.max, weight_kg: kg, rir }
}

const resizeCells = (cells: Cell[], weeks: number): Cell[] =>
  Array.from({ length: weeks }, (_, i) => ({ ...(cells[i] ?? cells[cells.length - 1] ?? { sets: '3', reps: '8-12', kg: '', rir: '' }) }))

const newDay = (position: number, weekday: number | null = null): DayDraft => ({ key: newKey(), name: `Día ${dayLetter(position)}`, weekday, items: [] })

function fromRoutine(r: TrainerRoutine): DayDraft[] {
  return r.days.map((d) => ({
    key: newKey(),
    id: d.id,
    name: d.name,
    weekday: d.weekday,
    items: d.items
      .filter((it) => it.exercise)
      .map((it) => ({
        key: newKey(),
        exercise: it.exercise,
        rest_seconds: String(it.rest_seconds ?? 90),
        notes: it.notes ?? '',
        showNotes: !!it.notes,
        cells: resizeCells(it.week_targets.map(toCell), r.weeks),
      })),
  }))
}

// ---------------------------------------------------------------------------
// Celda semanal: series × reps, kg y RIR
// ---------------------------------------------------------------------------

const cellInput =
  'h-8 min-w-0 rounded-md border border-line bg-surface px-1 text-center text-sm tabular-nums placeholder:text-muted/50 focus:border-brand-600 focus:outline-none'

function WeekCell({ cell, label, changed, onChange }: { cell: Cell; label: string; changed: boolean; onChange: (patch: Partial<Cell>) => void }) {
  return (
    <div className={clsx('flex flex-col gap-1 rounded-lg p-1.5', changed ? 'bg-brand-50' : 'bg-canvas')}>
      <div className="flex items-center gap-1">
        <input aria-label={`Series, ${label}`} inputMode="numeric" className={clsx(cellInput, 'w-8 flex-none')} value={cell.sets} onChange={(e) => onChange({ sets: e.target.value })} />
        <span className="text-xs text-muted" aria-hidden>
          ×
        </span>
        <input aria-label={`Repeticiones, ${label}`} placeholder="reps" className={clsx(cellInput, 'w-0 flex-1')} value={cell.reps} onChange={(e) => onChange({ reps: e.target.value })} />
      </div>
      <div className="flex items-center gap-1">
        <input aria-label={`Kilos, ${label}`} inputMode="decimal" placeholder="kg" className={clsx(cellInput, 'w-0 flex-1')} value={cell.kg} onChange={(e) => onChange({ kg: e.target.value })} />
        <input aria-label={`RIR, ${label}`} inputMode="numeric" placeholder="RIR" className={clsx(cellInput, 'w-10 flex-none')} value={cell.rir} onChange={(e) => onChange({ rir: e.target.value })} />
      </div>
    </div>
  )
}

const sameCell = (a?: Cell, b?: Cell) => !!a && !!b && a.sets === b.sets && a.reps === b.reps && a.kg === b.kg && a.rir === b.rir

// ---------------------------------------------------------------------------
// Progresión automática
// ---------------------------------------------------------------------------

function ProgressionModal({
  weeks,
  items,
  onApply,
  onClose,
}: {
  weeks: number
  items: ItemDraft[]
  onApply: (keys: string[], p: Progression | null) => void
  onClose: () => void
}) {
  const [scope, setScope] = useState('all')
  const [kg, setKg] = useState(String(DEFAULT_PROGRESSION.kgPerWeek))
  const [reps, setReps] = useState('0')
  const [setEvery, setSetEvery] = useState('0')
  const [rirFrom, setRirFrom] = useState('')
  const [rirTo, setRirTo] = useState('')
  const [deload, setDeload] = useState(weeks >= 4)
  const [deloadPct, setDeloadPct] = useState('60')
  const keys = scope === 'all' ? items.map((i) => i.key) : [scope]

  const apply = () =>
    onApply(keys, {
      kgPerWeek: numOrNull(kg) ?? 0,
      repsPerWeek: numOrNull(reps) ?? 0,
      addSetEvery: numOrNull(setEvery) ?? 0,
      rirFrom: rirFrom === '' ? null : Number(rirFrom),
      rirTo: rirTo === '' ? null : Number(rirTo),
      deload,
      deloadPct: numOrNull(deloadPct) ?? 60,
    })

  const rirOptions = (
    <>
      <option value="">Sin RIR</option>
      {Array.from({ length: 6 }, (_, i) => (
        <option key={i} value={i}>
          {i}
        </option>
      ))}
    </>
  )

  return (
    <Modal
      open
      onClose={onClose}
      title="Progresión automática"
      footer={
        <>
          <Button variant="secondary" onClick={() => onApply(keys, null)}>
            Copiar semana 1 sin cambios
          </Button>
          <Button onClick={apply}>
            <TrendingUp className="size-4" /> Aplicar progresión
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Parte de los valores de la <strong>semana 1</strong> y recalcula las semanas 2 a {weeks}. Después puedes retocar cualquier celda a mano.
        </p>
        <Field label="Aplicar a">
          {(p) => (
            <Select {...p} value={scope} onChange={(e) => setScope(e.target.value)}>
              <option value="all">Todos los ejercicios del día</option>
              {items.map((it) => (
                <option key={it.key} value={it.key}>
                  {it.exercise.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Peso por semana (kg)" hint="Negativo para bajar">
            {(p) => <Input {...p} type="number" inputMode="decimal" step={0.5} value={kg} onChange={(e) => setKg(e.target.value)} />}
          </Field>
          <Field label="Repeticiones por semana">
            {(p) => <Input {...p} type="number" inputMode="numeric" step={1} value={reps} onChange={(e) => setReps(e.target.value)} />}
          </Field>
          <Field label="Añadir una serie">
            {(p) => (
              <Select {...p} value={setEvery} onChange={(e) => setSetEvery(e.target.value)}>
                <option value="0">Nunca</option>
                <option value="1">Cada semana</option>
                <option value="2">Cada 2 semanas</option>
                <option value="3">Cada 3 semanas</option>
              </Select>
            )}
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="RIR inicial">
              {(p) => (
                <Select {...p} value={rirFrom} onChange={(e) => setRirFrom(e.target.value)}>
                  {rirOptions}
                </Select>
              )}
            </Field>
            <Field label="RIR final">
              {(p) => (
                <Select {...p} value={rirTo} onChange={(e) => setRirTo(e.target.value)}>
                  {rirOptions}
                </Select>
              )}
            </Field>
          </div>
        </div>
        {weeks > 1 && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-canvas p-3">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" className="size-4 accent-brand-700" checked={deload} onChange={(e) => setDeload(e.target.checked)} />
              Semana {weeks} de descarga
            </label>
            {deload && (
              <label className="flex items-center gap-2 text-sm text-muted">
                al
                <Input aria-label="Porcentaje del peso en la descarga" type="number" min={30} max={100} className="h-9 w-20" value={deloadPct} onChange={(e) => setDeloadPct(e.target.value)} />% del peso y menos series
              </label>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------------

export default function RoutineEditor() {
  const { routineId } = useParams()
  const [params] = useSearchParams()
  const me = useMe()
  const navigate = useNavigate()
  const toast = useToast()
  const { data: routine, isLoading, error, refetch } = useRoutine(routineId)
  const { data: exercises, isLoading: loadingEx } = useExercises()
  const { data: clients } = useMyClients()
  const save = useSaveRoutine()
  const del = useDeleteRoutine()

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [owner, setOwner] = useState<string>(params.get('cliente') ?? TEMPLATE)
  const [weeks, setWeeks] = useState(4)
  const [start, setStart] = useState(toISODate())
  const [days, setDays] = useState<DayDraft[]>(() => [newDay(0, 1)])
  const [activeKey, setActiveKey] = useState<string>(() => days[0]?.key ?? '')
  const [summaryWeek, setSummaryWeek] = useState(1)
  const [formError, setFormError] = useState<string | null>(null)
  const [duplicateOpen, setDuplicateOpen] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [customOpen, setCustomOpen] = useState(false)
  const [progressionOpen, setProgressionOpen] = useState(false)
  const [dirty, setDirty] = useState(false)

  const ownerName = clients?.find((c) => c.client_id === owner)?.client.full_name
  const backTo = owner && !routineId ? `/clientes/${owner}` : '/rutinas'
  const active = days.find((d) => d.key === activeKey) ?? days[0]
  const activeIndex = days.findIndex((d) => d.key === active?.key)

  useEffect(() => {
    if (!routine) return
    const loaded = fromRoutine(routine)
    setName(routine.name)
    setDescription(routine.description ?? '')
    setOwner(routine.client_id ?? TEMPLATE)
    setWeeks(routine.weeks)
    setStart(routine.schedule?.start_date ?? toISODate())
    setDays(loaded.length ? loaded : [newDay(0)])
    setActiveKey(loaded[0]?.key ?? '')
    setDirty(false)
  }, [routine])

  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  const touch = () => setDirty(true)
  const updateDay = (key: string, patch: Partial<DayDraft> | ((d: DayDraft) => DayDraft)) => {
    setDays((list) => list.map((d) => (d.key === key ? (typeof patch === 'function' ? patch(d) : { ...d, ...patch }) : d)))
    touch()
  }
  const updateItem = (itemKey: string, patch: (it: ItemDraft) => ItemDraft) =>
    active && updateDay(active.key, (d) => ({ ...d, items: d.items.map((it) => (it.key === itemKey ? patch(it) : it)) }))

  const changeWeeks = (n: number) => {
    setWeeks(n)
    setSummaryWeek((w) => Math.min(w, n))
    setDays((list) => list.map((d) => ({ ...d, items: d.items.map((it) => ({ ...it, cells: resizeCells(it.cells, n) })) })))
    touch()
  }

  const addDay = () => {
    const used = new Set(days.map((d) => d.weekday))
    const lastWd = Math.max(0, ...days.map((d) => d.weekday ?? 0))
    const next = [1, 2, 3, 4, 5, 6, 7].find((w) => w > lastWd && !used.has(w)) ?? [1, 2, 3, 4, 5, 6, 7].find((w) => !used.has(w)) ?? null
    const d = newDay(days.length, next)
    setDays((list) => [...list, d])
    setActiveKey(d.key)
    touch()
  }
  const duplicateDay = () => {
    if (!active) return
    const used = new Set(days.map((d) => d.weekday))
    const copy: DayDraft = {
      ...newDay(days.length, [1, 2, 3, 4, 5, 6, 7].find((w) => !used.has(w)) ?? null),
      name: `${active.name} (copia)`.slice(0, 60),
      items: active.items.map((it) => ({ ...it, key: newKey(), cells: it.cells.map((c) => ({ ...c })) })),
    }
    setDays((list) => [...list, copy])
    setActiveKey(copy.key)
    touch()
  }
  const removeDay = () => {
    if (!active || days.length === 1) return
    if (active.items.length && !confirm(`¿Eliminar «${active.name}» y sus ${active.items.length} ejercicios?`)) return
    const rest = days.filter((d) => d.key !== active.key)
    setDays(rest)
    setActiveKey(rest[Math.max(0, activeIndex - 1)]?.key ?? '')
    touch()
  }
  const moveDay = (dir: -1 | 1) => {
    setDays((list) => {
      const next = [...list]
      const [d] = next.splice(activeIndex, 1)
      next.splice(activeIndex + dir, 0, d)
      return next
    })
    touch()
  }

  const addExercise = (e: Exercise) => {
    if (!active) return
    updateDay(active.key, (d) => ({
      ...d,
      items: [
        ...d.items,
        {
          key: newKey(),
          exercise: e,
          rest_seconds: '90',
          notes: '',
          showNotes: false,
          cells: resizeCells([{ sets: '3', reps: '8-12', kg: '', rir: '' }], weeks),
        },
      ],
    }))
    setLibraryOpen(false)
    toast.success(`${e.name} añadido a ${active.name}`)
  }
  const moveItem = (index: number, dir: -1 | 1) =>
    active &&
    updateDay(active.key, (d) => {
      const items = [...d.items]
      const [it] = items.splice(index, 1)
      items.splice(index + dir, 0, it)
      return { ...d, items }
    })

  const applyToItems = (keys: string[], p: Progression | null) => {
    if (!active) return
    for (const it of active.items.filter((i) => keys.includes(i.key))) {
      const base = toTarget(it.cells[0])
      if (typeof base === 'string') {
        toast.error(`Revisa la semana 1 de ${it.exercise.name}: ${base}.`)
        return
      }
    }
    updateDay(active.key, (d) => ({
      ...d,
      items: d.items.map((it) => {
        if (!keys.includes(it.key)) return it
        const base = toTarget(it.cells[0]) as WeekTarget
        const targets = p ? applyProgression(base, weeks, p) : Array.from({ length: weeks }, () => base)
        return { ...it, cells: targets.map(toCell) }
      }),
    }))
    setProgressionOpen(false)
    toast.success(p ? 'Progresión aplicada' : 'Semana 1 copiada al resto')
  }

  const onSave = async () => {
    if (!name.trim()) return setFormError('Ponle un título al mesociclo.')
    const payloadDays = []
    for (const d of days) {
      if (!d.name.trim()) return setFormError('Todos los días necesitan un nombre.')
      if (!d.items.length) return setFormError(`Añade al menos un ejercicio a «${d.name}».`)
      const items = []
      for (const it of d.items) {
        const targets: WeekTarget[] = []
        for (const [w, c] of it.cells.entries()) {
          const t = toTarget(c)
          if (typeof t === 'string') {
            setActiveKey(d.key)
            return setFormError(`${d.name} · ${it.exercise.name} · semana ${w + 1}: ${t}.`)
          }
          targets.push(t)
        }
        items.push({ exercise_id: it.exercise.id, rest_seconds: numOrNull(it.rest_seconds), notes: it.notes.trim() || null, week_targets: targets })
      }
      payloadDays.push({ id: d.id, name: d.name.trim(), weekday: d.weekday, items })
    }
    setFormError(null)
    try {
      const saved = await save.mutateAsync({
        id: routineId,
        trainer_id: me.id,
        client_id: owner || null,
        name: name.trim(),
        description: description.trim() || null,
        weeks,
        days: payloadDays,
        start_date: owner ? start : null,
      })
      setDirty(false)
      toast.success('Mesociclo guardado')
      if (!routineId) navigate(`/rutinas/${saved.id}`, { replace: true })
      else refetch()
    } catch (err) {
      setFormError(friendlyError(err))
    }
  }

  const onDelete = async () => {
    if (!routineId || !confirm('Se eliminará el mesociclo. El historial de sesiones del cliente se conserva. ¿Continuar?')) return
    try {
      await del.mutateAsync(routineId)
      toast.success('Mesociclo eliminado')
      navigate('/rutinas')
    } catch (err) {
      toast.error(err)
    }
  }

  // Resumen semanal: series por músculo de todos los días en la semana elegida.
  const summary = useMemo(() => {
    const items = days.flatMap((d) => d.items.map((it) => ({ sets: numOrNull(it.cells[summaryWeek - 1]?.sets) ?? 0, exercise: it.exercise })))
    return { items, sets: items.reduce((a, i) => a + i.sets, 0), exercises: days.reduce((a, d) => a + d.items.length, 0) }
  }, [days, summaryWeek])

  if (routineId && isLoading) return <Spinner />
  if (routineId && (error || !routine)) return <ErrorState error={friendlyError(error)} onRetry={() => refetch()} />

  const usedWeekdays = new Set(days.filter((d) => d.key !== active?.key).map((d) => d.weekday))
  const startMonday = mesoStart(start || toISODate())
  const weekNumbers = Array.from({ length: weeks }, (_, i) => i + 1)

  return (
    <div className="min-w-0">
      <PageHeader
        title={routineId ? 'Editar mesociclo' : 'Crear mesociclo'}
        subtitle={owner ? `Para ${ownerName ?? 'cliente'}` : 'Plantilla (sin cliente)'}
        back={backTo}
        actions={
          <>
            {routineId && (
              <Button variant="soft" onClick={() => setDuplicateOpen(true)} disabled={dirty} title={dirty ? 'Guarda antes de duplicar' : undefined}>
                <Copy className="size-4" /> Duplicar
              </Button>
            )}
            <Button onClick={onSave} loading={save.isPending} disabled={routineId ? !dirty : false}>
              Guardar mesociclo
            </Button>
          </>
        }
      />

      <div className="flex flex-col gap-6">
        {formError && <Alert tone="error">{formError}</Alert>}

        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <Card className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Título del mesociclo" className="sm:col-span-2">
              {(p) => (
                <Input
                  {...p}
                  placeholder="Ej.: Hipertrofia torso-pierna, Bloque de fuerza…"
                  maxLength={120}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value)
                    touch()
                  }}
                />
              )}
            </Field>
            <OwnerSelect
              value={owner}
              onChange={(v) => {
                setOwner(v)
                touch()
              }}
              hint={owner ? 'Solo este cliente lo verá.' : 'Las plantillas no las ve ningún cliente.'}
            />
            <Field label="Duración">
              {(p) => (
                <Select {...p} value={weeks} onChange={(e) => changeWeeks(Number(e.target.value))}>
                  {Array.from({ length: MAX_WEEKS }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'semana' : 'semanas'}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {owner && (
              <Field
                label="Semana de inicio"
                className="sm:col-span-2"
                hint={`Del ${formatLong(parseISODate(startMonday))} al ${formatLong(parseISODate(mesoEnd(startMonday, weeks)))}. Las semanas van de lunes a domingo.`}
              >
                {(p) => (
                  <Input
                    {...p}
                    type="date"
                    value={start}
                    onChange={(e) => {
                      setStart(e.target.value)
                      touch()
                    }}
                  />
                )}
              </Field>
            )}
            <Field label="Descripción" optional className="sm:col-span-2">
              {(p) => (
                <Textarea
                  {...p}
                  rows={2}
                  maxLength={2000}
                  placeholder="Objetivo del bloque, calentamiento, indicaciones generales…"
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value)
                    touch()
                  }}
                />
              )}
            </Field>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold">Resumen semanal</h2>
              {weeks > 1 && (
                <Select aria-label="Semana del resumen" value={summaryWeek} onChange={(e) => setSummaryWeek(Number(e.target.value))} className="h-9 w-auto">
                  {weekNumbers.map((w) => (
                    <option key={w} value={w}>
                      Semana {w}
                    </option>
                  ))}
                </Select>
              )}
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2">
              <div>
                <dt className="text-xs text-muted">Días</dt>
                <dd className="text-xl font-extrabold">{days.length}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Ejercicios</dt>
                <dd className="text-xl font-extrabold">{summary.exercises}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Series</dt>
                <dd className="text-xl font-extrabold">{summary.sets}</dd>
              </div>
            </dl>
            <div className="mt-4">
              <MuscleSummary items={summary.items} />
            </div>
          </Card>
        </div>

        {/* Días del mesociclo */}
        <section aria-labelledby="days-title" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="days-title" className="mr-2 flex items-center gap-2 text-lg font-bold">
              <CalendarDays className="size-5 text-brand-700" aria-hidden /> Días de entrenamiento
            </h2>
            <div role="tablist" aria-label="Días del mesociclo" className="flex flex-wrap gap-2">
              {days.map((d) => {
                const on = d.key === active?.key
                return (
                  <button
                    key={d.key}
                    role="tab"
                    type="button"
                    aria-selected={on}
                    onClick={() => setActiveKey(d.key)}
                    className={clsx(
                      'flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold',
                      on ? 'border-brand-700 bg-brand-700 text-white' : 'border-line bg-surface hover:border-brand-200',
                    )}
                  >
                    {d.weekday && <span className={clsx('rounded-md px-1.5 text-xs', on ? 'bg-white/20' : 'bg-canvas text-muted')}>{WEEKDAYS[d.weekday - 1]}</span>}
                    {d.name}
                    <span className={clsx('text-xs font-normal', on ? 'text-white/80' : 'text-muted')}>{d.items.length}</span>
                  </button>
                )
              })}
              <Button variant="ghost" size="sm" onClick={addDay} disabled={days.length >= 7}>
                <Plus className="size-4" /> Añadir día
              </Button>
            </div>
          </div>

          {active && (
            <Card>
              <div className="flex flex-wrap items-end gap-3 border-b border-line p-5">
                <Field label="Nombre del día" className="min-w-40 flex-1">
                  {(p) => <Input {...p} maxLength={60} placeholder="Ej.: Torso, Pierna, Empuje…" value={active.name} onChange={(e) => updateDay(active.key, { name: e.target.value })} />}
                </Field>
                <Field label="Día de la semana" className="w-44">
                  {(p) => (
                    <Select {...p} value={active.weekday ?? ''} onChange={(e) => updateDay(active.key, { weekday: e.target.value ? Number(e.target.value) : null })}>
                      <option value="">Sin día fijo</option>
                      {WEEKDAYS_LONG.map((w, i) => (
                        <option key={w} value={i + 1} disabled={usedWeekdays.has(i + 1)}>
                          {w}
                          {usedWeekdays.has(i + 1) ? ' (ocupado)' : ''}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <div className="flex gap-1">
                  <IconButton label="Mover día a la izquierda" onClick={() => moveDay(-1)} disabled={activeIndex === 0}>
                    <ArrowUp className="size-4 -rotate-90" />
                  </IconButton>
                  <IconButton label="Mover día a la derecha" onClick={() => moveDay(1)} disabled={activeIndex === days.length - 1}>
                    <ArrowDown className="size-4 -rotate-90" />
                  </IconButton>
                  <IconButton label="Duplicar día" onClick={duplicateDay} disabled={days.length >= 7}>
                    <CopyPlus className="size-4" />
                  </IconButton>
                  <IconButton label="Eliminar día" onClick={removeDay} disabled={days.length === 1}>
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
                <p className="text-sm text-muted">
                  En cada semana: <strong className="text-ink">series × repeticiones</strong> (p. ej. 8 o 8-10), <strong className="text-ink">kg</strong> y{' '}
                  <strong className="text-ink">RIR</strong>. Las celdas que cambian respecto a la semana anterior se resaltan.
                </p>
                <div className="flex gap-2">
                  {weeks > 1 && (
                    <Button variant="soft" size="sm" onClick={() => setProgressionOpen(true)} disabled={!active.items.length}>
                      <TrendingUp className="size-4" /> Progresión automática
                    </Button>
                  )}
                  <Button size="sm" onClick={() => setLibraryOpen(true)}>
                    <Plus className="size-4" /> Añadir ejercicio
                  </Button>
                </div>
              </div>

              {active.items.length ? (
                <div className="overflow-x-auto pt-2 pb-4">
                  <table className="mr-5 w-full border-separate border-spacing-x-0 border-spacing-y-2 text-sm">
                    <thead>
                      <tr className="text-xs text-muted uppercase">
                        <th scope="col" className="sticky left-0 z-10 min-w-60 bg-surface py-1 pl-5 text-left font-semibold">
                          Ejercicio
                        </th>
                        {weekNumbers.map((w) => (
                          <th key={w} scope="col" className="min-w-34 px-1 py-1 font-semibold">
                            Sem {w}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {active.items.map((it, i) => (
                        <tr key={it.key} className="align-top">
                          <th scope="row" className="sticky left-0 z-10 bg-surface pr-3 pl-5 text-left font-normal">
                            <div className="flex items-center gap-2">
                              <ExerciseThumb exercise={it.exercise} size="sm" />
                              <Link to={`/ejercicios/${it.exercise.id}`} className="min-w-0 flex-1 truncate font-semibold hover:underline">
                                {it.exercise.name}
                              </Link>
                            </div>
                            <div className="mt-1.5 flex items-center gap-1">
                              <Select
                                aria-label={`Descanso de ${it.exercise.name}`}
                                value={it.rest_seconds}
                                onChange={(e) => updateItem(it.key, (x) => ({ ...x, rest_seconds: e.target.value }))}
                                className="h-8 w-auto py-0 text-xs"
                              >
                                {REST_OPTIONS.map((s) => (
                                  <option key={s} value={s}>
                                    {restText(s)}
                                  </option>
                                ))}
                              </Select>
                              <IconButton label={`Nota para ${it.exercise.name}`} onClick={() => updateItem(it.key, (x) => ({ ...x, showNotes: !x.showNotes }))}>
                                <MessageSquareText className={clsx('size-4', it.notes && 'text-brand-700')} />
                              </IconButton>
                              <IconButton label="Subir" onClick={() => moveItem(i, -1)} disabled={i === 0}>
                                <ArrowUp className="size-4" />
                              </IconButton>
                              <IconButton label="Bajar" onClick={() => moveItem(i, 1)} disabled={i === active.items.length - 1}>
                                <ArrowDown className="size-4" />
                              </IconButton>
                              <IconButton
                                label={`Quitar ${it.exercise.name}`}
                                onClick={() => updateDay(active.key, (d) => ({ ...d, items: d.items.filter((x) => x.key !== it.key) }))}
                              >
                                <X className="size-4" />
                              </IconButton>
                            </div>
                            {it.showNotes && (
                              <Textarea
                                aria-label={`Nota para ${it.exercise.name}`}
                                rows={2}
                                maxLength={500}
                                placeholder="Técnica, tempo, sustituciones…"
                                className="mt-1.5 text-xs"
                                value={it.notes}
                                onChange={(e) => updateItem(it.key, (x) => ({ ...x, notes: e.target.value }))}
                              />
                            )}
                          </th>
                          {it.cells.map((c, w) => (
                            <td key={w} className="px-1">
                              <WeekCell
                                cell={c}
                                label={`semana ${w + 1} de ${it.exercise.name}`}
                                changed={w > 0 && !sameCell(c, it.cells[w - 1])}
                                onChange={(patch) => updateItem(it.key, (x) => ({ ...x, cells: x.cells.map((cc, j) => (j === w ? { ...cc, ...patch } : cc)) }))}
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="text-xs text-muted">
                        <th scope="row" className="sticky left-0 bg-surface pl-5 text-left font-semibold">
                          Series del día
                        </th>
                        {weekNumbers.map((w) => (
                          <td key={w} className="text-center font-semibold tabular-nums">
                            {active.items.reduce((a, it) => a + (numOrNull(it.cells[w - 1]?.sets) ?? 0), 0)}
                          </td>
                        ))}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ) : (
                <div className="p-5">
                  <div className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">
                    Este día aún no tiene ejercicios.{' '}
                    <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => setLibraryOpen(true)}>
                      Añade el primero
                    </button>
                    .
                  </div>
                </div>
              )}
            </Card>
          )}
        </section>

        {routineId && (
          <div>
            <Button variant="ghost" onClick={onDelete} loading={del.isPending} className="text-danger-600">
              <Trash2 className="size-4" /> Eliminar mesociclo
            </Button>
          </div>
        )}
      </div>

      <Modal open={libraryOpen} onClose={() => setLibraryOpen(false)} title={`Añadir ejercicio a ${active?.name ?? 'el día'}`} size="lg">
        <div className="h-[60dvh]">
          <ExerciseLibraryPanel
            exercises={exercises}
            loading={loadingEx}
            onPick={addExercise}
            action={
              <button type="button" onClick={() => setCustomOpen(true)} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
                <Plus className="size-4" /> Ejercicio personalizado
              </button>
            }
            className="h-full"
          />
        </div>
      </Modal>
      {customOpen && <ExerciseFormModal open onClose={() => setCustomOpen(false)} onSaved={addExercise} />}
      {progressionOpen && active && <ProgressionModal weeks={weeks} items={active.items} onApply={applyToItems} onClose={() => setProgressionOpen(false)} />}
      {duplicateOpen && routine && <DuplicateModal kind="routine" source={routine} onClose={() => setDuplicateOpen(false)} />}
    </div>
  )
}

