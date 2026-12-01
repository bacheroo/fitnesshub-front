import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button, Field, Input } from '@/components/ui'
import { friendlyError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { AuthLayout } from './AuthLayout'
import { EMAIL_RE } from './password'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!EMAIL_RE.test(email.trim())) return setError('Introduce un correo válido.')
    setError(null)
    setLoading(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/restablecer`,
    })
    setLoading(false)
    if (error) return setError(friendlyError(error))
    // Mismo mensaje exista o no la cuenta, para no revelar qué correos están registrados.
    setSent(true)
  }

  return (
    <AuthLayout title="Recuperar contraseña" subtitle="Te enviaremos un enlace para crear una nueva.">
      {sent ? (
        <Alert tone="success">
          Si existe una cuenta con <strong>{email}</strong>, recibirás un correo con las instrucciones en unos minutos.
        </Alert>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <Field label="Correo electrónico">
            {(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
          </Field>
          <Button type="submit" size="lg" block loading={loading}>
            Enviar enlace
          </Button>
        </form>
      )}
      <Link to="/login" className="mt-6 inline-block text-sm font-semibold text-brand-700 hover:underline">
        Volver a iniciar sesión
      </Link>
    </AuthLayout>
  )
}
