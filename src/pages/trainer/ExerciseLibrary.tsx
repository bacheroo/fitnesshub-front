import { Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useExercises } from '@/api/training'
import { ExerciseFormModal } from '@/components/ExerciseFormModal'
import { ExerciseThumb, useExerciseFilter } from '@/components/exercises'
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHeader, Select, Spinner } from '@/components/ui'
import { EQUIPMENT, MUSCLES } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'

export default function ExerciseLibrary() {
  const { data, isLoading, error, refetch } = useExercises()
  const f = useExerciseFilter(data)
  const [creating, setCreating] = useState(false)

  return (
    <>
      <PageHeader
        title="Ejercicios"
        subtitle="Catálogo común y tus ejercicios personalizados."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" /> Ejercicio personalizado
          </Button>
        }
      />
      <Card className="mb-4 grid gap-3 p-4 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input type="search" aria-label="Buscar ejercicios" placeholder="Buscar ejercicios" className="pl-9" value={f.query} onChange={(e) => f.setQuery(e.target.value)} />
        </div>
        <Select aria-label="Filtrar por músculo" value={f.muscle} onChange={(e) => f.setMuscle(e.target.value)}>
          <option value="">Todos los músculos</option>
          {Object.entries(MUSCLES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select aria-label="Filtrar por equipamiento" value={f.equipment} onChange={(e) => f.setEquipment(e.target.value)}>
          <option value="">Todo el equipamiento</option>
          {Object.entries(EQUIPMENT).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Card>

      {isLoading ? (
        <Spinner />
      ) : error ? (
        <ErrorState error={friendlyError(error)} onRetry={() => refetch()} />
      ) : f.filtered.length === 0 ? (
        <Card>
          <EmptyState title="No hay ejercicios con esos filtros" />
        </Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {f.filtered.map((e) => (
            <li key={e.id}>
              <Link to={`/ejercicios/${e.id}`} className="flex items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-3 transition-colors hover:border-brand-200">
                <ExerciseThumb exercise={e} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{e.name}</span>
                  <span className="block text-sm text-muted">
                    {MUSCLES[e.primary_muscle]} · {EQUIPMENT[e.equipment]}
                  </span>
                </span>
                {e.owner_id && <Badge tone="accent">Propio</Badge>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {creating && <ExerciseFormModal open onClose={() => setCreating(false)} />}
    </>
  )
}
