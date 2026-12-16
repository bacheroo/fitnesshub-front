import { clsx } from 'clsx'
import { Check, ChevronRight, Circle, Dumbbell, Link2, ListChecks, MessageSquare, Play, Ruler, Salad, Scale, Trophy } from 'lucide-react'
import { lazy, Suspense, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { nextTrainings, useActiveRoutines, useCurrentPlan } from '@/api/client'
import { useMealLogs } from '@/api/nutrition'
import { useComments, useMyTrainer } from '@/api/people'
import { useHabitLogs, useHabits, useMeasurements, weeklyMeasures } from '@/api/tracking'
import { useSessions } from '@/api/training'
import { useMe } from '@/auth/AuthProvider'
import { Alert, ButtonLink, Card, Spinner } from '@/components/ui'
import { WEEKDAYS_LONG } from '@/lib/constants'
import { formatDate, formatLong, formatNumber, formatShort, isoWeekday, toISODate } from '@/lib/format'
import { daySets } from '@/lib/mesocycle'

// Las gráficas se cargan aparte para que lo de hoy aparezca enseguida.
const ClientEvolution = lazy(() => import('@/components/ClientEvolution'))

/** Fila de «Para hoy»: qué falta y un enlace directo para hacerlo. done = null si no es una tarea que marcar. */
function TodayRow({ to, icon, label, value, done = null }: { to: string; icon: ReactNode; label: string; value: ReactNode; done?: boolean | null }) {
  return (
    <li>
      <Link to={to} className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-canvas">
        <span className="text-brand-700">{icon}</span>
        <span className="min-w-0 flex-1 font-medium">{label}</span>
        <span className={clsx('text-sm tabular-nums', done === false ? 'font-semibold text-warn-700' : 'text-muted')}>{value}</span>
        {done === null ? (
          <ChevronRight className="size-5 text-muted" aria-hidden />
        ) : done ? (
          <Check className="size-5 text-brand-700" aria-label="Hecho" />
        ) : (
          <Circle className="size-5 text-warn-700" aria-label="Pendiente" />
        )}
      </Link>
    </li>
  )
}

export default function ClientDashboard() {
  const me = useMe()
  const today = new Date()
  const todayIso = toISODate(today)
  const { data: trainer, isLoading: loadingTrainer } = useMyTrainer(me.id)
  const { active, data: assignments = [], isLoading } = useActiveRoutines(me.id)
  const { current, isLoading: loadingPlan } = useCurrentPlan(me.id)
  const { data: sessions = [], isLoading: loadingSessions } = useSessions(me.id)
  const { data: meals = [] } = useMealLogs(me.id, { from: todayIso })
  const { data: measurements = [], isLoading: loadingMeasurements } = useMeasurements(me.id)
  const { data: comments = [], isLoading: loadingComments } = useComments(me.id)
  const { data: habits = [], isLoading: loadingHabits } = useHabits(me.id)
  const { data: habitLogs = [] } = useHabitLogs(me.id, todayIso)

  // La evolución espera a lo de arriba para que no se desplace al cargar.
  const loadingTop = loadingTrainer || isLoading || loadingPlan || loadingComments || loadingHabits

  const trainings = nextTrainings(active)
  const plannedPerWeek = active.reduce((a, r) => a + r.routine.days.length, 0)
  const lastWeight = measurements.find((m) => m.weight_kg != null)
  const weightToday = lastWeight?.measured_on === todayIso
  const week = weeklyMeasures(measurements, today)
  const consumed = meals.reduce((a, l) => ({ kcal: a.kcal + (l.kcal ?? 0), protein: a.protein + (l.protein_g ?? 0) }), { kcal: 0, protein: 0 })
  const plan = current?.plan
  const activeHabits = habits.filter((h) => h.active)
  const habitsDone = activeHabits.filter((h) => habitLogs.some((l) => l.habit_id === h.id && l.logged_on === todayIso)).length
  const lastComment = comments.filter((c) => c.author_id !== me.id).at(-1)
  const firstName = me.full_name.split(' ')[0]

  return (
    <>
      <header className="mb-6">
        <p className="text-sm text-muted first-letter:uppercase">{formatLong(today)}</p>
        <h1 className="text-2xl font-extrabold tracking-tight">Hola{firstName ? `, ${firstName}` : ''} 👋</h1>
      </header>

      {!loadingTrainer && !trainer && (
        <div className="mb-6">
          <Alert tone="info">
            <span className="flex flex-wrap items-center justify-between gap-3">
              <span>Aún no estás vinculado con un entrenador/a. Introduce su código de invitación para recibir tu plan.</span>
              <ButtonLink to="/perfil" size="sm">
                <Link2 className="size-4" /> Vincular
              </ButtonLink>
            </span>
          </Alert>
        </div>
      )}

      <div className="mb-10 grid gap-4 xl:grid-cols-2">
        {/* Lo principal: el entrenamiento del día */}
        {isLoading ? (
          <Card className="p-5">
            <Spinner />
          </Card>
        ) : trainings.length ? (
          <ul className="flex flex-col gap-4">
            {trainings.map(({ assignment: a, progress, day, week }) => {
              const doneToday = a.routine.sessions.some((x) => x.performed_on === todayIso && x.day_id)
              const expected = day?.weekday && day.weekday !== isoWeekday(today) ? day.weekday : null
              return (
                <li key={a.id} className="flex h-full flex-wrap items-center gap-4 rounded-[var(--radius-card)] bg-brand-50 p-5">
                  <span className="inline-flex size-12 items-center justify-center rounded-xl bg-brand-700 text-white">
                    {progress.finished ? <Trophy className="size-6" aria-hidden /> : <Dumbbell className="size-6" aria-hidden />}
                  </span>
                  {day ? (
                    <>
                      <div className="min-w-48 flex-1">
                        {doneToday && (
                          <p className="flex items-center gap-1 text-sm font-semibold text-brand-700">
                            <Check className="size-4" aria-hidden /> Sesión de hoy completada
                          </p>
                        )}
                        <p className="text-sm text-muted">{doneToday ? 'Siguiente' : expected ? 'Tu siguiente entrenamiento' : 'Hoy entrenas'}</p>
                        <p className="text-xl font-extrabold tracking-tight">{day.name}</p>
                        <p className="text-sm text-muted">
                          {a.routine.weeks > 1 && `Semana ${week} de ${a.routine.weeks} · `}
                          {day.items.length} ejercicios · {daySets(day.items, week)} series
                          {expected && ` · previsto el ${WEEKDAYS_LONG[expected - 1].toLowerCase()}`}
                        </p>
                      </div>
                      <ButtonLink to={`/entrenar/${a.id}/sesion/${day.id}`} size="lg" variant={doneToday ? 'secondary' : 'primary'}>
                        <Play className="size-4" /> Empezar <span className="sr-only">entrenamiento</span>
                      </ButtonLink>
                    </>
                  ) : (
                    <>
                      <div className="min-w-48 flex-1">
                        <p className="text-xl font-extrabold tracking-tight">¡Mesociclo completado!</p>
                        <p className="text-sm text-muted">{a.routine.name} · {progress.total} sesiones</p>
                      </div>
                      <ButtonLink to={`/entrenar/${a.id}`} variant="secondary">
                        Ver resumen
                      </ButtonLink>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        ) : (
          <Card className="p-5">
            <p className="text-lg font-bold">Sin entrenamiento vigente</p>
            <p className="text-sm text-muted">Tu entrenador/a te preparará un mesociclo.</p>
          </Card>
        )}

        {/* Lo que falta por hacer hoy */}
        <Card as="section" className="py-1.5">
          <h2 className="sr-only">Para hoy</h2>
          <ul className="divide-y divide-line">
            <TodayRow
              to="/medidas"
              icon={<Scale className="size-5" aria-hidden />}
              label="Peso en ayunas"
              value={weightToday ? `${formatNumber(lastWeight?.weight_kg)} kg` : 'Anotar'}
              done={weightToday}
            />
            {!week.entry && (
              <TodayRow to="/medidas" icon={<Ruler className="size-5" aria-hidden />} label="Medidas de la semana" value={`Hasta el ${formatShort(week.to)}`} done={false} />
            )}
            {plan && (
              <TodayRow
                to="/nutricion"
                icon={<Salad className="size-5" aria-hidden />}
                label="Nutrición"
                value={
                  me.hide_calories
                    ? `${formatNumber(consumed.protein, 0)}${plan.protein_target_g ? ` / ${plan.protein_target_g}` : ''} g proteína`
                    : `${formatNumber(consumed.kcal, 0)}${plan.kcal_target ? ` / ${formatNumber(plan.kcal_target, 0)}` : ''} kcal`
                }
              />
            )}
            {activeHabits.length > 0 && (
              <TodayRow
                to="/habitos"
                icon={<ListChecks className="size-5" aria-hidden />}
                label="Hábitos"
                value={`${habitsDone} de ${activeHabits.length}`}
                done={habitsDone === activeHabits.length}
              />
            )}
          </ul>
        </Card>
      </div>

      {lastComment && (
        <Link to="/feedback" className="mb-10 flex items-start gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 transition-colors hover:border-brand-200">
          <MessageSquare className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
          <span className="min-w-0 flex-1 text-sm">
            <span className="block text-xs text-muted">Último comentario de tu entrenador/a · {formatDate(lastComment.created_at)}</span>
            {lastComment.content}
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
        </Link>
      )}

      {!loadingTop && (
        <section aria-labelledby="evolucion-title">
          <h2 id="evolucion-title" className="mb-3 text-lg font-bold">
            Tu evolución
          </h2>
          {loadingSessions || loadingMeasurements ? (
            <Spinner />
          ) : (
            <Suspense fallback={<Spinner />}>
              <ClientEvolution clientId={me.id} sessions={sessions} measurements={measurements} assignments={assignments} plannedPerWeek={plannedPerWeek} />
            </Suspense>
          )}
        </section>
      )}
    </>
  )
}
