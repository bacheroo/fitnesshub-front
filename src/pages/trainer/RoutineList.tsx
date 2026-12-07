import { ClipboardList, Copy, FileStack, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMyClients } from '@/api/people'
import { allItems, useRoutines, type TrainerRoutine } from '@/api/training'
import { ExerciseThumb } from '@/components/exercises'
import { DuplicateModal, groupByOwner, ScheduleBadge, scheduleState, TEMPLATE } from '@/components/ownership'
import { Avatar, ButtonLink, Card, EmptyState, ErrorState, IconButton, PageHeader, Select, Spinner } from '@/components/ui'
import { friendlyError } from '@/lib/errors'
import { daysLabel, mesoSize, mesoWeek } from '@/lib/mesocycle'

const ALL = '__all'

function RoutineCard({ r, onDuplicate }: { r: TrainerRoutine; onDuplicate: () => void }) {
  // Miniaturas sin repetir ejercicios que aparecen en varios días
  const items = allItems(r).filter((it, i, all) => all.findIndex((x) => x.exercise_id === it.exercise_id) === i)
  const week = r.weeks > 1 && r.schedule && scheduleState(r.schedule) === 'active' ? mesoWeek(r.schedule.start_date, r.weeks) : null
  return (
    <li className="relative">
      <Link to={`/rutinas/${r.id}`} className="block h-full rounded-[var(--radius-card)] border border-line bg-surface p-5 pr-14 transition-colors hover:border-brand-200">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-bold">{r.name}</h3>
          {r.client_id && <ScheduleBadge schedule={r.schedule} />}
        </div>
        <p className="mt-1 text-sm text-muted">
          {mesoSize(r.days.length, r.weeks)}
          {week && <strong className="font-semibold text-brand-700"> · semana {week} de {r.weeks}</strong>}
        </p>
        <p className="mt-0.5 truncate text-sm text-muted">{daysLabel(r.days)}</p>
        <div className="mt-4 flex -space-x-2">
          {items.slice(0, 6).map((it) => it.exercise && <ExerciseThumb key={it.id} exercise={it.exercise} size="sm" />)}
        </div>
      </Link>
      <IconButton label={`Duplicar ${r.name}`} onClick={onDuplicate} className="absolute top-3 right-3">
        <Copy className="size-4" />
      </IconButton>
    </li>
  )
}

export default function RoutineList() {
  const { data, isLoading, error, refetch } = useRoutines()
  const { data: clients } = useMyClients()
  const [filter, setFilter] = useState<string>(ALL)
  const [duplicating, setDuplicating] = useState<TrainerRoutine | null>(null)

  const groups = groupByOwner(data ?? [], clients)
  const showClient = (id: string) => filter === ALL || filter === id
  const createHref = filter !== ALL && filter !== TEMPLATE ? `/rutinas/nueva?cliente=${filter}` : '/rutinas/nueva'

  const grid = (items: TrainerRoutine[]) => (
    <ul className="grid gap-4 md:grid-cols-2">
      {items.map((r) => (
        <RoutineCard key={r.id} r={r} onDuplicate={() => setDuplicating(r)} />
      ))}
    </ul>
  )

  return (
    <>
      <PageHeader
        title="Rutinas"
        subtitle="Cada mesociclo pertenece a un cliente: varios días de entrenamiento que se repiten cada semana con su progresión."
        actions={
          <>
            <Select aria-label="Filtrar por cliente" value={filter} onChange={(e) => setFilter(e.target.value)} className="w-56">
              <option value={ALL}>Todos los clientes</option>
              {groups.clients.map(({ link }) => (
                <option key={link.client_id} value={link.client_id}>
                  {link.client.full_name || 'Sin nombre'}
                </option>
              ))}
              <option value={TEMPLATE}>Plantillas</option>
            </Select>
            <ButtonLink to={createHref}>
              <Plus className="size-4" /> Crear mesociclo
            </ButtonLink>
          </>
        }
      />
      {isLoading ? (
        <Spinner />
      ) : error ? (
        <ErrorState error={friendlyError(error)} onRetry={() => refetch()} />
      ) : (
        <div className="flex flex-col gap-10">
          {groups.clients
            .filter(({ link }) => showClient(link.client_id))
            .map(({ link, items }) => (
              <section key={link.client_id} aria-labelledby={`c-${link.client_id}`}>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <Link to={`/clientes/${link.client_id}`} className="flex items-center gap-3 hover:underline">
                    <Avatar name={link.client.full_name} size="sm" />
                    <h2 id={`c-${link.client_id}`} className="text-lg font-bold">
                      {link.client.full_name || 'Sin nombre'}
                    </h2>
                    <span className="text-sm text-muted">({items.length})</span>
                  </Link>
                  <ButtonLink to={`/rutinas/nueva?cliente=${link.client_id}`} variant="soft" size="sm">
                    <Plus className="size-4" /> Mesociclo para {link.client.full_name.split(' ')[0] || 'este cliente'}
                  </ButtonLink>
                </div>
                {items.length ? (
                  grid(items)
                ) : (
                  <Card className="border-dashed px-5 py-6 text-sm text-muted">Todavía no tiene mesociclos.</Card>
                )}
              </section>
            ))}

          {filter === ALL && groups.former.length > 0 && (
            <section>
              <h2 className="mb-1 text-lg font-bold">Clientes anteriores</h2>
              <p className="mb-3 text-sm text-muted">Mesociclos de clientes que ya no están vinculados contigo.</p>
              {grid(groups.former)}
            </section>
          )}

          {(filter === ALL || filter === TEMPLATE) && (
            <section>
              <div className="mb-3 flex items-center gap-3">
                <FileStack className="size-5 text-brand-700" aria-hidden />
                <h2 className="text-lg font-bold">Plantillas</h2>
                <span className="text-sm text-muted">({groups.templates.length})</span>
              </div>
              {groups.templates.length ? (
                grid(groups.templates)
              ) : (
                <Card className="border-dashed px-5 py-6 text-sm text-muted">
                  Crea un mesociclo sin cliente o duplica uno existente como plantilla para reutilizarlo.
                </Card>
              )}
            </section>
          )}

          {!data?.length && !clients?.length && (
            <Card>
              <EmptyState
                icon={<ClipboardList className="size-6" />}
                title="Todavía no tienes rutinas ni clientes"
                description="Invita a un cliente desde Clientes, o empieza creando una plantilla."
                action={<ButtonLink to="/rutinas/nueva">Crear plantilla</ButtonLink>}
              />
            </Card>
          )}
        </div>
      )}
      {duplicating && <DuplicateModal kind="routine" source={duplicating} onClose={() => setDuplicating(null)} />}
    </>
  )
}
