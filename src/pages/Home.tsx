import { Link2 } from 'lucide-react'
import { useMyTrainer } from '@/api/people'
import { useMe } from '@/auth/AuthProvider'
import { InviteCard } from '@/components/InviteCard'
import { Alert, ButtonLink, Card, PageHeader } from '@/components/ui'
import { formatLong } from '@/lib/format'

/**
 * Inicio provisional mientras se construyen los paneles: saludo, códigos de invitación
 * para el entrenador y estado del vínculo para el cliente.
 */
export default function Home() {
  const me = useMe()
  const isTrainer = me.role === 'trainer'
  const { data: trainer, isLoading } = useMyTrainer(isTrainer ? undefined : me.id)
  const firstName = me.full_name.split(' ')[0]

  return (
    <>
      <PageHeader
        title={`Hola${firstName ? `, ${firstName}` : ''}`}
        subtitle={<span className="inline-block first-letter:uppercase">{formatLong(new Date())}</span>}
      />
      <div className="flex flex-col gap-6">
        {isTrainer ? (
          <InviteCard />
        ) : isLoading ? null : trainer ? (
          <Card className="p-5">
            <p className="text-sm text-muted">Tu entrenador/a</p>
            <p className="text-lg font-bold">{trainer.trainer.full_name}</p>
          </Card>
        ) : (
          <Alert tone="info">
            <span className="flex flex-wrap items-center justify-between gap-3">
              <span>Aún no estás vinculado con un entrenador/a. Introduce su código de invitación para recibir tu plan.</span>
              <ButtonLink to="/perfil" size="sm">
                <Link2 className="size-4" /> Vincular
              </ButtonLink>
            </span>
          </Alert>
        )}
      </div>
    </>
  )
}
