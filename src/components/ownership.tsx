import { Copy } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMyClients, type ClientLink } from '@/api/people'
import { useDuplicateRoutine, type TrainerRoutine } from '@/api/training'
import { Alert, Badge, Button, Field, Input, Modal, Select } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { isActiveOn } from '@/lib/analytics'
import { friendlyError } from '@/lib/errors'
import { formatDate, toISODate } from '@/lib/format'

export const TEMPLATE = '' // valor del selector para "plantilla (sin cliente)"

/** Selector de propietario: un cliente con vínculo activo o "Plantilla". */
export function OwnerSelect({
  value,
  onChange,
  label = 'Cliente',
  hint,
}: {
  value: string
  onChange: (v: string) => void
  label?: string
  hint?: string
}) {
  const { data: clients } = useMyClients()
  return (
    <Field label={label} hint={hint}>
      {(p) => (
        <Select {...p} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value={TEMPLATE}>Plantilla (sin cliente)</option>
          {clients?.map((c) => (
            <option key={c.client_id} value={c.client_id}>
              {c.client.full_name || 'Sin nombre'}
            </option>
          ))}
        </Select>
      )}
    </Field>
  )
}

export type ScheduleState = 'active' | 'upcoming' | 'ended' | 'none'

export function scheduleState(s: { start_date: string; end_date: string | null } | null): ScheduleState {
  if (!s) return 'none'
  const today = toISODate()
  if (isActiveOn(s, today)) return 'active'
  return s.start_date > today ? 'upcoming' : 'ended'
}

export function ScheduleBadge({ schedule }: { schedule: { start_date: string; end_date: string | null } | null }) {
  const st = scheduleState(schedule)
  if (st === 'active') return <Badge tone="brand">Vigente</Badge>
  if (st === 'upcoming') return <Badge tone="accent">Desde {formatDate(schedule!.start_date)}</Badge>
  if (st === 'ended') return <Badge>Finalizada</Badge>
  return <Badge tone="warn">Sin programar</Badge>
}

/** Agrupa elementos por cliente propietario: clientes activos, antiguos y plantillas. */
export function groupByOwner<T extends { client_id: string | null }>(items: T[], clients: ClientLink[] | undefined) {
  const active = [...(clients ?? [])].sort((a, b) => a.client.full_name.localeCompare(b.client.full_name, 'es'))
  const activeIds = new Set(active.map((c) => c.client_id))
  return {
    clients: active.map((c) => ({ link: c, items: items.filter((i) => i.client_id === c.client_id) })),
    former: items.filter((i) => i.client_id && !activeIds.has(i.client_id)),
    templates: items.filter((i) => !i.client_id),
  }
}

type Kind = 'routine'
const LABELS: Record<Kind, { one: string; path: string }> = {
  routine: { one: 'mesociclo', path: '/rutinas' },
}

/** Copia un mesociclo para otro cliente (o como plantilla) y abre la copia. */
export function DuplicateModal({ kind, source, onClose }: { kind: Kind; source: TrainerRoutine; onClose: () => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const dupRoutine = useDuplicateRoutine()
  const [owner, setOwner] = useState<string>(TEMPLATE)
  const [name, setName] = useState(source.name)
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Ponle un nombre.')
    setError(null)
    try {
      const created = await dupRoutine.mutateAsync({ clientId: owner || null, name: name.trim(), source })
      toast.success('Copia creada')
      onClose()
      navigate(`${LABELS[kind].path}/${created.id}`)
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Duplicar ${LABELS[kind].one}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="duplicate-form" loading={dupRoutine.isPending}>
            <Copy className="size-4" /> Duplicar
          </Button>
        </>
      }
    >
      <form id="duplicate-form" onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <p className="text-sm text-muted">
          Se crea una copia independiente: los cambios en la copia no afectan a «{source.name}».
        </p>
        <OwnerSelect value={owner} onChange={setOwner} label="Para" />
        <Field label="Nombre de la copia">{(p) => <Input {...p} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      </form>
    </Modal>
  )
}
