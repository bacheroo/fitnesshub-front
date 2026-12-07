import { clsx } from 'clsx'
import { Check, ChevronRight, ClipboardList, Play, SkipForward, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useRoutineAssignments, type AssignmentWithRoutine } from '@/api/training'
import { useMe } from '@/auth/AuthProvider'
import { Badge, ButtonLink, Card, EmptyState, ErrorState, PageHeader, Spinner } from '@/components/ui'
import { isActiveOn } from '@/lib/analytics'
import { WEEKDAYS } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'
import { formatShort, toISODate } from '@/lib/format'
import { mesoProgress, mesoSize, type MesoProgress } from '@/lib/mesocycle'

function WeekBar({ progress, weeks }: { progress: MesoProgress; weeks: number }) {
  return (
    <div className="mt-4 flex gap-1" aria-hidden>
      {Array.from({ length: weeks }, (_, i) => (
        <span
          key={i}
          className={clsx('h-1.5 flex-1 rounded-full', progress.weekDone(i + 1) ? 'bg-brand-600' : i + 1 === progress.currentWeek ? 'bg-accent-500' : 'bg-canvas')}
        />
      ))}
    </div>
  )
}

function ActiveCard({ a }: { a: AssignmentWithRoutine }) {
  const r = a.routine
  const progress = mesoProgress(r)
  const week = progress.currentWeek
  const next = r.days.find((d) => d.id === progress.nextDay)
  return (
    <li className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
      <Link to={`/entrenar/${a.id}`} className="flex items-start gap-3 hover:underline">
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold">{r.name}</p>
          <p className="text-sm text-muted">
            {progress.completed} de {progress.total} sesiones
          </p>
        </div>
        {r.weeks > 1 && (
          <Badge tone="brand">
            Semana {week} de {r.weeks}
          </Badge>
        )}
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
      </Link>

      <ul className="mt-4 flex flex-col gap-2">
        {r.days.map((d) => {
          const session = progress.sessionFor(week, d.id)
          const isNext = d.id === progress.nextDay
          const skipped = progress.isSkipped(week, d.id)
          return (
            <li key={d.id}>
              <Link
                to={`/entrenar/${a.id}?dia=${d.id}&semana=${week}`}
                className={clsx(
                  'flex items-center gap-3 rounded-xl border p-3 transition-colors hover:border-brand-200',
                  isNext ? 'border-accent-500 bg-accent-100/40' : session || skipped ? 'border-line bg-canvas' : 'border-line',
                )}
              >
                {session ? (
                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-700 text-white">
                    <Check className="size-4" aria-label="Completado" />
                  </span>
                ) : skipped ? (
                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-line text-muted">
                    <SkipForward className="size-3.5" aria-label="Saltado" />
                  </span>
                ) : (
                  <span className="size-6 shrink-0 rounded-full border-2 border-line" />
                )}
                <span className="min-w-0 flex-1">
                  <span className={clsx('block font-semibold', (session || skipped) && 'text-muted')}>{d.name}</span>
                  <span className="text-xs text-muted">
                    {session ? `Completado el ${formatShort(session.performed_on)}` : skipped ? 'Saltado por tu entrenador/a' : isNext ? 'Siguiente' : 'Pendiente'}
                    {d.weekday ? ` · ${WEEKDAYS[d.weekday - 1]}` : ''}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
              </Link>
            </li>
          )
        })}
      </ul>

      {next && (
        <ButtonLink to={`/entrenar/${a.id}/sesion/${next.id}`} className="mt-4 w-full">
          <Play className="size-4" /> Empezar {next.name}
        </ButtonLink>
      )}
      {r.weeks > 1 && <WeekBar progress={progress} weeks={r.weeks} />}
    </li>
  )
}

function PastCard({ a }: { a: AssignmentWithRoutine }) {
  const r = a.routine
  const progress = mesoProgress(r)
  return (
    <li>
      <Link to={`/entrenar/${a.id}`} className="flex items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-5 transition-colors hover:border-brand-200">
        <div className="min-w-0 flex-1">
          <p className="font-bold text-muted">{r.name}</p>
          <p className="text-sm text-muted">
            {mesoSize(r.days.length, r.weeks)}
            {progress.finished ? '' : ` · empieza el ${formatShort(a.start_date)}`}
          </p>
        </div>
        {progress.finished && (
          <Badge tone="brand">
            <Trophy className="size-3" /> Completado
          </Badge>
        )}
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
      </Link>
    </li>
  )
}

export default function MyRoutines() {
  const me = useMe()
  const { data, isLoading, error, refetch } = useRoutineAssignments({ clientId: me.id })
  const today = toISODate()
  const isCurrent = (a: AssignmentWithRoutine) => isActiveOn(a, today) && !mesoProgress(a.routine).finished
  const active = (data ?? []).filter(isCurrent)
  const past = (data ?? []).filter((a) => !isCurrent(a))

  return (
    <>
      <PageHeader title="Mi entrenamiento" subtitle="Los mesociclos que te ha preparado tu entrenador/a." />
      {isLoading ? (
        <Spinner />
      ) : error ? (
        <ErrorState error={friendlyError(error)} onRetry={() => refetch()} />
      ) : !data?.length ? (
        <Card>
          <EmptyState icon={<ClipboardList className="size-6" />} title="Todavía no tienes entrenamiento" description="Cuando tu entrenador/a te prepare un mesociclo, aparecerá aquí." />
        </Card>
      ) : (
        <div className="flex flex-col gap-8">
          <section>
            <h2 className="mb-3 text-sm font-bold tracking-wide text-muted uppercase">Vigentes</h2>
            {active.length ? (
              <ul className="flex flex-col gap-3">
                {active.map((a) => (
                  <ActiveCard key={a.id} a={a} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No hay ningún mesociclo vigente ahora mismo.</p>
            )}
          </section>
          {past.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-bold tracking-wide text-muted uppercase">Anteriores o programados</h2>
              <ul className="flex flex-col gap-3">
                {past.map((a) => (
                  <PastCard key={a.id} a={a} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </>
  )
}
