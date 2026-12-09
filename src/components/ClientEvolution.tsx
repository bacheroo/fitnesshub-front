import { ChevronDown, Dumbbell, ListChecks, TrendingUp, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useHabitLogs, useHabits } from '@/api/tracking'
import type { SessionWithSets } from '@/api/training'
import { ActivityChart, AdherenceTile, MeasurementChart, VolumeChart } from '@/components/evolution'
import { Button, ButtonLink, Card, CardHeader, EmptyState, StatTile } from '@/components/ui'
import { weeklyTrend, type AdherenceAssignment } from '@/lib/analytics'
import { addDays, formatNumber, startOfWeek, toISODate } from '@/lib/format'
import type { BodyMeasurement } from '@/lib/types'

/** Detalle plegado: se monta solo al abrirlo, así el inicio se mantiene ligero. */
function EvolutionDetail({ clientId, sessions }: { clientId: string; sessions: SessionWithSets[] }) {
  const from28 = toISODate(addDays(new Date(), -27))
  const { data: habits = [] } = useHabits(clientId)
  const { data: habitLogs = [] } = useHabitLogs(clientId, from28)

  const habitPct = useMemo(() => {
    const target = habits.filter((h) => h.active).reduce((a, h) => a + h.target_per_week * 4, 0)
    return target ? Math.min(100, Math.round((habitLogs.length / target) * 100)) : null
  }, [habits, habitLogs])

  // Mejores marcas por ejercicio (carga máxima registrada).
  const records = useMemo(() => {
    const map = new Map<string, { name: string; weight: number; reps: number | null; date: string }>()
    for (const s of sessions) {
      for (const x of s.sets) {
        if (x.weight_kg == null) continue
        const prev = map.get(x.exercise_name)
        if (!prev || x.weight_kg > prev.weight) map.set(x.exercise_name, { name: x.exercise_name, weight: x.weight_kg, reps: x.reps, date: s.performed_on })
      }
    }
    return [...map.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8)
  }, [sessions])

  return (
    <div id="evolucion-detalle" className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Actividad semanal" subtitle="Sesiones por semana" />
        <div className="p-5">
          <ActivityChart sessions={sessions} />
        </div>
      </Card>
      <Card>
        <CardHeader title="Volumen por sesión" subtitle="Suma de kg × repeticiones" />
        <div className="p-5">
          <VolumeChart sessions={sessions} />
        </div>
      </Card>
      <Card>
        <CardHeader title="Mejores cargas" subtitle="Carga máxima por ejercicio" />
        <ul className="divide-y divide-line px-5 pb-3">
          {records.map((r) => (
            <li key={r.name} className="flex items-center gap-3 py-2.5">
              <Trophy className="size-4 shrink-0 text-accent-500" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.name}</span>
              <span className="text-sm font-bold tabular-nums">
                {formatNumber(r.weight)} kg{r.reps ? ` × ${r.reps}` : ''}
              </span>
            </li>
          ))}
          {!records.length && <li className="py-4 text-sm text-muted">Registra sesiones para ver tus marcas.</li>}
        </ul>
      </Card>
      <StatTile label="Hábitos (4 sem.)" value={habitPct ?? '—'} unit={habitPct !== null ? '%' : undefined} icon={<ListChecks className="size-5" />} />
    </div>
  )
}

/** Bloque «Tu evolución» del inicio del cliente: peso y constancia; el resto, plegado. */
export default function ClientEvolution({
  clientId,
  sessions,
  measurements,
  assignments,
  plannedPerWeek,
}: {
  clientId: string
  sessions: SessionWithSets[]
  measurements: BodyMeasurement[]
  assignments: AdherenceAssignment[]
  plannedPerWeek: number
}) {
  const [open, setOpen] = useState(false)
  const weekFrom = toISODate(startOfWeek())
  const weekSessions = sessions.filter((s) => s.performed_on >= weekFrom).length
  const lastWeight = measurements.find((m) => m.weight_kg != null)
  // Misma tendencia que la gráfica de peso (todos los registros) para que las cifras coincidan.
  const weightTrend = useMemo(
    () => weeklyTrend(measurements.filter((m) => m.weight_kg != null).map((m) => ({ date: m.measured_on, value: Number(m.weight_kg) }))),
    [measurements],
  )

  // Cliente sin datos: un único mensaje en lugar de varias gráficas vacías.
  if (!sessions.length && !measurements.length) {
    return (
      <Card>
        <EmptyState
          icon={<TrendingUp className="size-6" />}
          title="Aquí verás tu evolución"
          description="Registra tu primera sesión y tu peso para empezar a ver tu progreso."
          action={<ButtonLink to="/medidas">Anotar mi peso</ButtonLink>}
        />
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader
            title="Peso"
            subtitle={weightTrend !== null ? `Tendencia: ${weightTrend > 0 ? '+' : weightTrend < 0 ? '−' : ''}${formatNumber(Math.abs(weightTrend), 2)} kg/semana` : undefined}
            action={
              lastWeight && (
                <p className="text-2xl font-extrabold tracking-tight">
                  {formatNumber(lastWeight.weight_kg)}
                  <span className="ml-1 text-sm font-semibold text-muted">kg</span>
                </p>
              )
            }
          />
          <div className="p-5">
            <MeasurementChart measurements={measurements} compact />
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-1 lg:content-start">
          <StatTile label="Esta semana" value={weekSessions} unit={plannedPerWeek ? `/ ${plannedPerWeek} sesiones` : 'sesiones'} icon={<Dumbbell className="size-5" />} />
          <AdherenceTile assignments={assignments} label="Adherencia" />
        </div>
      </div>

      <div>
        <Button variant="ghost" size="sm" aria-expanded={open} aria-controls="evolucion-detalle" onClick={() => setOpen(!open)}>
          <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden /> {open ? 'Ver menos' : 'Ver más detalle'}
        </Button>
      </div>
      {open && <EvolutionDetail clientId={clientId} sessions={sessions} />}
    </div>
  )
}
