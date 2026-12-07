import { clsx } from 'clsx'
import { Check, Plus, Timer, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLogSession, useRoutineAssignments, useSessions, useUpdateSession } from '@/api/training'
import { useMe } from '@/auth/AuthProvider'
import { ExerciseThumb } from '@/components/exercises'
import { Alert, Button, Card, ErrorState, Field, IconButton, Input, Modal, PageHeader, Select, Spinner, Textarea } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { friendlyError } from '@/lib/errors'
import { numOrNull, restLabel, toISODate } from '@/lib/format'
import { mesoProgress, targetFor, targetLabel } from '@/lib/mesocycle'
import type { RoutineExerciseWithExercise } from '@/lib/types'

interface SetRow {
  weight: string
  reps: string
  rir: string
  done: boolean
}
interface Draft {
  startedAt: number
  sets: Record<string, SetRow[]> // clave: routine_exercise.id
}

const draftKey = (assignmentId: string, dayId: string, week: number) => `fh-workout-${assignmentId}-${dayId}-w${week}`

function loadDraft(key: string): Draft | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const draft = JSON.parse(raw) as Draft
    // Los borradores guardados antes de pedir el RIR no lo traen.
    for (const rows of Object.values(draft.sets)) for (const row of rows) row.rir ??= ''
    return draft
  } catch {
    return null
  }
}
function saveDraft(key: string, d: Draft) {
  try {
    localStorage.setItem(key, JSON.stringify(d))
  } catch {
    /* almacenamiento no disponible: el registro sigue funcionando en memoria */
  }
}
function clearDraft(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    /* noop */
  }
}

const validRir = (v: string) => /^\d{1,2}$/.test(v.trim()) && Number(v) <= 10

function RestTimer({ seconds, onClose }: { seconds: number; onClose: () => void }) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    const t = setInterval(() => setLeft((l) => l - 1), 1000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    if (left <= 0) {
      if ('vibrate' in navigator) navigator.vibrate?.(300)
      onClose()
    }
  }, [left, onClose])
  return (
    <div role="timer" aria-live="polite" className="fixed inset-x-4 bottom-20 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-white shadow-xl lg:bottom-6">
      <Timer className="size-5" aria-hidden />
      <span className="flex-1 text-sm">Descanso</span>
      <span className="font-mono text-2xl font-bold tabular-nums">
        {Math.floor(Math.max(left, 0) / 60)}:{String(Math.max(left, 0) % 60).padStart(2, '0')}
      </span>
      <button type="button" onClick={() => setLeft((l) => l + 15)} className="rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold">
        +15 s
      </button>
      <button type="button" onClick={onClose} aria-label="Saltar descanso" className="rounded-lg bg-white/10 p-1.5">
        <X className="size-4" />
      </button>
    </div>
  )
}

export default function WorkoutLogger() {
  const { assignmentId = '', dayId = '' } = useParams()
  const me = useMe()
  const navigate = useNavigate()
  const toast = useToast()
  const [params] = useSearchParams()
  const { data: assignments, isLoading: loadingAssignments } = useRoutineAssignments({ clientId: me.id })
  const { data: sessions = [], isLoading: loadingSessions } = useSessions(me.id)
  const logSession = useLogSession()
  const updateSession = useUpdateSession()
  const isLoading = loadingAssignments || loadingSessions
  const a = assignments?.find((x) => x.id === assignmentId)
  const day = a?.routine.days.find((d) => d.id === dayId)
  const progress = a ? mesoProgress(a.routine) : null
  const week = Number(params.get('semana')) || progress?.currentWeek || 1
  // Si este día ya se hizo en esta semana, se abre la sesión registrada para corregirla.
  const existing = sessions.find((s) => s.day_id === dayId && s.week === week)
  const key = draftKey(assignmentId, dayId, week)

  const [draft, setDraft] = useState<Draft | null>(null)
  const [rest, setRest] = useState<number | null>(null)
  const [finishOpen, setFinishOpen] = useState(false)
  const [effort, setEffort] = useState('')
  const [notes, setNotes] = useState('')
  const [date, setDate] = useState(toISODate())
  const [error, setError] = useState<string | null>(null)
  const [missingRir, setMissingRir] = useState<string | null>(null)
  const restKey = useRef(0)

  useEffect(() => {
    if (!day || draft || isLoading) return
    if (existing) {
      const sets: Draft['sets'] = {}
      const used = new Set<string>()
      for (const it of day.items) {
        // Si un ejercicio se repite en el día, sus series van a la primera aparición.
        const logged = used.has(it.exercise_id) ? [] : existing.sets.filter((x) => x.exercise_id === it.exercise_id)
        used.add(it.exercise_id)
        sets[it.id] = logged.length
          ? logged.map((x) => ({ weight: x.weight_kg?.toString() ?? '', reps: x.reps?.toString() ?? '', rir: x.rir?.toString() ?? '', done: true }))
          : Array.from({ length: targetFor(it, week).sets }, () => ({ weight: '', reps: '', rir: '', done: false }))
      }
      setEffort(existing.perceived_effort?.toString() ?? '')
      setNotes(existing.notes ?? '')
      setDate(existing.performed_on)
      setDraft({ startedAt: Date.now(), sets })
      return
    }
    const saved = loadDraft(key)
    if (saved) return setDraft(saved)
    const sets: Draft['sets'] = {}
    for (const it of day.items) {
      sets[it.id] = Array.from({ length: targetFor(it, week).sets }, () => ({ weight: '', reps: '', rir: '', done: false }))
    }
    setDraft({ startedAt: Date.now(), sets })
  }, [day, draft, existing, isLoading, key, week])

  useEffect(() => {
    if (draft && !existing) saveDraft(key, draft)
  }, [draft, existing, key])

  if (isLoading || (day && !draft)) return <Spinner />
  if (!a || !day || !draft || !progress) return <ErrorState error="No encontramos este día de entrenamiento." />
  if (!existing && progress.isSkipped(week, day.id)) return <ErrorState error="Tu entrenador/a ha saltado este día: no tienes que hacerlo." />
  if (!existing && (progress.finished || week !== progress.currentWeek)) {
    return <ErrorState error={`Esta semana aún no está disponible: antes tienes que completar la semana ${progress.currentWeek}.`} />
  }

  const items = day.items.filter((it) => it.exercise)
  const back = `/entrenar/${a.id}?dia=${day.id}&semana=${week}`

  // Referencia: el objetivo de esta semana del mesociclo.
  const suggested = (it: RoutineExerciseWithExercise) => {
    const t = targetFor(it, week)
    return { weight: t.weight_kg ?? null, reps: t.reps_max ?? t.reps_min ?? null }
  }

  const updateSet = (itemId: string, i: number, patch: Partial<SetRow>) =>
    setDraft((d) => d && { ...d, sets: { ...d.sets, [itemId]: d.sets[itemId].map((s, j) => (j === i ? { ...s, ...patch } : s)) } })

  const toggleDone = (it: RoutineExerciseWithExercise, i: number) => {
    const row = draft.sets[it.id][i]
    if (row.done) return updateSet(it.id, i, { done: false })
    // El RIR es lo que el cliente ha sentido en esa serie: no se rellena con el objetivo.
    if (!validRir(row.rir)) {
      setMissingRir(`${it.id}:${i}`)
      document.getElementById(`rir-${it.id}-${i}`)?.focus()
      toast.error('Anota el RIR de la serie (de 0 a 10) antes de marcarla.')
      return
    }
    setMissingRir(null)
    const sug = suggested(it)
    // Un toque: si el campo está vacío se usa el valor sugerido.
    updateSet(it.id, i, {
      done: true,
      weight: row.weight || (sug.weight != null ? String(sug.weight) : ''),
      reps: row.reps || (sug.reps != null ? String(sug.reps) : ''),
    })
    if (it.rest_seconds) {
      restKey.current++
      setRest(it.rest_seconds)
    }
  }

  const doneCount = Object.values(draft.sets).flat().filter((s) => s.done).length
  const totalCount = Object.values(draft.sets).flat().length
  const elapsed = Math.round((Date.now() - draft.startedAt) / 60000)

  const onFinish = async () => {
    const sets = items.flatMap((it) =>
      draft.sets[it.id]
        .map((s, i) => ({ s, i }))
        .filter(({ s }) => s.done)
        .map(({ s, i }) => ({
          exercise_id: it.exercise_id,
          exercise_name: it.exercise.name,
          set_number: i + 1,
          weight_kg: numOrNull(s.weight),
          reps: numOrNull(s.reps),
          rir: numOrNull(s.rir),
        })),
    )
    if (!sets.length) return setError('Marca al menos una serie como completada.')
    // Al editar, las series anteriores a pedir el RIR pueden seguir sin él.
    const badRir = items.some((it) => draft.sets[it.id].some((s) => s.done && (s.rir.trim() ? !validRir(s.rir) : !existing)))
    if (badRir) return setError('Revisa el RIR de las series marcadas: debe ser un número de 0 a 10.')
    if (!date || date > toISODate()) return setError('La fecha no puede ser futura.')
    setError(null)
    try {
      if (existing) {
        // Se conservan las series de ejercicios que el entrenador haya quitado después.
        const kept = existing.sets
          .filter((x) => !items.some((it) => it.exercise_id === x.exercise_id))
          .map(({ exercise_id, exercise_name, set_number, reps, weight_kg, rir }) => ({ exercise_id, exercise_name, set_number, reps, weight_kg, rir }))
        await updateSession.mutateAsync({
          id: existing.id,
          oldSetIds: existing.sets.map((x) => x.id),
          session: { performed_on: date, perceived_effort: numOrNull(effort), notes: notes.trim() || null },
          sets: [...sets, ...kept],
        })
        toast.success('Sesión actualizada')
        navigate(back, { replace: true })
        return
      }
      await logSession.mutateAsync({
        session: {
          client_id: me.id,
          routine_id: a.routine_id,
          day_id: day.id,
          week,
          routine_name: `${a.routine.name} · ${day.name}`.slice(0, 200),
          performed_on: toISODate(),
          duration_minutes: Math.min(600, Math.max(1, elapsed)),
          perceived_effort: numOrNull(effort),
          notes: notes.trim() || null,
        },
        sets,
      })
      clearDraft(key)
      toast.success(progress.completed + 1 === progress.total ? '¡Mesociclo completado! Enhorabuena 🏆' : '¡Sesión guardada! Buen trabajo 💪')
      navigate(`/entrenar/${a.id}`, { replace: true })
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  const onDiscard = () => {
    if (existing) return navigate(back)
    if (!confirm('Se perderán las series registradas en esta sesión. ¿Descartar?')) return
    clearDraft(key)
    navigate(back)
  }

  return (
    <>
      <PageHeader
        title={day.name}
        subtitle={`${existing ? 'Editando · ' : ''}${a.routine.name}${a.routine.weeks > 1 ? ` · semana ${week} de ${a.routine.weeks}` : ''} · ${doneCount} de ${totalCount} series${existing ? '' : ` · ${elapsed} min`}`}
        back={back}
        actions={
          <>
            <Button variant="ghost" onClick={onDiscard}>
              {existing ? 'Cancelar' : 'Descartar'}
            </Button>
            <Button onClick={() => setFinishOpen(true)} disabled={!doneCount}>
              {existing ? 'Guardar' : 'Terminar'}
            </Button>
          </>
        }
      />

      <ol className="flex flex-col gap-4">
        {items.map((it) => {
          const rows = draft.sets[it.id] ?? []
          const target = targetFor(it, week)
          return (
            <Card as="li" key={it.id} className="p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <ExerciseThumb exercise={it.exercise} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{it.exercise.name}</p>
                  <p className="text-xs text-muted">
                    Objetivo{a.routine.weeks > 1 ? ` semana ${week}` : ''}: <strong className="text-brand-700">{targetLabel(target)}</strong> · descanso{' '}
                    {restLabel(it.rest_seconds)}
                  </p>
                </div>
              </div>
              {it.notes && <p className="mt-3 rounded-lg bg-warn-50 px-3 py-2 text-sm text-warn-700">{it.notes}</p>}

              <table className="mt-3 w-full text-sm">
                <thead>
                  <tr className="text-xs text-muted uppercase">
                    <th scope="col" className="w-10 py-1 text-left font-semibold">
                      Serie
                    </th>
                    <th scope="col" className="w-20 py-1 font-semibold">
                      Kg
                    </th>
                    <th scope="col" className="w-20 py-1 font-semibold">
                      Reps
                    </th>
                    <th scope="col" className="w-16 py-1 font-semibold">
                      RIR
                    </th>
                    <th scope="col" className="w-12 py-1">
                      <span className="sr-only">Hecha</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => {
                    const sug = suggested(it)
                    return (
                      <tr key={i} className={clsx(row.done && 'bg-brand-50')}>
                        <td className="rounded-l-lg py-1.5 pl-2 font-bold">{i + 1}</td>
                        <td className="px-1 py-1.5">
                          <input
                            aria-label={`Kilos serie ${i + 1} de ${it.exercise.name}`}
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step={0.5}
                            placeholder={sug.weight != null ? String(sug.weight) : '0'}
                            value={row.weight}
                            onChange={(e) => updateSet(it.id, i, { weight: e.target.value })}
                            className="h-10 w-full rounded-lg border border-line bg-surface text-center placeholder:text-muted/60 focus:border-brand-600 focus:outline-none"
                          />
                        </td>
                        <td className="px-1 py-1.5">
                          <input
                            aria-label={`Repeticiones serie ${i + 1} de ${it.exercise.name}`}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            placeholder={sug.reps != null ? String(sug.reps) : '0'}
                            value={row.reps}
                            onChange={(e) => updateSet(it.id, i, { reps: e.target.value })}
                            className="h-10 w-full rounded-lg border border-line bg-surface text-center placeholder:text-muted/60 focus:border-brand-600 focus:outline-none"
                          />
                        </td>
                        <td className="px-1 py-1.5">
                          <input
                            id={`rir-${it.id}-${i}`}
                            aria-label={`RIR serie ${i + 1} de ${it.exercise.name}`}
                            aria-invalid={missingRir === `${it.id}:${i}`}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={10}
                            placeholder={target.rir != null ? String(target.rir) : '—'}
                            value={row.rir}
                            onChange={(e) => {
                              if (missingRir === `${it.id}:${i}`) setMissingRir(null)
                              updateSet(it.id, i, { rir: e.target.value })
                            }}
                            className={clsx(
                              'h-10 w-full rounded-lg border bg-surface text-center placeholder:text-muted/60 focus:border-brand-600 focus:outline-none',
                              missingRir === `${it.id}:${i}` ? 'border-danger-600' : 'border-line',
                            )}
                          />
                        </td>
                        <td className="rounded-r-lg py-1.5 pr-1 text-center">
                          <button
                            type="button"
                            aria-pressed={row.done}
                            aria-label={`Marcar serie ${i + 1} como ${row.done ? 'pendiente' : 'hecha'}`}
                            onClick={() => toggleDone(it, i)}
                            className={clsx(
                              'inline-flex size-10 items-center justify-center rounded-lg border-2 transition-colors',
                              row.done ? 'border-brand-700 bg-brand-700 text-white' : 'border-line hover:border-brand-600',
                            )}
                          >
                            <Check className="size-5" aria-hidden />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <div className="mt-2 flex gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDraft((d) => d && { ...d, sets: { ...d.sets, [it.id]: [...rows, { weight: '', reps: '', rir: '', done: false }] } })}
                >
                  <Plus className="size-4" /> Serie
                </Button>
                {rows.length > 1 && (
                  <IconButton
                    label="Quitar última serie"
                    onClick={() => setDraft((d) => d && { ...d, sets: { ...d.sets, [it.id]: rows.slice(0, -1) } })}
                  >
                    <X className="size-4" />
                  </IconButton>
                )}
              </div>
            </Card>
          )
        })}
      </ol>

      <div className="mt-6">
        <Button size="lg" block onClick={() => setFinishOpen(true)} disabled={!doneCount}>
          {existing ? 'Guardar cambios' : 'Terminar sesión'}
        </Button>
      </div>

      {rest !== null && <RestTimer key={restKey.current} seconds={rest} onClose={() => setRest(null)} />}

      <Modal
        open={finishOpen}
        onClose={() => setFinishOpen(false)}
        title={existing ? 'Guardar cambios' : 'Terminar sesión'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFinishOpen(false)}>
              {existing ? 'Seguir editando' : 'Seguir entrenando'}
            </Button>
            <Button onClick={onFinish} loading={logSession.isPending || updateSession.isPending}>
              {existing ? 'Guardar cambios' : 'Guardar sesión'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {error && <Alert tone="error">{error}</Alert>}
          <p className="text-sm text-muted">
            {existing ? `${doneCount} de ${totalCount} series marcadas.` : `Has completado ${doneCount} de ${totalCount} series en ${elapsed} minutos.`} Solo se guardan las series marcadas.
          </p>
          {existing && (
            <Field label="Fecha de la sesión">
              {(p) => <Input {...p} type="date" max={toISODate()} value={date} onChange={(e) => setDate(e.target.value)} />}
            </Field>
          )}
          <Field label="¿Cómo de exigente ha sido?" optional>
            {(p) => (
              <Select {...p} value={effort} onChange={(e) => setEffort(e.target.value)}>
                <option value="">Sin indicar</option>
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n} {n <= 3 ? '· suave' : n <= 6 ? '· moderado' : n <= 8 ? '· duro' : '· máximo'}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Notas para tu entrenador/a" optional>
            {(p) => <Textarea {...p} maxLength={2000} placeholder="Sensaciones, molestias, cambios…" value={notes} onChange={(e) => setNotes(e.target.value)} />}
          </Field>
        </div>
      </Modal>
    </>
  )
}
