import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

type Status = 'checking' | 'ok' | 'error'

/** Página provisional: comprueba que la aplicación arranca y que llega a Supabase. */
export default function App() {
  const [status, setStatus] = useState<Status>('checking')

  useEffect(() => {
    // Leer la sesión no requiere estar registrado: si responde, el cliente está bien configurado.
    supabase.auth
      .getSession()
      .then(({ error }) => setStatus(error ? 'error' : 'ok'))
      .catch(() => setStatus('error'))
  }, [])

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-4xl font-extrabold tracking-tight text-brand-700">FitnessHub</h1>
      <p className="text-muted">Entrenamiento, nutrición y progreso en un solo lugar.</p>
      <p className="text-sm" role="status">
        {status === 'checking' && 'Comprobando la conexión con Supabase…'}
        {status === 'ok' && 'Conexión con Supabase correcta.'}
        {status === 'error' && 'No se ha podido conectar con Supabase. Revisa .env.local.'}
      </p>
    </main>
  )
}
