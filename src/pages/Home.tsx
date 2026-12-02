import { useMe } from '@/auth/AuthProvider'
import { Card, PageHeader } from '@/components/ui'
import { formatLong } from '@/lib/format'

/** Inicio provisional mientras se construyen los paneles de entrenador y cliente. */
export default function Home() {
  const me = useMe()
  const firstName = me.full_name.split(' ')[0]

  return (
    <>
      <PageHeader title={`Hola${firstName ? `, ${firstName}` : ''}`} subtitle={<span className="inline-block first-letter:uppercase">{formatLong(new Date())}</span>} />
      <Card className="p-5">
        <p className="text-sm text-muted">
          {me.role === 'trainer'
            ? 'Desde aquí podrás gestionar a tus clientes, sus rutinas y sus planes de alimentación.'
            : 'Desde aquí podrás consultar tu entrenamiento, tu plan de alimentación y tu progreso.'}
        </p>
      </Card>
    </>
  )
}
