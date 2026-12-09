import { CalendarCheck, TrendingDown, TrendingUp, Minus as Flat, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { SessionWithSets } from '@/api/training'
import { Button, EmptyState, IconButton, Select, StatTile } from '@/components/ui'
import { adherence, movingAverage, sessionsPerWeek, weeklyTrend, type AdherenceAssignment } from '@/lib/analytics'
import { MEAL_TYPES, MEASUREMENT_FIELDS, type MeasurementKey } from '@/lib/constants'
import { formatDate, formatNumber, formatShort, setLabel } from '@/lib/format'
import type { BodyMeasurement, MealLog } from '@/lib/types'

const axis = { fontSize: 12, fill: 'var(--color-muted)' }

export function MeasurementChart({
  measurements,
  initial = 'weight_kg',
  compact = false,
}: {
  measurements: BodyMeasurement[]
  initial?: MeasurementKey
  /** Solo la línea de la medida inicial, sin selector, tendencia ni nota explicativa. */
  compact?: boolean
}) {
  const available = MEASUREMENT_FIELDS.filter((f) => measurements.some((m) => m[f.key] != null))
  const [selected, setMetric] = useState<MeasurementKey>(available.find((f) => f.key === initial)?.key ?? available[0]?.key ?? initial)
  const metric = compact ? initial : selected
  const field = MEASUREMENT_FIELDS.find((f) => f.key === metric)!

  const points = useMemo(
    () =>
      [...measurements]
        .filter((m) => m[metric] != null)
        .sort((a, b) => a.measured_on.localeCompare(b.measured_on))
        .map((m) => ({ date: m.measured_on, label: formatShort(m.measured_on), value: Number(m[metric]) })),
    [measurements, metric],
  )
  const data = movingAverage(points)
  const trend = weeklyTrend(points)

  if (compact ? !points.length : !available.length) return <EmptyState title="Sin medidas registradas" description="Cuando haya registros verás aquí la tendencia." />

  return (
    <div>
      {!compact && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <Select aria-label="Medida a mostrar" value={metric} onChange={(e) => setMetric(e.target.value as MeasurementKey)} className="w-auto">
            {available.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label} ({f.unit})
              </option>
            ))}
          </Select>
          {trend !== null && (
            <p className="flex items-center gap-1.5 text-sm text-muted">
              {Math.abs(trend) < 0.05 ? <Flat className="size-4" /> : trend > 0 ? <TrendingUp className="size-4" /> : <TrendingDown className="size-4" />}
              Tendencia: {trend > 0 ? '+' : ''}
              {formatNumber(trend, 2)} {field.unit}/semana
            </p>
          )}
        </div>
      )}
      <div className={compact ? 'h-48' : 'h-64'} role="img" aria-label={`Evolución de ${field.label.toLowerCase()}`}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ left: -8, right: 8, top: 8 }}>
            <CartesianGrid stroke="var(--color-line)" vertical={false} />
            <XAxis dataKey="label" tick={axis} />
            <YAxis tick={axis} domain={['auto', 'auto']} width={48} />
            <Tooltip
              formatter={(v: number, name) => [`${formatNumber(v, 1)} ${field.unit}`, name === 'avg' ? 'Media móvil' : field.label]}
              contentStyle={{ borderRadius: 12, border: '1px solid var(--color-line)' }}
            />
            <Line type="monotone" dataKey="value" stroke="var(--color-brand-200)" strokeWidth={1.5} dot={{ r: 3, fill: 'var(--color-brand-200)' }} />
            <Line type="monotone" dataKey="avg" stroke="var(--color-brand-700)" strokeWidth={2.5} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {!compact && <p className="mt-2 text-xs text-muted">La línea gruesa es la media móvil de los últimos 3 registros: refleja la tendencia mejor que un valor aislado.</p>}
    </div>
  )
}

/** Adherencia de las últimas 4 semanas. */
export function AdherenceTile({ assignments, label = 'Adherencia (4 sem.)' }: { assignments: AdherenceAssignment[]; label?: string }) {
  const adh = adherence(assignments)
  return (
    <StatTile
      label={label}
      value={adh.pct ?? '—'}
      unit={adh.pct !== null ? '%' : undefined}
      hint={adh.planned ? `${adh.done} de ${adh.planned} ${adh.planned === 1 ? 'sesión' : 'sesiones'}` : 'Aún no ha terminado ninguna semana'}
      icon={<CalendarCheck className="size-5" />}
    />
  )
}

export function ActivityChart({ sessions }: { sessions: SessionWithSets[] }) {
  const data = sessionsPerWeek(sessions).map((b) => ({ ...b, label: formatShort(b.from) }))
  return (
    <div className="h-52" role="img" aria-label="Sesiones de entrenamiento por semana">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ left: -24, right: 8, top: 8 }}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis dataKey="label" tick={axis} />
          <YAxis tick={axis} allowDecimals={false} />
          <Tooltip formatter={(v: number) => [v, 'Sesiones']} labelFormatter={(l) => `Semana del ${l}`} contentStyle={{ borderRadius: 12 }} />
          <Bar dataKey="count" fill="var(--color-brand-600)" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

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

export function MeasurementList({
  measurements,
  onDelete,
  onEdit,
}: {
  measurements: BodyMeasurement[]
  onDelete?: (id: string) => void
  onEdit?: (m: BodyMeasurement) => void
}) {
  if (!measurements.length) return <EmptyState title="Sin medidas registradas" />
  return (
    <ul className="divide-y divide-line">
      {measurements.map((m) => {
        const values = MEASUREMENT_FIELDS.filter((f) => m[f.key] != null)
        return (
          <li key={m.id} className="py-4">
            <div className="flex items-start justify-between gap-3">
              <p className="font-semibold">{formatDate(m.measured_on)}</p>
              <div className="flex">
                {onEdit && (
                  <Button variant="ghost" size="sm" onClick={() => onEdit(m)}>
                    Editar
                  </Button>
                )}
                {onDelete && (
                  <IconButton label="Eliminar registro" onClick={() => onDelete(m.id)}>
                    <Trash2 className="size-4" />
                  </IconButton>
                )}
              </div>
            </div>
            <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {values.map((f) => (
                <div key={f.key}>
                  <dt className="inline text-muted">{f.label}: </dt>
                  <dd className="inline font-semibold">
                    {formatNumber(Number(m[f.key]))} {f.unit}
                  </dd>
                </div>
              ))}
            </dl>
            {m.notes && <p className="mt-1 text-sm italic text-ink/80">“{m.notes}”</p>}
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
