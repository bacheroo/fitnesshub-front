import { Check, Dumbbell, FileStack, Lock, MessageSquare, Pencil, Plus, Scale, SkipForward, Trash2, Undo2, Unlink } from 'lucide-react'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMealLogs, usePlans } from '@/api/nutrition'
import { useAddTrainerNote, useClientProfile, useDeleteTrainerNote, useEndLink, useIntake, useMyClients, useTrainerNotes } from '@/api/people'
import { useDeleteHabit, useHabitLogs, useHabits, useMeasurements, useSaveHabit, weeklyMeasures } from '@/api/tracking'
import { useRoutineAssignments, useRoutines, useSessions, useSkipDay, useUndoSkip, type TrainerRoutine } from '@/api/training'
import { useMe } from '@/auth/AuthProvider'
import { ActivityChart, AdherenceTile, MealLogList, MeasurementChart, MeasurementList, SessionList, VolumeChart } from '@/components/evolution'
import { HabitWeekGrid } from '@/components/habits'
import { MacroProgress } from '@/components/nutrition'
import { FromTemplateModal, ScheduleBadge, scheduleState } from '@/components/ownership'
import { Avatar, Badge, Button, ButtonLink, Card, CardHeader, EmptyState, ErrorState, Field, IconButton, Input, PageHeader, Select, Spinner, StatTile, Tabs, Textarea } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { isActiveOn } from '@/lib/analytics'
import { EXPERIENCE, GOALS, SEX_LABELS } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'
import { addDays, formatDate, formatNumber, formatShort, startOfWeek, toISODate } from '@/lib/format'
import { daysLabel, mesoProgress, mesoSize } from '@/lib/mesocycle'

type Tab = 'summary' | 'training' | 'nutrition' | 'body' | 'habits' | 'intake' | 'notes'
const TABS: { id: Tab; label: string }[] = [
  { id: 'summary', label: 'Resumen' },
  { id: 'training', label: 'Entrenamiento' },
  { id: 'nutrition', label: 'Nutrición' },
  { id: 'body', label: 'Medidas' },
  { id: 'habits', label: 'Hábitos' },
  { id: 'intake', label: 'Valoración' },
  { id: 'notes', label: 'Notas privadas' },
]

function Summary({ clientId }: { clientId: string }) {
  const { data: sessions = [] } = useSessions(clientId)
  const { data: assignments = [] } = useRoutineAssignments({ clientId })
  const { data: measurements = [] } = useMeasurements(clientId)
  const last28 = sessions.filter((s) => s.performed_on >= toISODate(addDays(new Date(), -28))).length
  const lastWeight = measurements.find((m) => m.weight_kg != null)
  const today = toISODate()

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <AdherenceTile assignments={assignments} />
        <StatTile label="Sesiones (28 días)" value={last28} icon={<Dumbbell className="size-5" />} />
        <StatTile label="Último peso" value={lastWeight ? formatNumber(lastWeight.weight_kg) : '—'} unit={lastWeight ? 'kg' : undefined} hint={lastWeight && formatDate(lastWeight.measured_on)} icon={<Scale className="size-5" />} />
        <StatTile label="Rutinas vigentes" value={assignments.filter((a) => isActiveOn(a, today)).length} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Evolución corporal" />
          <div className="p-5">
            <MeasurementChart measurements={measurements} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Actividad semanal" />
          <div className="p-5">
            <ActivityChart sessions={sessions} />
          </div>
        </Card>
      </div>
      <Card>
        <CardHeader title="Últimas sesiones" />
        <div className="px-5">
          <SessionList sessions={sessions.slice(0, 3)} />
        </div>
      </Card>
    </div>
  )
}

function OwnedItemsCard({
  title,
  empty,
  createLabel,
  createTo,
  onFromTemplate,
  children,
}: {
  title: string
  empty: boolean
  createLabel: string
  createTo: string
  onFromTemplate: () => void
  children: ReactNode
}) {
  return (
    <Card>
      <CardHeader
        title={title}
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={onFromTemplate}>
              <FileStack className="size-4" /> Desde plantilla
            </Button>
            <ButtonLink to={createTo} size="sm">
              <Plus className="size-4" /> {createLabel}
            </ButtonLink>
          </div>
        }
      />
      <div className="p-5">{empty ? <p className="text-sm text-muted">Todavía no hay ninguno.</p> : <ul className="flex flex-col gap-2">{children}</ul>}</div>
    </Card>
  )
}

/** Progreso del cliente en un mesociclo: permite saltar un día que no pueda hacer para que no se quede parado. */
function MesoTracker({ r, clientName }: { r: TrainerRoutine; clientName: string }) {
  const toast = useToast()
  const skip = useSkipDay()
  const undo = useUndoSkip()
  const progress = mesoProgress(r)
  const week = progress.currentWeek
  const dayName = (id: string) => r.days.find((d) => d.id === id)?.name ?? 'Día'
  const skipped = r.skips.filter((k) => progress.isSkipped(k.week, k.day_id)).sort((a, b) => a.week - b.week)

  const onSkip = (dayId: string) => {
    if (!confirm(`¿Saltar «${dayName(dayId)}» de la semana ${week}? ${clientName} ya no tendrá que hacerlo. Podrás deshacerlo.`)) return
    skip.mutate({ routine_id: r.id, day_id: dayId, week }, { onSuccess: () => toast.success('Día saltado'), onError: (e) => toast.error(e) })
  }

  return (
    <Card>
      <CardHeader
        title={`Progreso en ${r.name}`}
        subtitle={progress.finished ? `Completado · ${progress.total} sesiones` : `Semana ${week} de ${r.weeks} · ${progress.completed} de ${progress.total} sesiones`}
      />
      <div className="flex flex-col gap-3 p-5">
        {!progress.finished && (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {r.days.map((d) => {
              const session = progress.sessionFor(week, d.id)
              const isSkipped = progress.isSkipped(week, d.id)
              return (
                <li key={d.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 font-medium">{d.name}</span>
                  {session ? (
                    <Badge tone="brand">
                      <Check className="size-3" /> {formatShort(session.performed_on)}
                    </Badge>
                  ) : isSkipped ? (
                    <Badge>Saltado</Badge>
                  ) : (
                    <Button variant="ghost" size="sm" onClick={() => onSkip(d.id)} disabled={skip.isPending}>
                      <SkipForward className="size-4" /> Saltar
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {skipped.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-semibold text-muted uppercase">Días saltados</p>
            <ul className="flex flex-col gap-1">
              {skipped.map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-3 text-sm">
                  <span>
                    {dayName(k.day_id)} · semana {k.week}
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => undo.mutate(k.id, { onError: (e) => toast.error(e) })} disabled={undo.isPending}>
                    <Undo2 className="size-4" /> Deshacer
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  )
}

function Training({ clientId, clientName }: { clientId: string; clientName: string }) {
  const { data: routines = [], isLoading } = useRoutines()
  const { data: sessions = [] } = useSessions(clientId)
  const [fromTemplate, setFromTemplate] = useState(false)
  const mine = routines.filter((r) => r.client_id === clientId)

  return (
    <div className="flex flex-col gap-6">
      {isLoading ? (
        <Spinner />
      ) : (
        <OwnedItemsCard
          title={`Mesociclos de ${clientName}`}
          empty={!mine.length}
          createLabel="Crear mesociclo"
          createTo={`/rutinas/nueva?cliente=${clientId}`}
          onFromTemplate={() => setFromTemplate(true)}
        >
          {mine.map((r) => (
            <li key={r.id}>
              <Link to={`/rutinas/${r.id}`} className="flex flex-wrap items-center gap-3 rounded-xl bg-canvas p-3 hover:bg-brand-50">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{r.name}</p>
                  <p className="text-xs text-muted">
                    {mesoSize(r.days.length, r.weeks)}
                    {r.weeks > 1 && r.schedule && scheduleState(r.schedule) === 'active' && ` · semana ${mesoProgress(r).currentWeek} de ${r.weeks}`}
                    {r.schedule && ` · ${formatDate(r.schedule.start_date)}${r.schedule.end_date ? ` – ${formatDate(r.schedule.end_date)}` : ' en adelante'}`}
                  </p>
                  <p className="text-xs text-muted">{daysLabel(r.days)}</p>
                </div>
                <ScheduleBadge schedule={r.schedule} />
                <Pencil className="size-4 text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </OwnedItemsCard>
      )}
      {mine
        .filter((r) => r.schedule && r.days.length && scheduleState(r.schedule) !== 'upcoming' && (!mesoProgress(r).finished || r.skips.length > 0))
        .map((r) => (
          <MesoTracker key={r.id} r={r} clientName={clientName} />
        ))}
      <Card>
        <CardHeader title="Volumen de carga por sesión" />
        <div className="p-5">
          <VolumeChart sessions={sessions} />
        </div>
      </Card>
      <Card>
        <CardHeader
          title="Sesiones registradas"
          action={
            <ButtonLink to={`/feedback?cliente=${clientId}`} variant="ghost" size="sm">
              <MessageSquare className="size-4" /> Comentar en Feedback
            </ButtonLink>
          }
        />
        <div className="px-5">
          <SessionList sessions={sessions} />
        </div>
      </Card>
      {fromTemplate && <FromTemplateModal kind="routine" clientId={clientId} clientName={clientName} onClose={() => setFromTemplate(false)} />}
    </div>
  )
}

function Nutrition({ clientId, clientName }: { clientId: string; clientName: string }) {
  const { data: plans = [], isLoading } = usePlans()
  const from = toISODate(addDays(new Date(), -13))
  const { data: logs = [] } = useMealLogs(clientId, { from })
  const [fromTemplate, setFromTemplate] = useState(false)
  const mine = plans.filter((p) => p.client_id === clientId)
  const current = mine
    .filter((p) => scheduleState(p.schedule) === 'active')
    .sort((a, b) => (b.schedule?.start_date ?? '').localeCompare(a.schedule?.start_date ?? ''))[0]

  const days = new Set(logs.map((l) => l.logged_on)).size
  const sum = logs.reduce(
    (a, l) => ({ kcal: a.kcal + (l.kcal ?? 0), protein: a.protein + (l.protein_g ?? 0), carbs: a.carbs + (l.carbs_g ?? 0), fat: a.fat + (l.fat_g ?? 0) }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  )
  const perDay = days ? { kcal: sum.kcal / days, protein: sum.protein / days, carbs: sum.carbs / days, fat: sum.fat / days } : sum

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {isLoading ? (
          <Spinner />
        ) : (
          <OwnedItemsCard
            title={`Planes de ${clientName}`}
            empty={!mine.length}
            createLabel="Crear plan"
            createTo={`/nutricion/nuevo?cliente=${clientId}`}
            onFromTemplate={() => setFromTemplate(true)}
          >
            {mine.map((p) => (
              <li key={p.id}>
                <Link to={`/nutricion/${p.id}`} className="flex items-center gap-3 rounded-xl bg-canvas p-3 hover:bg-brand-50">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-xs text-muted">
                      {p.meals.length} opciones
                      {p.schedule && ` · ${formatDate(p.schedule.start_date)}${p.schedule.end_date ? ` – ${formatDate(p.schedule.end_date)}` : ' en adelante'}`}
                    </p>
                  </div>
                  <ScheduleBadge schedule={p.schedule} />
                  <Pencil className="size-4 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </OwnedItemsCard>
        )}
        <Card>
          <CardHeader title="Media diaria (14 días)" subtitle={days ? `${days} ${days === 1 ? 'día' : 'días'} con registros · frente a ${current?.name ?? 'sin plan vigente'}` : 'Sin registros'} />
          <div className="p-5">
            <MacroProgress
              consumed={perDay}
              target={{
                kcal: current?.kcal_target ?? null,
                protein: current?.protein_target_g ?? null,
                carbs: current?.carbs_target_g ?? null,
                fat: current?.fat_target_g ?? null,
              }}
            />
          </div>
        </Card>
      </div>
      <Card>
        <CardHeader title="Comidas registradas (14 días)" />
        <div className="px-5">
          <MealLogList logs={logs} />
        </div>
      </Card>
      {fromTemplate && <FromTemplateModal kind="plan" clientId={clientId} clientName={clientName} onClose={() => setFromTemplate(false)} />}
    </div>
  )
}

function Body({ clientId }: { clientId: string }) {
  const { data: measurements = [], isLoading } = useMeasurements(clientId)
  if (isLoading) return <Spinner />
  const today = toISODate()
  const weightToday = measurements.some((m) => m.measured_on === today && m.weight_kg != null)
  const week = weeklyMeasures(measurements)
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2">
        <Badge tone={weightToday ? 'brand' : 'warn'}>{weightToday ? 'Peso de hoy anotado' : 'Peso de hoy pendiente'}</Badge>
        <Badge tone={week.entry ? 'brand' : 'warn'}>
          {week.entry ? `Medidas de la semana: ${formatShort(week.entry.measured_on)}` : 'Medidas de la semana pendientes'}
        </Badge>
      </div>
      <Card>
        <CardHeader title="Evolución" />
        <div className="p-5">
          <MeasurementChart measurements={measurements} />
        </div>
      </Card>
      <Card>
        <CardHeader title="Registros" />
        <div className="px-5">
          <MeasurementList measurements={measurements} />
        </div>
      </Card>
    </div>
  )
}

function Habits({ clientId }: { clientId: string }) {
  const me = useMe()
  const toast = useToast()
  const { data: habits = [] } = useHabits(clientId)
  const [weekOffset, setWeekOffset] = useState(0)
  const weekStart = startOfWeek(addDays(new Date(), weekOffset * 7))
  const { data: logs = [] } = useHabitLogs(clientId, toISODate(weekStart))
  const save = useSaveHabit()
  const del = useDeleteHabit()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [target, setTarget] = useState('7')

  const onCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    try {
      await save.mutateAsync({ trainer_id: me.id, client_id: clientId, title: title.trim(), description: description.trim() || null, target_per_week: Number(target), active: true })
      setTitle('')
      setDescription('')
      toast.success('Hábito creado')
    } catch (err) {
      toast.error(err)
    }
  }

  const active = habits.filter((h) => h.active)
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader
          title="Cumplimiento semanal"
          action={
            <div className="flex gap-1">
              <Button variant="secondary" size="sm" onClick={() => setWeekOffset(weekOffset - 1)}>
                Anterior
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setWeekOffset(weekOffset + 1)} disabled={weekOffset >= 0}>
                Siguiente
              </Button>
            </div>
          }
        />
        <div className="p-5">
          {active.length ? <HabitWeekGrid clientId={clientId} habits={active} logs={logs} weekStart={weekStart} /> : <p className="text-sm text-muted">Sin hábitos activos.</p>}
        </div>
      </Card>
      <Card>
        <CardHeader title="Gestionar hábitos" />
        <form onSubmit={onCreate} className="grid gap-3 border-b border-line p-5 sm:grid-cols-[1fr_1fr_10rem_auto] sm:items-end">
          <Field label="Hábito">{(p) => <Input {...p} placeholder="Ej.: Beber 2 L de agua" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
          <Field label="Detalle" optional>
            {(p) => <Input {...p} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />}
          </Field>
          <Field label="Objetivo semanal">
            {(p) => (
              <Select {...p} value={target} onChange={(e) => setTarget(e.target.value)}>
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'día' : 'días'}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Button type="submit" loading={save.isPending} disabled={!title.trim()}>
            Añadir
          </Button>
        </form>
        <ul className="divide-y divide-line px-5">
          {habits.map((h) => (
            <li key={h.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className={h.active ? 'font-semibold' : 'font-semibold text-muted line-through'}>{h.title}</p>
                <p className="text-xs text-muted">Objetivo: {h.target_per_week} {h.target_per_week === 1 ? 'día' : 'días'}/semana</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => save.mutate({ ...h, active: !h.active }, { onError: (e) => toast.error(e) })}>
                {h.active ? 'Pausar' : 'Reactivar'}
              </Button>
              <IconButton
                label={`Eliminar ${h.title}`}
                onClick={() => confirm('Se eliminará el hábito y su historial. ¿Continuar?') && del.mutate(h.id, { onError: (e) => toast.error(e) })}
              >
                <Trash2 className="size-4" />
              </IconButton>
            </li>
          ))}
          {!habits.length && <li className="py-4 text-sm text-muted">Todavía no hay hábitos.</li>}
        </ul>
      </Card>
    </div>
  )
}

function Intake({ clientId }: { clientId: string }) {
  const { data: intake, isLoading } = useIntake(clientId)
  const { data: profile } = useClientProfile(clientId)
  if (isLoading) return <Spinner />
  if (!intake)
    return (
      <Card>
        <EmptyState title="El cliente aún no ha completado la valoración inicial" />
      </Card>
    )
  const rows: [string, string | null | undefined][] = [
    ['Sexo (cálculo nutricional)', intake.sex ? SEX_LABELS[intake.sex] : 'Prefiere no indicarlo'],
    ['Objetivo', GOALS[intake.goal]],
    ['Detalle del objetivo', intake.goal_details],
    ['Experiencia', EXPERIENCE[intake.experience]],
    ['Disponibilidad', intake.days_per_week ? `${intake.days_per_week} días/semana` : null],
    ['Duración por sesión', intake.minutes_per_session ? `${intake.minutes_per_session} min` : null],
    ['Material disponible', intake.equipment_access],
    ['Lesiones o limitaciones', intake.injuries],
    ['Preferencias alimentarias', intake.food_preferences],
    ['Alergias o intolerancias', intake.allergies],
    ['Año de nacimiento', profile?.birth_year?.toString()],
    ['Altura', profile?.height_cm ? `${profile.height_cm} cm` : null],
  ]
  return (
    <Card>
      <CardHeader title="Valoración inicial" subtitle={`Actualizada el ${formatDate(intake.updated_at)}`} />
      <dl className="grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm text-muted">{k}</dt>
            <dd className="mt-0.5 font-medium whitespace-pre-wrap">{v || '—'}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function Notes({ clientId }: { clientId: string }) {
  const me = useMe()
  const toast = useToast()
  const { data: notes = [], isLoading } = useTrainerNotes(clientId)
  const add = useAddTrainerNote(me.id, clientId)
  const del = useDeleteTrainerNote(clientId)
  const [text, setText] = useState('')

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    try {
      await add.mutateAsync(text.trim())
      setText('')
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Card>
      <CardHeader title="Notas privadas" subtitle="Solo las ves tú. El cliente no tiene acceso a ellas." action={<Lock className="size-5 text-muted" aria-hidden />} />
      <form onSubmit={onSubmit} className="flex flex-col gap-2 border-b border-line p-5">
        <Textarea aria-label="Nueva nota" rows={3} maxLength={4000} placeholder="Observaciones, próximos pasos, cómo se siente…" value={text} onChange={(e) => setText(e.target.value)} />
        <div>
          <Button type="submit" loading={add.isPending} disabled={!text.trim()}>
            Guardar nota
          </Button>
        </div>
      </form>
      {isLoading ? (
        <Spinner />
      ) : (
        <ul className="divide-y divide-line px-5">
          {notes.map((n) => (
            <li key={n.id} className="flex gap-3 py-3">
              <div className="flex-1">
                <p className="text-xs text-muted">{formatDate(n.created_at)}</p>
                <p className="mt-1 whitespace-pre-wrap">{n.content}</p>
              </div>
              <IconButton label="Eliminar nota" onClick={() => confirm('¿Eliminar la nota?') && del.mutate(n.id)}>
                <Trash2 className="size-4" />
              </IconButton>
            </li>
          ))}
          {!notes.length && <li className="py-4 text-sm text-muted">Sin notas.</li>}
        </ul>
      )}
    </Card>
  )
}

export default function ClientDetail() {
  const { clientId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { data: clients, isLoading } = useMyClients()
  const end = useEndLink()
  const [tab, setTab] = useState<Tab>('summary')
  const link = useMemo(() => clients?.find((c) => c.client_id === clientId), [clients, clientId])

  if (isLoading) return <Spinner />
  if (!link || !clientId) return <ErrorState error="Este cliente no existe o ya no está vinculado contigo." />

  const onUnlink = async () => {
    if (!confirm(`Dejarás de tener acceso a los datos de ${link.client.full_name}. ¿Continuar?`)) return
    try {
      await end.mutateAsync(link.id)
      toast.success('Cliente desvinculado')
      navigate('/clientes')
    } catch (err) {
      toast.error(friendlyError(err))
    }
  }

  return (
    <>
      <PageHeader
        back="/clientes"
        title={
          <span className="flex items-center gap-3">
            <Avatar name={link.client.full_name} />
            {link.client.full_name || 'Sin nombre'}
          </span>
        }
        subtitle={`Cliente desde ${formatDate(link.started_at)}`}
        actions={
          <Button variant="ghost" size="sm" onClick={onUnlink} loading={end.isPending}>
            <Unlink className="size-4" /> Desvincular
          </Button>
        }
      />
      <div className="mb-6">
        <Tabs tabs={TABS} value={tab} onChange={setTab} label="Secciones de la ficha" />
      </div>
      {tab === 'summary' && <Summary clientId={clientId} />}
      {tab === 'training' && <Training clientId={clientId} clientName={link.client.full_name || 'este cliente'} />}
      {tab === 'nutrition' && <Nutrition clientId={clientId} clientName={link.client.full_name || 'este cliente'} />}
      {tab === 'body' && <Body clientId={clientId} />}
      {tab === 'habits' && <Habits clientId={clientId} />}
      {tab === 'intake' && <Intake clientId={clientId} />}
      {tab === 'notes' && <Notes clientId={clientId} />}
    </>
  )
}
