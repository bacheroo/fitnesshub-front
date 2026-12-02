import { ButtonLink, EmptyState } from '@/components/ui'

export default function NotFound() {
  return (
    <EmptyState
      title="No encontramos esta página"
      description="Puede que el enlace sea antiguo o que no tengas acceso a este contenido."
      action={<ButtonLink to="/">Ir al inicio</ButtonLink>}
    />
  )
}
