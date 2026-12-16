import { AlertCircle, CalendarCheck, ChevronRight, ClipboardList, Dumbbell, MessageSquare, Plus, Ruler, Salad, Users } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { usePendingReplies } from '@/api/feedback'
import { useClientsOverview } from '@/api/overview'
import { useMyClients } from '@/api/people'
import { useMe } from '@/auth/AuthProvider'
import { InviteCard } from '@/components/InviteCard'
import { Avatar, ButtonLink, Card, CardHeader, EmptyState, PageHeader, Spinner, StatTile } from '@/components/ui'
import { adherence, isActiveOn } from '@/lib/analytics'
import { MEAL_TYPES } from '@/lib/constants'
import { daysBetween, formatDate, formatLong, formatShort, startOfWeek, toISODate } from '@/lib/format'

interface Task {
  clientId: string
  name: string
  text: string
}

export default function TrainerDashboard() {
  const me = useMe()
  const { data: clients, isLoading } = useMyClients()
  const ids = useMemo(() => (clients ?? []).map((c) => c.client_id), [clients])
  const { data: ov, isLoading: loadingOverview } = useClientsOverview(ids)
  const { data: pending = [], isLoading: loadingPending } = usePendingReplies(me.id, ids.length > 0)
  const today = toISODate()
  const nameOf = (id: string) => clients?.find((c) => c.client_id === id)?.client.full_name || 'Cliente'

  const stats = useMemo(() => {
    if (!ov || !clients) return null
    const weekFrom = toISODate(startOfWeek())
    const perClient = clients.map((c) => {
      const ra = ov.routineAssignments.filter((x) => x.client_id === c.client_id)
      return { id: c.client_id, adh: adherence(ra).pct }
    })
    const withAdh = perClient.filter((p) => p.adh !== null)
    return {
      weekSessions: ov.sessions.filter((s) => s.performed_on >= weekFrom).length,
      avgAdherence: withAdh.length ? Math.round(withAdh.reduce((a, p) => a + (p.adh ?? 0), 0) / withAdh.length) : null,
    }
  }, [ov, clients])

  const tasks = useMemo<Task[]>(() => {
    if (!ov || !clients) return []
    const out: Task[] = []
    for (const c of clients) {
      const id = c.client_id
      const name = c.client.full_name || 'Cliente'
      if (!ov.routineAssignments.some((a) => a.client_id === id && isActiveOn(a, today))) out.push({ clientId: id, name, text: 'no tiene ninguna rutina vigente' })
      if (!ov.nutritionAssignments.some((a) => a.client_id === id && isActiveOn(a, today))) out.push({ clientId: id, name, text: 'no tiene plan nutricional' })
      const last = ov.sessions.find((s) => s.client_id === id)
      if (!last || daysBetween(last.performed_on, today) >= 7) out.push({ clientId: id, name, text: last ? `lleva ${daysBetween(last.performed_on, today)} días sin entrenar` : 'no ha registrado entrenos en 4 semanas' })
    }
    return out
  }, [ov, clients, today])

  const feed = useMemo(() => {
    if (!ov) return []
    const items = [
      ...ov.sessions.map((s) => ({ id: s.id, clientId: s.client_id, date: s.performed_on, at: s.created_at, icon: Dumbbell, text: `completó «${s.routine_name || 'sesión libre'}»` })),
      ...ov.measurements.map((m) => ({ id: m.id, clientId: m.client_id, date: m.measured_on, at: m.created_at, icon: Ruler, text: 'registró nuevas medidas' })),
      ...ov.meals.map((m) => ({ id: m.id, clientId: m.client_id, date: m.logged_on, at: m.created_at, icon: Salad, text: `anotó ${MEAL_TYPES[m.meal_type].toLowerCase()}: ${m.description}` })),
    ]
    return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12)
  }, [ov])

  const firstName = me.full_name.split(' ')[0]

  return (
    <>
      <PageHeader
        title={`Hola${firstName ? `, ${firstName}` : ''}`}
        subtitle={<span className="inline-block first-letter:uppercase">{formatLong(new Date())}</span>}
        actions={
          <>
            <ButtonLink to="/rutinas/nueva" variant="secondary">
              <Plus className="size-4" /> Rutina
            </ButtonLink>
            <ButtonLink to="/nutricion/nuevo" variant="secondary">
              <Plus className="size-4" /> Plan
            </ButtonLink>
          </>
        }
      />

      {isLoading || loadingOverview || loadingPending ? (
        <Spinner />
      ) : !clients?.length ? (
        <div className="flex flex-col gap-6">
          <Card>
            <EmptyState
              icon={<Users className="size-6" />}
              title="Empieza invitando a tu primer cliente"
              description="Genera un código y compártelo. Mientras tanto, puedes preparar rutinas y planes nutricionales."
              action={<ButtonLink to="/rutinas/nueva">Crear una rutina</ButtonLink>}
            />
          </Card>
          <InviteCard />
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile label="Clientes activos" value={clients.length} icon={<Users className="size-5" />} />
            <StatTile label="Sesiones esta semana" value={stats?.weekSessions ?? '—'} icon={<Dumbbell className="size-5" />} />
            <StatTile label="Adherencia media" value={stats?.avgAdherence ?? '—'} unit={stats?.avgAdherence != null ? '%' : undefined} hint="Últimas 4 semanas" icon={<CalendarCheck className="size-5" />} />
            <StatTile label="Tareas pendientes" value={tasks.length} icon={<ClipboardList className="size-5" />} />
          </div>

          {pending.length > 0 && (
            <Card>
              <CardHeader
                title={`Comentarios por responder (${pending.length})`}
                subtitle="Tus clientes están esperando tu respuesta."
                action={
                  <ButtonLink to="/feedback" variant="ghost" size="sm">
                    <MessageSquare className="size-4" /> Ir a Feedback
                  </ButtonLink>
                }
              />
              <ul className="divide-y divide-line px-5 pb-2">
                {pending.slice(0, 5).map((p) => (
                  <li key={`${p.type}-${p.targetId}`}>
                    <Link
                      to={`/feedback?cliente=${p.clientId}&tab=${p.type}&hilo=${p.targetId}`}
                      className="flex items-center gap-3 py-3"
                    >
                      <Avatar name={nameOf(p.clientId)} size="sm" />
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block text-xs text-muted">
                          <strong className="text-ink">{nameOf(p.clientId)}</strong> · {p.context} · {formatShort(p.createdAt)}
                        </span>
                        <span className="block truncate">{p.content}</span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
              {pending.length > 5 && <p className="px-5 pb-4 text-xs text-muted">Y {pending.length - 5} más en Feedback.</p>}
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Tareas pendientes" subtitle="Clientes que necesitan tu atención." />
              <ul className="divide-y divide-line px-5 pb-2">
                {tasks.slice(0, 10).map((t, i) => (
                  <li key={i}>
                    <Link to={`/clientes/${t.clientId}`} className="flex items-center gap-3 py-3 hover:underline">
                      <AlertCircle className="size-5 shrink-0 text-accent-700" aria-hidden />
                      <span className="text-sm">
                        <strong>{t.name}</strong> {t.text}
                      </span>
                    </Link>
                  </li>
                ))}
                {!tasks.length && <li className="py-4 text-sm text-muted">¡Todo al día! 🎉</li>}
              </ul>
            </Card>
            <Card>
              <CardHeader title="Actividad reciente" />
              <ul className="divide-y divide-line px-5 pb-2">
                {feed.map((f) => {
                  const Icon = f.icon
                  return (
                    <li key={f.id}>
                      <Link to={`/clientes/${f.clientId}`} className="flex items-center gap-3 py-3">
                        <Avatar name={nameOf(f.clientId)} size="sm" />
                        <span className="min-w-0 flex-1 text-sm">
                          <strong>{nameOf(f.clientId)}</strong> {f.text}
                          <span className="block text-xs text-muted">{formatDate(f.date)}</span>
                        </span>
                        <Icon className="size-4 shrink-0 text-muted" aria-hidden />
                      </Link>
                    </li>
                  )
                })}
                {!feed.length && <li className="py-4 text-sm text-muted">Sin actividad en los últimos días.</li>}
              </ul>
            </Card>
          </div>

          <Card>
            <CardHeader title="Clientes" action={<ButtonLink to="/clientes" variant="ghost" size="sm">Ver todos</ButtonLink>} />
            <ul className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
              {clients.slice(0, 6).map((c) => {
                const last = ov?.sessions.find((s) => s.client_id === c.client_id)
                return (
                  <li key={c.id}>
                    <Link to={`/clientes/${c.client_id}`} className="flex items-center gap-3 rounded-xl border border-line p-3 hover:border-brand-200">
                      <Avatar name={c.client.full_name} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{c.client.full_name}</span>
                        <span className="block text-xs text-muted">
                          {last ? `Entrenó ${formatDate(last.performed_on)}` : 'Sin entrenos recientes'}
                        </span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </Card>
          <p className="text-xs text-muted">Datos de los últimos 28 días (comidas: últimos 7 días).</p>
        </div>
      )}
    </>
  )
}
