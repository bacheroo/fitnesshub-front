import { Trash2 } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { SessionWithSets } from '@/api/training'
import { EmptyState, IconButton } from '@/components/ui'
import { MEAL_TYPES } from '@/lib/constants'
import { formatDate, formatNumber, formatShort, setLabel } from '@/lib/format'
import type { MealLog } from '@/lib/types'

const axis = { fontSize: 12, fill: 'var(--color-muted)' }

/** Volumen total (kg × reps) por sesión. */
export function VolumeChart({ sessions }: { sessions: SessionWithSets[] }) {
  const data = [...sessions]
    .reverse()
    .slice(-20)
    .map((s) => ({ label: formatShort(s.performed_on), volume: s.sets.reduce((a, x) => a + (x.weight_kg ?? 0) * (x.reps ?? 0), 0) }))
  if (!data.length) return <EmptyState title="Sin sesiones registradas" />
  return (
    <div className="h-52" role="img" aria-label="Volumen de carga por sesión">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis dataKey="label" tick={axis} />
          <YAxis tick={axis} width={56} />
          <Tooltip formatter={(v: number) => [`${formatNumber(v, 0)} kg`, 'Volumen']} contentStyle={{ borderRadius: 12 }} />
          <Line type="monotone" dataKey="volume" stroke="var(--color-accent-500)" strokeWidth={2.5} dot={{ r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export function SessionList({ sessions, onDelete }: { sessions: SessionWithSets[]; onDelete?: (id: string) => void }) {
  if (!sessions.length) return <EmptyState title="Sin sesiones registradas" />
  return (
    <ul className="divide-y divide-line">
      {sessions.map((s) => {
        const byExercise = s.sets.reduce<Record<string, typeof s.sets>>((acc, x) => {
          ;(acc[x.exercise_name] ??= []).push(x)
          return acc
        }, {})
        return (
          <li key={s.id} className="py-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{s.routine_name || 'Sesión libre'}</p>
                <p className="text-sm text-muted">
                  {formatDate(s.performed_on)}
                  {s.duration_minutes ? ` · ${s.duration_minutes} min` : ''}
                  {s.perceived_effort ? ` · esfuerzo ${s.perceived_effort}/10` : ''}
                </p>
              </div>
              {onDelete && (
                <IconButton label="Eliminar sesión" onClick={() => onDelete(s.id)}>
                  <Trash2 className="size-4" />
                </IconButton>
              )}
            </div>
            <ul className="mt-2 space-y-0.5 text-sm">
              {Object.entries(byExercise).map(([name, sets]) => (
                <li key={name}>
                  <span className="font-medium">{name}:</span>{' '}
                  <span className="text-muted">{sets.map(setLabel).join(' · ')}</span>
                </li>
              ))}
            </ul>
            {s.notes && <p className="mt-2 text-sm italic text-ink/80">“{s.notes}”</p>}
          </li>
        )
      })}
    </ul>
  )
}

export function MealLogList({
  logs,
  hideCalories,
  onDelete,
  showDate = true,
}: {
  logs: MealLog[]
  hideCalories?: boolean
  onDelete?: (id: string) => void
  showDate?: boolean
}) {
  if (!logs.length) return <EmptyState title="Sin comidas registradas" />
  return (
    <ul className="divide-y divide-line">
      {logs.map((l) => (
        <li key={l.id} className="py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold">{l.description}</p>
              <p className="text-xs text-muted">
                {showDate && `${formatDate(l.logged_on)} · `}
                {MEAL_TYPES[l.meal_type]} · {formatNumber(l.servings, 2)} {l.servings === 1 ? 'ración' : 'raciones'}
                {l.kcal != null && !hideCalories && ` · ${formatNumber(l.kcal, 0)} kcal`}
                {l.protein_g != null && ` · P ${formatNumber(l.protein_g, 0)} g`}
              </p>
            </div>
            {onDelete && (
              <IconButton label="Eliminar comida" onClick={() => onDelete(l.id)}>
                <Trash2 className="size-4" />
              </IconButton>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}
