import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { Alert, Button, Field, Input, Spinner } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { friendlyError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { AuthLayout } from './AuthLayout'
import { passwordProblem } from './password'

export default function ResetPassword() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const problem = passwordProblem(password)
    if (problem) return setError(problem)
    if (password !== confirm) return setError('Las contraseñas no coinciden.')
    setError(null)
    setSaving(true)
    const { error } = await supabase.auth.updateUser({ password })
    setSaving(false)
    if (error) return setError(friendlyError(error))
    toast.success('Contraseña actualizada')
    // Cerramos la sesión de recuperación y pedimos iniciar sesión de nuevo.
    await supabase.auth.signOut()
    navigate('/login', { replace: true })
  }

  if (loading) return <Spinner />

  return (
    <AuthLayout title="Nueva contraseña" subtitle="Elige una contraseña segura que no uses en otros servicios.">
      {!session ? (
        <>
          <Alert tone="error">El enlace no es válido o ha caducado. Solicita uno nuevo.</Alert>
          <Link to="/recuperar" className="mt-6 inline-block font-semibold text-brand-700 hover:underline">
            Solicitar otro enlace
          </Link>
        </>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <Field label="Nueva contraseña" hint="Mínimo 8 caracteres, con letras y números.">
            {(p) => (
              <Input {...p} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            )}
          </Field>
          <Field label="Repite la contraseña">
            {(p) => (
              <Input {...p} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            )}
          </Field>
          <Button type="submit" size="lg" block loading={saving}>
            Guardar contraseña
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
