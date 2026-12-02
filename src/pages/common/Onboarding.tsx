import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSaveIntake, useRedeemInvite, useUpdateProfile } from '@/api/people'
import { useAuth, useMe } from '@/auth/AuthProvider'
import { emptyIntake, IntakeForm, intakeToRow, type IntakeValues } from '@/components/IntakeForm'
import { Logo } from '@/components/layout/Logo'
import { Alert, Button, Card, Checkbox, Field, Input, Textarea } from '@/components/ui'
import { friendlyError } from '@/lib/errors'
import { numOrNull } from '@/lib/format'

function Steps({ current, total }: { current: number; total: number }) {
  return (
    <ol className="mb-6 flex gap-2" aria-label={`Paso ${current} de ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <li key={i} className={`h-1.5 flex-1 rounded-full ${i < current ? 'bg-brand-600' : 'bg-line'}`} />
      ))}
    </ol>
  )
}

export default function Onboarding() {
  const me = useMe()
  const { refreshProfile, signOut } = useAuth()
  const navigate = useNavigate()
  const updateProfile = useUpdateProfile()
  const saveIntake = useSaveIntake()
  const redeem = useRedeemInvite()

  const isClient = me.role === 'client'
  const total = isClient ? 3 : 1
  const [step, setStep] = useState(1)
  const [name, setName] = useState(me.full_name)
  const [bio, setBio] = useState(me.bio ?? '')
  const [birthYear, setBirthYear] = useState(me.birth_year?.toString() ?? '')
  const [height, setHeight] = useState(me.height_cm?.toString() ?? '')
  const [intake, setIntake] = useState<IntakeValues>(emptyIntake)
  const [consent, setConsent] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const finish = async () => {
    setError(null)
    setSaving(true)
    try {
      if (isClient) {
        await saveIntake.mutateAsync(intakeToRow(me.id, intake))
        if (code.trim()) {
          try {
            await redeem.mutateAsync(code.trim())
          } catch (err) {
            setError(friendlyError(err))
            setSaving(false)
            return
          }
        }
      }
      await updateProfile.mutateAsync({
        id: me.id,
        full_name: name.trim(),
        bio: bio.trim() || null,
        birth_year: numOrNull(birthYear),
        height_cm: numOrNull(height),
        onboarding_completed: true,
        ...(isClient ? { health_consent_at: new Date().toISOString() } : {}),
      })
      await refreshProfile()
      navigate('/', { replace: true })
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setSaving(false)
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (step === 1 && name.trim().length < 2) return setError('Escribe tu nombre.')
    setError(null)
    if (step < total) return setStep(step + 1)
    if (isClient && !consent) return setError('Necesitamos tu consentimiento para tratar tus datos de salud.')
    void finish()
  }

  return (
    <div className="min-h-dvh px-4 py-8">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex items-center justify-between">
          <Logo />
          <Button variant="ghost" size="sm" onClick={signOut}>
            Cerrar sesión
          </Button>
        </div>
        <Card className="p-6 sm:p-8">
          <Steps current={step} total={total} />
          <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
            {step === 1 && (
              <>
                <div>
                  <h1 className="text-2xl font-extrabold">¡Hola! Vamos a preparar tu perfil</h1>
                  <p className="mt-1 text-muted">
                    {isClient
                      ? 'Solo pedimos lo necesario para que tu entrenador/a adapte el plan a ti.'
                      : 'Tus clientes verán tu nombre y una breve presentación.'}
                  </p>
                </div>
                <Field label="Nombre">
                  {(p) => <Input {...p} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} autoComplete="name" />}
                </Field>
                {isClient ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Año de nacimiento" optional>
                      {(p) => (
                        <Input {...p} type="number" inputMode="numeric" min={1900} max={new Date().getFullYear()} value={birthYear} onChange={(e) => setBirthYear(e.target.value)} />
                      )}
                    </Field>
                    <Field label="Altura (cm)" optional>
                      {(p) => <Input {...p} type="number" inputMode="decimal" min={50} max={260} value={height} onChange={(e) => setHeight(e.target.value)} />}
                    </Field>
                  </div>
                ) : (
                  <Field label="Presentación" optional hint="Especialidad, formación, forma de trabajar…">
                    {(p) => <Textarea {...p} maxLength={1000} value={bio} onChange={(e) => setBio(e.target.value)} />}
                  </Field>
                )}
              </>
            )}

            {step === 2 && (
              <>
                <div>
                  <h1 className="text-2xl font-extrabold">Valoración inicial</h1>
                  <p className="mt-1 text-muted">Tu entrenador/a la usará para preparar rutinas y planes. Puedes cambiarla desde tu perfil.</p>
                </div>
                <IntakeForm value={intake} onChange={setIntake} />
              </>
            )}

            {step === 3 && (
              <>
                <div>
                  <h1 className="text-2xl font-extrabold">Conecta con tu entrenador/a</h1>
                  <p className="mt-1 text-muted">Introduce el código que te ha dado. Si aún no lo tienes, puedes añadirlo más tarde desde tu perfil.</p>
                </div>
                <Field label="Código de invitación" optional>
                  {(p) => (
                    <Input
                      {...p}
                      value={code}
                      maxLength={16}
                      autoCapitalize="characters"
                      className="font-mono tracking-widest uppercase"
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                    />
                  )}
                </Field>
                <div className="rounded-xl bg-canvas p-4">
                  <Checkbox
                    checked={consent}
                    onChange={setConsent}
                    label="Doy mi consentimiento explícito para el tratamiento de mis datos de salud"
                    description="Medidas corporales, lesiones y registros de entrenamiento y comidas. Solo los verá tu entrenador/a con vínculo activo. Puedes descargarlos o eliminarlos cuando quieras."
                  />
                </div>
              </>
            )}

            {error && <Alert tone="error">{error}</Alert>}

            <div className="flex justify-between gap-3 pt-2">
              {step > 1 ? (
                <Button variant="secondary" onClick={() => setStep(step - 1)}>
                  Atrás
                </Button>
              ) : (
                <span />
              )}
              <Button type="submit" loading={saving}>
                {step < total ? 'Continuar' : 'Empezar'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  )
}
