import { useState } from 'react'
import { useDeleteMealLog, useMealLogs } from '@/api/nutrition'
import { useDeleteMeasurement, useMeasurements } from '@/api/tracking'
import { useDeleteSession, useSessions } from '@/api/training'
import { useMe } from '@/auth/AuthProvider'
import { MealLogList, MeasurementList, SessionList } from '@/components/evolution'
import { Card, Field, Input, PageHeader, Spinner, Tabs } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { addDays, toISODate } from '@/lib/format'

type Tab = 'sessions' | 'meals' | 'measurements'

export default function HistoryPage() {
  const me = useMe()
  const toast = useToast()
  const [tab, setTab] = useState<Tab>('sessions')
  const [from, setFrom] = useState(toISODate(addDays(new Date(), -30)))
  const [to, setTo] = useState(toISODate())

  const sessions = useSessions(me.id, { from })
  const meals = useMealLogs(me.id, { from, to })
  const measurements = useMeasurements(me.id, { from })
  const delSession = useDeleteSession()
  const delMeal = useDeleteMealLog()
  const delMeasure = useDeleteMeasurement()

  const inRange = <T,>(rows: T[] | undefined, key: (r: T) => string) => (rows ?? []).filter((r) => key(r) <= to)
  const confirmDel = (msg: string, fn: () => void) => confirm(msg) && fn()
  const onError = { onError: (e: unknown) => toast.error(e) }

  return (
    <>
      <PageHeader title="Historial" subtitle="Tus entrenamientos, comidas y medidas en orden cronológico." />
      <Card className="mb-4 grid grid-cols-2 gap-4 p-4 sm:max-w-md">
        <Field label="Desde">{(p) => <Input {...p} type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />}</Field>
        <Field label="Hasta">{(p) => <Input {...p} type="date" value={to} min={from} max={toISODate()} onChange={(e) => setTo(e.target.value)} />}</Field>
      </Card>
      <Card>
        <div className="px-5 pt-2">
          <Tabs
            label="Tipo de registro"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'sessions', label: 'Entrenamientos' },
              { id: 'meals', label: 'Comidas' },
              { id: 'measurements', label: 'Medidas' },
            ]}
          />
        </div>
        <div className="px-5">
          {tab === 'sessions' &&
            (sessions.isLoading ? (
              <Spinner />
            ) : (
              <SessionList
                sessions={inRange(sessions.data, (x) => x.performed_on)}
                onDelete={(id) => confirmDel('¿Eliminar esta sesión? Volverá a quedar pendiente en tu mesociclo.', () => delSession.mutate(id, onError))}
              />
            ))}
          {tab === 'meals' &&
            (meals.isLoading ? (
              <Spinner />
            ) : (
              <MealLogList logs={meals.data ?? []} hideCalories={me.hide_calories} onDelete={(id) => confirmDel('¿Eliminar esta comida?', () => delMeal.mutate(id, onError))} />
            ))}
          {tab === 'measurements' &&
            (measurements.isLoading ? (
              <Spinner />
            ) : (
              <MeasurementList
                measurements={inRange(measurements.data, (m) => m.measured_on)}
                onDelete={(id) => confirmDel('¿Eliminar este registro?', () => delMeasure.mutate(id, onError))}
              />
            ))}
        </div>
      </Card>
    </>
  )
}
