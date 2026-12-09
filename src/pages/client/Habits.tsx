import { ChevronLeft, ChevronRight, ListChecks } from 'lucide-react'
import { useState } from 'react'
import { useHabitLogs, useHabits } from '@/api/tracking'
import { useMe } from '@/auth/AuthProvider'
import { HabitWeekGrid } from '@/components/habits'
import { Button, Card, EmptyState, PageHeader, Spinner } from '@/components/ui'
import { addDays, formatDate, startOfWeek, toISODate } from '@/lib/format'

export default function Habits() {
  const me = useMe()
  const [offset, setOffset] = useState(0)
  const weekStart = startOfWeek(addDays(new Date(), offset * 7))
  const { data: habits = [], isLoading } = useHabits(me.id)
  const { data: logs = [] } = useHabitLogs(me.id, toISODate(weekStart))
  const active = habits.filter((h) => h.active)

  return (
    <>
      <PageHeader title="Hábitos" subtitle="Marca los hábitos que te ha propuesto tu entrenador/a." />
      {isLoading ? (
        <Spinner />
      ) : !active.length ? (
        <Card>
          <EmptyState icon={<ListChecks className="size-6" />} title="No tienes hábitos asignados" description="Tu entrenador/a puede proponerte hábitos como hidratarte, dormir más o caminar a diario." />
        </Card>
      ) : (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <Button variant="ghost" size="sm" aria-label="Semana anterior" onClick={() => setOffset(offset - 1)}>
              <ChevronLeft className="size-5" />
            </Button>
            <p className="font-semibold">
              {offset === 0 ? 'Esta semana' : `Semana del ${formatDate(toISODate(weekStart))}`}
            </p>
            <Button variant="ghost" size="sm" aria-label="Semana siguiente" disabled={offset >= 0} onClick={() => setOffset(offset + 1)}>
              <ChevronRight className="size-5" />
            </Button>
          </div>
          <HabitWeekGrid clientId={me.id} habits={active} logs={logs} weekStart={weekStart} editable />
        </Card>
      )}
    </>
  )
}
