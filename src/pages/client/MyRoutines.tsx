import { clsx } from 'clsx'
import { ChevronRight, ClipboardList } from 'lucide-react'
import { Link } from 'react-router-dom'
import { assignmentWeek, useRoutineAssignments, type AssignmentWithRoutine } from '@/api/training'
import { useMe } from '@/auth/AuthProvider'
import { Badge, Card, EmptyState, ErrorState, PageHeader, Spinner } from '@/components/ui'
import { isActiveOn } from '@/lib/analytics'
import { WEEKDAYS } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'
import { formatShort, isoWeekday, toISODate } from '@/lib/format'
import { mesoSize } from '@/lib/mesocycle'

function WeekBar({ week, weeks }: { week: number; weeks: number }) {
  return (
    <div className="mt-3 flex gap-1" aria-hidden>
      {Array.from({ length: weeks }, (_, i) => (
        <span key={i} className={clsx('h-1.5 flex-1 rounded-full', i + 1 < week ? 'bg-brand-600' : i + 1 === week ? 'bg-accent-500' : 'bg-canvas')} />
      ))}
    </div>
  )
}

export default function MyRoutines() {
  const me = useMe()
  const { data, isLoading, error, refetch } = useRoutineAssignments({ clientId: me.id })
  const today = toISODate()
  const wd = isoWeekday()
  const active = (data ?? []).filter((a) => isActiveOn(a, today))
  const past = (data ?? []).filter((a) => !isActiveOn(a, today))

  const renderItem = (a: AssignmentWithRoutine, muted = false) => {
    const r = a.routine
    const week = assignmentWeek(a)
    return (
      <li key={a.id}>
        <Link to={`/entrenar/${a.id}`} className="block rounded-[var(--radius-card)] border border-line bg-surface p-5 transition-colors hover:border-brand-200">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className={clsx('text-lg font-bold', muted && 'text-muted')}>{r.name}</p>
              <p className="text-sm text-muted">
                {mesoSize(r.days.length, r.weeks)} · {formatShort(a.start_date)}
                {a.end_date && ` – ${formatShort(a.end_date)}`}
              </p>
            </div>
            {!muted && <Badge tone="brand">Semana {week} de {r.weeks}</Badge>}
            <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
          </div>
          <ul className="mt-3 flex flex-wrap gap-2">
            {r.days.map((d) => {
              const isToday = !muted && d.weekday === wd
              return (
                <li key={d.id} className={clsx('rounded-lg px-2.5 py-1 text-sm', isToday ? 'bg-accent-100 font-semibold text-accent-700' : 'bg-canvas')}>
                  {d.weekday ? `${WEEKDAYS[d.weekday - 1]} · ` : ''}
                  {d.name}
                  {isToday && ' · hoy'}
                </li>
              )
            })}
          </ul>
          {!muted && r.weeks > 1 && <WeekBar week={week} weeks={r.weeks} />}
        </Link>
      </li>
    )
  }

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
            {active.length ? <ul className="flex flex-col gap-3">{active.map((a) => renderItem(a))}</ul> : <p className="text-sm text-muted">No hay ningún mesociclo vigente ahora mismo.</p>}
          </section>
          {past.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-bold tracking-wide text-muted uppercase">Anteriores o programados</h2>
              <ul className="flex flex-col gap-3">{past.map((a) => renderItem(a, true))}</ul>
            </section>
          )}
        </div>
      )}
    </>
  )
}
