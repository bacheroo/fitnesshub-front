import { clsx } from 'clsx'
import { Check, Lock, Pencil, Play, SkipForward, Timer } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMyTrainer } from '@/api/people'
import { useRoutineAssignments, useSessions } from '@/api/training'
import { useMe } from '@/auth/AuthProvider'
import { ExerciseThumb, MuscleSummary } from '@/components/exercises'
import { Avatar, Badge, ButtonLink, Card, ErrorState, PageHeader, Spinner, Tabs } from '@/components/ui'
import { WEEKDAYS_LONG } from '@/lib/constants'
import { formatDate, formatNumber, restLabel, setLabel, toISODate } from '@/lib/format'
import { daySets, mesoProgress, targetFor, targetLabel } from '@/lib/mesocycle'

const ALL = 'all'

export default function RoutineView() {
  const { assignmentId } = useParams()
  const [params, setParams] = useSearchParams()
  const me = useMe()
  const { data, isLoading } = useRoutineAssignments({ clientId: me.id })
  const { data: sessions = [] } = useSessions(me.id)
  const { data: trainer } = useMyTrainer(me.id)
  const a = data?.find((x) => x.id === assignmentId)

  if (isLoading) return <Spinner />
  if (!a) return <ErrorState error="No encontramos este entrenamiento." />

  const r = a.routine
  const progress = mesoProgress(r)
  const started = a.start_date <= toISODate()
  const weekParam = params.get('semana')
  const showAll = weekParam === ALL && r.weeks > 1
  const parsedWeek = Number(weekParam)
  const week = parsedWeek >= 1 && parsedWeek <= r.weeks ? parsedWeek : progress.currentWeek
  // Por defecto, el siguiente día por hacer (o el primero si se mira otra semana).
  const day =
    r.days.find((d) => d.id === params.get('dia')) ??
    (week === progress.currentWeek ? r.days.find((d) => d.id === progress.nextDay) : undefined) ??
    r.days[0]
  if (!day) return <ErrorState error="Este mesociclo todavía no tiene días de entrenamiento." />

  const select = (next: { dia?: string; semana?: string | number }) =>
    setParams({ dia: next.dia ?? day.id, semana: String(next.semana ?? (showAll ? ALL : week)) }, { replace: true })

  const session = progress.sessionFor(week, day.id)
  const skipped = progress.isSkipped(week, day.id)
  const logged = session ? sessions.find((s) => s.id === session.id) : undefined
  const available = started && !progress.finished && week === progress.currentWeek
  const estMinutes = Math.round(day.items.reduce((s, it) => s + targetFor(it, week).sets * (45 + (it.rest_seconds ?? 60)), 0) / 60)
  const weekly = r.days.flatMap((d) => d.items.map((it) => ({ sets: targetFor(it, week).sets, exercise: it.exercise })))
  const weekNumbers = Array.from({ length: r.weeks }, (_, i) => i + 1)
  const sessionHref = `/entrenar/${a.id}/sesion/${day.id}?semana=${week}`

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="min-w-0">
        <PageHeader
          title={r.name}
          back="/entrenar"
          subtitle={progress.finished ? `Mesociclo completado · ${progress.total} sesiones` : `Semana ${progress.currentWeek} de ${r.weeks} · ${progress.completed} de ${progress.total} sesiones`}
        />
        {r.description && <p className="mb-4 whitespace-pre-wrap text-ink/85">{r.description}</p>}

        {r.weeks > 1 && (
          <div className="mb-4">
            <Tabs
              label="Semana"
              value={showAll ? ALL : String(week)}
              onChange={(v) => select({ semana: v, dia: v === ALL ? day.id : undefined })}
              tabs={[
                ...weekNumbers.map((w) => ({ id: String(w), label: `Sem ${w}${progress.weekDone(w) ? ' ✓' : ''}` })),
                { id: ALL, label: 'Todo el mesociclo' },
              ]}
            />
          </div>
        )}

        <div role="tablist" aria-label="Días del mesociclo" className="mb-4 flex flex-wrap gap-2">
          {r.days.map((d) => {
            const on = d.id === day.id
            const done = !showAll && !!progress.sessionFor(week, d.id)
            const dayskipped = !showAll && progress.isSkipped(week, d.id)
            return (
              <button
                key={d.id}
                role="tab"
                type="button"
                aria-selected={on}
                onClick={() => select({ dia: d.id })}
                className={clsx('rounded-xl border px-3 py-2 text-left text-sm', on ? 'border-brand-700 bg-brand-700 text-white' : 'border-line bg-surface hover:border-brand-200')}
              >
                <span className="flex items-center gap-1 font-semibold">
                  {done && <Check className="size-4" aria-label="Completado" />}
                  {dayskipped && <SkipForward className="size-4" aria-label="Saltado" />}
                  {d.name}
                </span>
                <span className={clsx('text-xs', on ? 'text-white/80' : 'text-muted')}>{d.weekday ? WEEKDAYS_LONG[d.weekday - 1] : 'Sin día fijo'}</span>
              </button>
            )
          })}
        </div>

        {showAll ? (
          <Card as="div" className="overflow-x-auto p-4">
            <table className="w-full text-sm">
              <caption className="sr-only">Objetivos de {day.name} semana a semana</caption>
              <thead>
                <tr className="text-xs text-muted uppercase">
                  <th scope="col" className="sticky left-0 bg-surface py-2 pr-3 text-left font-semibold">
                    Ejercicio
                  </th>
                  {weekNumbers.map((w) => (
                    <th key={w} scope="col" className={clsx('min-w-28 px-2 py-2 font-semibold', w === progress.currentWeek && 'rounded-t-lg bg-brand-50 text-brand-700')}>
                      Sem {w}
                      {progress.sessionFor(w, day.id) && ' ✓'}
                      {w === progress.currentWeek && <span className="sr-only"> (actual)</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {day.items.map((it) => (
                  <tr key={it.id} className="border-t border-line">
                    <th scope="row" className="sticky left-0 bg-surface py-2.5 pr-3 text-left font-semibold">
                      {it.exercise?.name ?? 'Ejercicio no disponible'}
                    </th>
                    {weekNumbers.map((w) => {
                      const t = targetFor(it, w)
                      return (
                        <td key={w} className={clsx('px-2 py-2.5 text-center tabular-nums', w === progress.currentWeek && 'bg-brand-50 font-semibold text-brand-700', w < progress.currentWeek && 'text-muted')}>
                          <span className="block">
                            {t.sets} × {t.reps_min != null && t.reps_max != null && t.reps_min !== t.reps_max ? `${t.reps_min}-${t.reps_max}` : (t.reps_min ?? t.reps_max ?? '—')}
                          </span>
                          <span className="block text-xs">
                            {t.weight_kg != null ? `${formatNumber(t.weight_kg)} kg` : ''}
                            {t.rir != null ? `${t.weight_kg != null ? ' · ' : ''}RIR ${t.rir}` : ''}
                          </span>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        ) : (
          <>
            {/* Estado del día en la semana elegida y su acción */}
            <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
              {session ? (
                <>
                  <p className="flex items-center gap-2 font-semibold">
                    <span className="inline-flex size-6 items-center justify-center rounded-full bg-brand-700 text-white">
                      <Check className="size-4" aria-hidden />
                    </span>
                    Completado el {formatDate(session.performed_on)}
                  </p>
                  <ButtonLink to={sessionHref} variant="secondary">
                    <Pencil className="size-4" /> Editar sesión
                  </ButtonLink>
                </>
              ) : skipped ? (
                <p className="flex items-center gap-2 text-sm text-muted">
                  <SkipForward className="size-4" aria-hidden />
                  Tu entrenador/a ha saltado este día: no tienes que hacerlo.
                </p>
              ) : available ? (
                <>
                  <p className="font-semibold">
                    {day.id === progress.nextDay ? 'Siguiente entrenamiento' : 'Pendiente'}: {day.name}
                  </p>
                  <ButtonLink to={sessionHref} size="lg">
                    <Play className="size-4" /> Empezar <span className="sr-only">entrenamiento</span>
                  </ButtonLink>
                </>
              ) : (
                <p className="flex items-center gap-2 text-sm text-muted">
                  <Lock className="size-4" aria-hidden />
                  {!started ? `Este mesociclo empieza el ${formatDate(a.start_date)}.` : `Se desbloquea al completar la semana ${week - 1}.`}
                </p>
              )}
            </Card>

            <Card as="div">
              <ol className="divide-y divide-line">
                {day.items.map((it) => {
                  const done = logged?.sets.filter((x) => x.exercise_id === it.exercise_id) ?? []
                  return (
                    <li key={it.id} className="flex gap-4 p-4">
                      {it.exercise ? <ExerciseThumb exercise={it.exercise} /> : <span className="size-12" />}
                      <div className="min-w-0 flex-1">
                        {it.exercise ? (
                          <Link to={`/ejercicios/${it.exercise_id}`} className="font-semibold hover:underline">
                            {it.exercise.name}
                          </Link>
                        ) : (
                          <span className="font-semibold">Ejercicio no disponible</span>
                        )}
                        <p className="text-sm font-semibold text-brand-700">{targetLabel(targetFor(it, week))}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                          <Timer className="size-3.5" aria-hidden /> Descanso: {restLabel(it.rest_seconds)}
                        </p>
                        {done.length > 0 && (
                          <p className="mt-1 text-sm">
                            <span className="text-muted">Hecho: </span>
                            {done.map(setLabel).join(' · ')}
                          </p>
                        )}
                        {it.notes && <p className="mt-2 rounded-lg bg-warn-50 px-3 py-2 text-sm text-warn-700">{it.notes}</p>}
                      </div>
                    </li>
                  )
                })}
              </ol>
            </Card>
          </>
        )}
      </div>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-10 lg:self-start">
        {trainer && (
          <Card className="flex items-center gap-3 p-5">
            <Avatar name={trainer.trainer.full_name} />
            <div>
              <p className="text-xs text-muted">Preparado por</p>
              <p className="font-semibold">{trainer.trainer.full_name}</p>
            </div>
          </Card>
        )}
        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">{day.name}</h2>
            {r.weeks > 1 && <Badge tone="brand">Semana {week}</Badge>}
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-3">
            <div>
              <dt className="text-xs text-muted">Ejercicios</dt>
              <dd className="text-lg font-extrabold">{day.items.length}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Series</dt>
              <dd className="text-lg font-extrabold">{daySets(day.items, week)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Duración est.</dt>
              <dd className="text-lg font-extrabold">{estMinutes} min</dd>
            </div>
          </dl>
        </Card>
        <Card className="p-5">
          <h2 className="font-bold">Volumen de la semana</h2>
          <p className="mb-3 text-xs text-muted">Series por músculo sumando todos los días.</p>
          <MuscleSummary items={weekly} />
        </Card>
      </aside>
    </div>
  )
}
