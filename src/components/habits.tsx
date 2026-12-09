import { clsx } from 'clsx'
import { Check } from 'lucide-react'
import { useToggleHabit } from '@/api/tracking'
import { useToast } from '@/components/ui/toast'
import { WEEKDAYS } from '@/lib/constants'
import { addDays, toISODate } from '@/lib/format'
import type { Habit, HabitLog } from '@/lib/types'

/** Cuadrícula semanal de hábitos. El cliente puede marcar; el entrenador solo consulta. */
export function HabitWeekGrid({
  clientId,
  habits,
  logs,
  weekStart,
  editable,
}: {
  clientId: string
  habits: Habit[]
  logs: HabitLog[]
  weekStart: Date
  editable?: boolean
}) {
  const toggle = useToggleHabit(clientId)
  const toast = useToast()
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const today = toISODate()
  const done = new Set(logs.map((l) => `${l.habit_id}|${l.logged_on}`))

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] border-separate border-spacing-y-2 text-sm">
        <thead>
          <tr>
            <th scope="col" className="text-left font-semibold text-muted">
              Hábito
            </th>
            {days.map((d, i) => (
              <th key={i} scope="col" className={clsx('w-11 font-semibold', toISODate(d) === today ? 'text-brand-700' : 'text-muted')}>
                {WEEKDAYS[i]}
                <span className="block text-xs font-normal">{d.getDate()}</span>
              </th>
            ))}
            <th scope="col" className="w-16 text-right font-semibold text-muted">
              Semana
            </th>
          </tr>
        </thead>
        <tbody>
          {habits.map((h) => {
            const count = days.filter((d) => done.has(`${h.id}|${toISODate(d)}`)).length
            return (
              <tr key={h.id}>
                <th scope="row" className="pr-3 text-left font-medium">
                  {h.title}
                  {h.description && <span className="block text-xs font-normal text-muted">{h.description}</span>}
                </th>
                {days.map((d) => {
                  const iso = toISODate(d)
                  const isDone = done.has(`${h.id}|${iso}`)
                  const future = iso > today
                  return (
                    <td key={iso} className="text-center">
                      <button
                        type="button"
                        disabled={!editable || future || toggle.isPending}
                        aria-pressed={isDone}
                        aria-label={`${h.title}, ${d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' })}: ${isDone ? 'hecho' : 'pendiente'}`}
                        onClick={() =>
                          toggle.mutate({ habitId: h.id, date: iso, done: isDone }, { onError: (err) => toast.error(err) })
                        }
                        className={clsx(
                          'inline-flex size-9 items-center justify-center rounded-xl border transition-colors',
                          isDone ? 'border-brand-700 bg-brand-700 text-white' : 'border-line bg-surface',
                          editable && !future && !isDone && 'hover:border-brand-600',
                          future && 'opacity-40',
                        )}
                      >
                        {isDone && <Check className="size-4" aria-hidden />}
                      </button>
                    </td>
                  )
                })}
                <td className="text-right tabular-nums">
                  <span className={clsx('font-semibold', count >= h.target_per_week && 'text-brand-700')}>{count}</span>
                  <span className="text-muted">/{h.target_per_week}</span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
