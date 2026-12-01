import { clsx } from 'clsx'
import { Dumbbell, UserRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button, Checkbox, Field, Input } from '@/components/ui'
import { friendlyError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import type { Role } from '@/lib/types'
import { AuthLayout } from './AuthLayout'
import { EMAIL_RE, passwordProblem } from './password'

export default function Register() {
  const [role, setRole] = useState<Role>('client')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [loading, setLoading] = useState(false)

  const emailError = touched && !EMAIL_RE.test(email.trim()) ? 'Introduce un correo válido.' : null
  const pwError = touched ? passwordProblem(password) : null
  const nameError = touched && name.trim().length < 2 ? 'Escribe tu nombre.' : null

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    setError(null)
    if (!EMAIL_RE.test(email.trim()) || passwordProblem(password) || name.trim().length < 2 || !accepted) return
    setLoading(true)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { role, full_name: name.trim() },
        emailRedirectTo: `${window.location.origin}/bienvenida`,
      },
    })
    setLoading(false)
    if (error) return setError(friendlyError(error))
    // Si la confirmación por correo está desactivada, ya hay sesión y el router redirige.
    if (!data.session) setDone(true)
  }

  if (done) {
    return (
      <AuthLayout title="Revisa tu correo" subtitle={`Te hemos enviado un enlace de confirmación a ${email}.`}>
        <Alert tone="success">Cuando confirmes tu correo podrás iniciar sesión y completar tu perfil.</Alert>
        <Link to="/login" className="mt-6 inline-block font-semibold text-brand-700 hover:underline">
          Volver a iniciar sesión
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Crea tu cuenta" subtitle="Elige cómo vas a usar FitnessHub.">
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Tipo de cuenta</legend>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                { id: 'client', label: 'Cliente', desc: 'Sigo un plan', icon: UserRound },
                { id: 'trainer', label: 'Entrenador/a', desc: 'Creo planes', icon: Dumbbell },
              ] as const
            ).map(({ id, label, desc, icon: Icon }) => (
              <label
                key={id}
                className={clsx(
                  'flex cursor-pointer flex-col gap-1 rounded-xl border-2 p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-600',
                  role === id ? 'border-brand-700 bg-brand-50' : 'border-line bg-surface hover:border-brand-200',
                )}
              >
                <input type="radio" name="role" value={id} checked={role === id} onChange={() => setRole(id)} className="sr-only" />
                <Icon className={clsx('size-6', role === id ? 'text-brand-700' : 'text-muted')} aria-hidden />
                <span className="font-bold">{label}</span>
                <span className="text-xs text-muted">{desc}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <Field label="Nombre" error={nameError}>
          {(p) => <Input {...p} autoComplete="name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Correo electrónico" error={emailError}>
          {(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <Field label="Contraseña" error={pwError} hint="Mínimo 8 caracteres, con letras y números.">
          {(p) => (
            <Input {...p} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          )}
        </Field>

        <Checkbox
          checked={accepted}
          onChange={setAccepted}
          label={
            <>
              Acepto los{' '}
              <Link to="/privacidad" target="_blank" className="text-brand-700 underline">
                términos de uso y la política de privacidad
              </Link>
            </>
          }
        />
        {touched && !accepted && <p className="-mt-2 text-xs text-danger-600">Debes aceptar las condiciones para continuar.</p>}

        <Button type="submit" size="lg" block loading={loading}>
          Crear cuenta
        </Button>
        <p className="text-center text-sm text-muted">
          ¿Ya tienes cuenta?{' '}
          <Link to="/login" className="font-semibold text-brand-700 hover:underline">
            Inicia sesión
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}
