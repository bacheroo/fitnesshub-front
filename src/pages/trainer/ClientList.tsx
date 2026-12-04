import { ChevronRight, Search, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMyClients } from '@/api/people'
import { InviteCard } from '@/components/InviteCard'
import { Avatar, Card, EmptyState, ErrorState, Input, PageHeader, Spinner } from '@/components/ui'
import { friendlyError } from '@/lib/errors'
import { formatDate } from '@/lib/format'

export default function ClientList() {
  const { data: clients, isLoading, error, refetch } = useMyClients()
  const [query, setQuery] = useState('')

  const q = query.trim().toLowerCase()
  const filtered = (clients ?? []).filter((c) => !q || c.client.full_name.toLowerCase().includes(q))

  return (
    <>
      <PageHeader title="Clientes" subtitle="Personas con vínculo activo contigo." />
      <div className="flex flex-col gap-6">
        <InviteCard />
        <Card>
          <div className="border-b border-line p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input type="search" aria-label="Buscar clientes" placeholder="Buscar por nombre" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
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
            <EmptyState title="Ningún cliente coincide con la búsqueda" />
          ) : (
            <ul className="divide-y divide-line">
              {filtered.map((c) => (
                <li key={c.id}>
                  <Link to={`/clientes/${c.client_id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-canvas">
                    <Avatar name={c.client.full_name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{c.client.full_name || 'Sin nombre'}</p>
                      <p className="text-xs text-muted">Cliente desde {formatDate(c.started_at)}</p>
                    </div>
                    <ChevronRight className="size-5 text-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
