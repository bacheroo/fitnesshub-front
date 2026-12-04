import { Lock, Trash2, Unlink } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAddTrainerNote, useClientProfile, useDeleteTrainerNote, useEndLink, useIntake, useMyClients, useTrainerNotes } from '@/api/people'
import { useMe } from '@/auth/AuthProvider'
import { Avatar, Button, Card, CardHeader, EmptyState, ErrorState, IconButton, PageHeader, Spinner, Tabs, Textarea } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { EXPERIENCE, GOALS } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'
import { formatDate } from '@/lib/format'

// Las pestañas de entrenamiento, nutrición y medidas se añadirán con cada módulo.
type Tab = 'intake' | 'notes'
const TABS: { id: Tab; label: string }[] = [
  { id: 'intake', label: 'Valoración' },
  { id: 'notes', label: 'Notas privadas' },
]

function Intake({ clientId }: { clientId: string }) {
  const { data: intake, isLoading } = useIntake(clientId)
  const { data: profile } = useClientProfile(clientId)
  if (isLoading) return <Spinner />
  if (!intake)
    return (
      <Card>
        <EmptyState title="El cliente aún no ha completado la valoración inicial" />
      </Card>
    )
  const rows: [string, string | null | undefined][] = [
    ['Objetivo', GOALS[intake.goal]],
    ['Detalle del objetivo', intake.goal_details],
    ['Experiencia', EXPERIENCE[intake.experience]],
    ['Disponibilidad', intake.days_per_week ? `${intake.days_per_week} días/semana` : null],
    ['Duración por sesión', intake.minutes_per_session ? `${intake.minutes_per_session} min` : null],
    ['Material disponible', intake.equipment_access],
    ['Lesiones o limitaciones', intake.injuries],
    ['Preferencias alimentarias', intake.food_preferences],
    ['Alergias o intolerancias', intake.allergies],
    ['Año de nacimiento', profile?.birth_year?.toString()],
    ['Altura', profile?.height_cm ? `${profile.height_cm} cm` : null],
  ]
  return (
    <Card>
      <CardHeader title="Valoración inicial" subtitle={`Actualizada el ${formatDate(intake.updated_at)}`} />
      <dl className="grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm text-muted">{k}</dt>
            <dd className="mt-0.5 font-medium whitespace-pre-wrap">{v || '—'}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function Notes({ clientId }: { clientId: string }) {
  const me = useMe()
  const toast = useToast()
  const { data: notes = [], isLoading } = useTrainerNotes(clientId)
  const add = useAddTrainerNote(me.id, clientId)
  const del = useDeleteTrainerNote(clientId)
  const [text, setText] = useState('')

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    try {
      await add.mutateAsync(text.trim())
      setText('')
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Card>
      <CardHeader title="Notas privadas" subtitle="Solo las ves tú. El cliente no tiene acceso a ellas." action={<Lock className="size-5 text-muted" aria-hidden />} />
      <form onSubmit={onSubmit} className="flex flex-col gap-2 border-b border-line p-5">
        <Textarea aria-label="Nueva nota" rows={3} maxLength={4000} placeholder="Observaciones, próximos pasos, cómo se siente…" value={text} onChange={(e) => setText(e.target.value)} />
        <div>
          <Button type="submit" loading={add.isPending} disabled={!text.trim()}>
            Guardar nota
          </Button>
        </div>
      </form>
      {isLoading ? (
        <Spinner />
      ) : (
        <ul className="divide-y divide-line px-5">
          {notes.map((n) => (
            <li key={n.id} className="flex gap-3 py-3">
              <div className="flex-1">
                <p className="text-xs text-muted">{formatDate(n.created_at)}</p>
                <p className="mt-1 whitespace-pre-wrap">{n.content}</p>
              </div>
              <IconButton label="Eliminar nota" onClick={() => confirm('¿Eliminar la nota?') && del.mutate(n.id)}>
                <Trash2 className="size-4" />
              </IconButton>
            </li>
          ))}
          {!notes.length && <li className="py-4 text-sm text-muted">Sin notas.</li>}
        </ul>
      )}
    </Card>
  )
}

export default function ClientDetail() {
  const { clientId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { data: clients, isLoading } = useMyClients()
  const end = useEndLink()
  const [tab, setTab] = useState<Tab>('intake')
  const link = useMemo(() => clients?.find((c) => c.client_id === clientId), [clients, clientId])

  if (isLoading) return <Spinner />
  if (!link || !clientId) return <ErrorState error="Este cliente no existe o ya no está vinculado contigo." />

  const onUnlink = async () => {
    if (!confirm(`Dejarás de tener acceso a los datos de ${link.client.full_name}. ¿Continuar?`)) return
    try {
      await end.mutateAsync(link.id)
      toast.success('Cliente desvinculado')
      navigate('/clientes')
    } catch (err) {
      toast.error(friendlyError(err))
    }
  }

  return (
    <>
      <PageHeader
        back="/clientes"
        title={
          <span className="flex items-center gap-3">
            <Avatar name={link.client.full_name} />
            {link.client.full_name || 'Sin nombre'}
          </span>
        }
        subtitle={`Cliente desde ${formatDate(link.started_at)}`}
        actions={
          <Button variant="ghost" size="sm" onClick={onUnlink} loading={end.isPending}>
            <Unlink className="size-4" /> Desvincular
          </Button>
        }
      />
      <div className="mb-6">
        <Tabs tabs={TABS} value={tab} onChange={setTab} label="Secciones de la ficha" />
      </div>
      {tab === 'intake' && <Intake clientId={clientId} />}
      {tab === 'notes' && <Notes clientId={clientId} />}
    </>
  )
}
