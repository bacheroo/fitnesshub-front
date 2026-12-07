import { Copy, FileStack, Plus, Salad } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { usePlans, type TrainerPlan } from '@/api/nutrition'
import { useMyClients } from '@/api/people'
import { DuplicateModal, groupByOwner, ScheduleBadge, TEMPLATE } from '@/components/ownership'
import { Avatar, ButtonLink, Card, EmptyState, ErrorState, IconButton, PageHeader, Select, Spinner } from '@/components/ui'
import { friendlyError } from '@/lib/errors'
import { formatNumber } from '@/lib/format'

const ALL = '__all'

function PlanCard({ p, onDuplicate }: { p: TrainerPlan; onDuplicate: () => void }) {
  const options = new Set(p.meals.map((m) => m.meal_type)).size
  return (
    <li className="relative">
      <Link to={`/nutricion/${p.id}`} className="block h-full rounded-[var(--radius-card)] border border-line bg-surface p-5 pr-14 transition-colors hover:border-brand-200">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-bold">{p.name}</h3>
          {p.client_id && <ScheduleBadge schedule={p.schedule} />}
        </div>
        <p className="mt-1 text-sm text-muted">
          {p.kcal_target ? `${formatNumber(p.kcal_target, 0)} kcal/día` : 'Sin objetivo de kcal'}
          {p.protein_target_g ? ` · P ${p.protein_target_g} g` : ''}
          {p.carbs_target_g ? ` · H ${p.carbs_target_g} g` : ''}
          {p.fat_target_g ? ` · G ${p.fat_target_g} g` : ''}
        </p>
        <p className="mt-1 text-xs text-muted">
          {p.meals.length} opciones en {options} comidas
        </p>
      </Link>
      <IconButton label={`Duplicar ${p.name}`} onClick={onDuplicate} className="absolute top-3 right-3">
        <Copy className="size-4" />
      </IconButton>
    </li>
  )
}

export default function PlanList() {
  const { data, isLoading, error, refetch } = usePlans()
  const { data: clients } = useMyClients()
  const [filter, setFilter] = useState<string>(ALL)
  const [duplicating, setDuplicating] = useState<TrainerPlan | null>(null)

  const groups = groupByOwner(data ?? [], clients)
  const showClient = (id: string) => filter === ALL || filter === id
  const createHref = filter !== ALL && filter !== TEMPLATE ? `/nutricion/nuevo?cliente=${filter}` : '/nutricion/nuevo'

  const grid = (items: TrainerPlan[]) => (
    <ul className="grid gap-4 md:grid-cols-2">
      {items.map((p) => (
        <PlanCard key={p.id} p={p} onDuplicate={() => setDuplicating(p)} />
      ))}
    </ul>
  )

  return (
    <>
      <PageHeader
        title="Planes nutricionales"
        subtitle="Cada plan pertenece a un cliente. Las plantillas sirven para crear planes nuevos."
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
            <ButtonLink to="/recetas" variant="secondary">
              Recetario
            </ButtonLink>
            <ButtonLink to={createHref}>
              <Plus className="size-4" /> Crear plan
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
              <section key={link.client_id} aria-labelledby={`p-${link.client_id}`}>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <Link to={`/clientes/${link.client_id}`} className="flex items-center gap-3 hover:underline">
                    <Avatar name={link.client.full_name} size="sm" />
                    <h2 id={`p-${link.client_id}`} className="text-lg font-bold">
                      {link.client.full_name || 'Sin nombre'}
                    </h2>
                    <span className="text-sm text-muted">({items.length})</span>
                  </Link>
                  <ButtonLink to={`/nutricion/nuevo?cliente=${link.client_id}`} variant="soft" size="sm">
                    <Plus className="size-4" /> Plan para {link.client.full_name.split(' ')[0] || 'este cliente'}
                  </ButtonLink>
                </div>
                {items.length ? grid(items) : <Card className="border-dashed px-5 py-6 text-sm text-muted">Todavía no tiene planes.</Card>}
              </section>
            ))}

          {filter === ALL && groups.former.length > 0 && (
            <section>
              <h2 className="mb-1 text-lg font-bold">Clientes anteriores</h2>
              <p className="mb-3 text-sm text-muted">Planes de clientes que ya no están vinculados contigo.</p>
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
                  Crea un plan sin cliente o duplica uno existente como plantilla para reutilizarlo.
                </Card>
              )}
            </section>
          )}

          {!data?.length && !clients?.length && (
            <Card>
              <EmptyState
                icon={<Salad className="size-6" />}
                title="Todavía no tienes planes ni clientes"
                description="Invita a un cliente desde Clientes, o empieza creando una plantilla."
                action={<ButtonLink to="/nutricion/nuevo">Crear plantilla</ButtonLink>}
              />
            </Card>
          )}
        </div>
      )}
      {duplicating && <DuplicateModal kind="plan" source={duplicating} onClose={() => setDuplicating(null)} />}
    </>
  )
}
