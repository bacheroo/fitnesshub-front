import { ChevronRight, Search, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useClientsOverview } from '@/api/overview'
import { useMyClients } from '@/api/people'
import { InviteCard } from '@/components/InviteCard'
import { Avatar, Badge, Card, EmptyState, ErrorState, Input, PageHeader, Select, Spinner } from '@/components/ui'
import { adherence, isActiveOn } from '@/lib/analytics'
import { friendlyError } from '@/lib/errors'
import { daysBetween, formatDate, toISODate } from '@/lib/format'

type Filter = '' | 'inactive' | 'no-routine' | 'no-plan'

export default function ClientList() {
  const { data: clients, isLoading, error, refetch } = useMyClients()
  const ids = useMemo(() => (clients ?? []).map((c) => c.client_id), [clients])
  const { data: ov } = useClientsOverview(ids)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('')
  const today = toISODate()

  const rows = useMemo(() => {
    return (clients ?? []).map((c) => {
      const sessions = ov?.sessions.filter((s) => s.client_id === c.client_id) ?? []
      const ra = ov?.routineAssignments.filter((a) => a.client_id === c.client_id) ?? []
      const na = ov?.nutritionAssignments.filter((a) => a.client_id === c.client_id) ?? []
      const last = sessions[0]?.performed_on
      return {
        link: c,
        last,
        idleDays: last ? daysBetween(last, today) : null,
        hasRoutine: ra.some((a) => isActiveOn(a, today)),
        hasPlan: na.some((a) => isActiveOn(a, today)),
        adherence: adherence(ra).pct,
      }
    })
  }, [clients, ov, today])

  const filtered = rows.filter((r) => {
    if (query && !r.link.client.full_name.toLowerCase().includes(query.trim().toLowerCase())) return false
    if (filter === 'inactive' && r.idleDays !== null && r.idleDays < 7) return false
    if (filter === 'no-routine' && r.hasRoutine) return false
    if (filter === 'no-plan' && r.hasPlan) return false
    return true
  })

  return (
    <>
      <PageHeader title="Clientes" subtitle="Personas con vínculo activo contigo." />
      <div className="flex flex-col gap-6">
        <InviteCard />
        <Card>
          <div className="grid gap-3 border-b border-line p-4 sm:grid-cols-[1fr_16rem]">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input type="search" aria-label="Buscar clientes" placeholder="Buscar por nombre" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <Select aria-label="Filtrar clientes" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
              <option value="">Todos</option>
              <option value="inactive">Sin entrenar en 7 días</option>
              <option value="no-routine">Sin rutina vigente</option>
              <option value="no-plan">Sin plan nutricional</option>
            </Select>
          </div>
          {isLoading ? (
            <Spinner />
          ) : error ? (
            <div className="p-4">
              <ErrorState error={friendlyError(error)} onRetry={() => refetch()} />
            </div>
          ) : !clients?.length ? (
            <EmptyState icon={<Users className="size-6" />} title="Aún no tienes clientes" description="Genera un código de invitación y compártelo para que se vinculen contigo." />
          ) : !filtered.length ? (
            <EmptyState title="Ningún cliente coincide con el filtro" />
          ) : (
            <ul className="divide-y divide-line">
              {filtered.map((r) => {
                const badges = (
                  <>
                    {!r.hasRoutine && <Badge tone="warn">Sin rutina</Badge>}
                    {!r.hasPlan && <Badge tone="warn">Sin plan</Badge>}
                    {r.adherence !== null && <Badge tone={r.adherence >= 70 ? 'brand' : 'accent'}>Adherencia {r.adherence}%</Badge>}
                  </>
                )
                return (
                  <li key={r.link.id}>
                    <Link to={`/clientes/${r.link.client_id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-canvas">
                      <Avatar name={r.link.client.full_name} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{r.link.client.full_name || 'Sin nombre'}</p>
                        <p className="text-xs text-muted">
                          {r.last ? `Último entreno: ${formatDate(r.last)}` : 'Sin entrenos en 4 semanas'} · cliente desde {formatDate(r.link.started_at)}
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5 sm:hidden">{badges}</div>
                      </div>
                      <div className="hidden flex-wrap justify-end gap-1.5 sm:flex">{badges}</div>
                      <ChevronRight className="size-5 text-muted" aria-hidden />
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
