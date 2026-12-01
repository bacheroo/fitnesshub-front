import { LogOut } from 'lucide-react'
import { useAuth, useMe } from '@/auth/AuthProvider'
import { Logo } from '@/components/layout/Logo'
import { Button, Card } from '@/components/ui'

/** Inicio provisional: confirma que la sesión funciona mientras se construye la aplicación. */
export default function Home() {
  const me = useMe()
  const { signOut } = useAuth()

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <Logo />
      <Card className="flex flex-col gap-4 p-6">
        <div>
          <p className="text-sm text-muted">Has iniciado sesión como</p>
          <p className="text-xl font-bold">{me.full_name || 'Sin nombre'}</p>
          <p className="text-sm text-muted">{me.role === 'trainer' ? 'Entrenador/a' : 'Cliente'}</p>
        </div>
        <Button variant="secondary" onClick={signOut}>
          <LogOut className="size-4" /> Cerrar sesión
        </Button>
      </Card>
    </main>
  )
}
