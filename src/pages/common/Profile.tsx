import { Link2, Unlink } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useEndLink, useIntake, useMyTrainer, useRedeemInvite, useSaveIntake, useUpdateProfile } from '@/api/people'
import { useAuth, useMe } from '@/auth/AuthProvider'
import { IntakeForm, intakeToRow, rowToIntake, type IntakeValues } from '@/components/IntakeForm'
import { Avatar, Button, Card, CardHeader, Field, Input, PageHeader, Spinner, Textarea } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { formatDate, numOrNull } from '@/lib/format'

function PersonalData() {
  const me = useMe()
  const { refreshProfile } = useAuth()
  const toast = useToast()
  const update = useUpdateProfile()
  const [name, setName] = useState(me.full_name)
  const [bio, setBio] = useState(me.bio ?? '')
  const [birthYear, setBirthYear] = useState(me.birth_year?.toString() ?? '')
  const [height, setHeight] = useState(me.height_cm?.toString() ?? '')

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) return toast.error('Escribe tu nombre.')
    try {
      await update.mutateAsync({
        id: me.id,
        full_name: name.trim(),
        bio: bio.trim() || null,
        birth_year: numOrNull(birthYear),
        height_cm: numOrNull(height),
      })
      await refreshProfile()
      toast.success('Perfil actualizado')
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Card>
      <CardHeader title="Datos personales" />
      <form onSubmit={onSubmit} className="grid gap-4 p-5 sm:grid-cols-2">
        <div className="flex items-center gap-4 sm:col-span-2">
          <Avatar name={name || 'Usuario'} size="lg" />
          <div>
            <p className="font-bold">{me.full_name}</p>
            <p className="text-sm text-muted">{me.role === 'trainer' ? 'Entrenador/a' : 'Cliente'} · desde {formatDate(me.created_at)}</p>
          </div>
        </div>
        <Field label="Nombre" className="sm:col-span-2">
          {(p) => <Input {...p} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />}
        </Field>
        {me.role === 'client' ? (
          <>
            <Field label="Año de nacimiento" optional>
              {(p) => <Input {...p} type="number" min={1900} max={new Date().getFullYear()} value={birthYear} onChange={(e) => setBirthYear(e.target.value)} />}
            </Field>
            <Field label="Altura (cm)" optional>
              {(p) => <Input {...p} type="number" min={50} max={260} value={height} onChange={(e) => setHeight(e.target.value)} />}
            </Field>
          </>
        ) : (
          <Field label="Presentación" optional className="sm:col-span-2">
            {(p) => <Textarea {...p} maxLength={1000} value={bio} onChange={(e) => setBio(e.target.value)} />}
          </Field>
        )}
        <div className="sm:col-span-2">
          <Button type="submit" loading={update.isPending}>
            Guardar cambios
          </Button>
        </div>
      </form>
    </Card>
  )
}

function TrainerLinkCard() {
  const me = useMe()
  const toast = useToast()
  const { data: link, isLoading } = useMyTrainer(me.id)
  const redeem = useRedeemInvite()
  const end = useEndLink()
  const [code, setCode] = useState('')

  const onRedeem = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await redeem.mutateAsync(code.trim())
      setCode('')
      toast.success('¡Vinculado con tu entrenador/a!')
    } catch (err) {
      toast.error(err)
    }
  }

  const onEnd = async () => {
    if (!link) return
    if (!confirm('Tu entrenador/a dejará de ver tus datos. ¿Quieres desvincularte?')) return
    try {
      await end.mutateAsync(link.id)
      toast.success('Te has desvinculado')
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Card>
      <CardHeader title="Mi entrenador/a" />
      <div className="p-5">
        {isLoading ? (
          <Spinner />
        ) : link ? (
          <div className="flex flex-wrap items-center gap-4">
            <Avatar name={link.trainer.full_name} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="font-bold">{link.trainer.full_name}</p>
              <p className="text-sm text-muted">Vinculado desde {formatDate(link.started_at)}</p>
              {link.trainer.bio && <p className="mt-2 text-sm text-ink/80">{link.trainer.bio}</p>}
            </div>
            <Button variant="secondary" size="sm" onClick={onEnd} loading={end.isPending}>
              <Unlink className="size-4" /> Desvincular
            </Button>
          </div>
        ) : (
          <form onSubmit={onRedeem} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field label="Código de invitación" className="flex-1" hint="Pídeselo a tu entrenador/a.">
              {(p) => (
                <Input {...p} value={code} maxLength={16} className="font-mono tracking-widest uppercase" onChange={(e) => setCode(e.target.value.toUpperCase())} />
              )}
            </Field>
            <Button type="submit" loading={redeem.isPending} disabled={code.trim().length < 4} className="sm:mb-6">
              <Link2 className="size-4" /> Vincular
            </Button>
          </form>
        )}
      </div>
    </Card>
  )
}

function IntakeCard() {
  const me = useMe()
  const toast = useToast()
  const { data, isLoading } = useIntake(me.id)
  const save = useSaveIntake()
  const [value, setValue] = useState<IntakeValues | null>(null)

  useEffect(() => {
    if (!isLoading) setValue(rowToIntake(data))
  }, [data, isLoading])

  if (!value) return <Spinner />

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await save.mutateAsync(intakeToRow(me.id, value))
      toast.success('Valoración actualizada')
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Card>
      <CardHeader title="Objetivos y valoración" subtitle="Tu entrenador/a la consulta para adaptar tu plan." />
      <form onSubmit={onSubmit} className="flex flex-col gap-4 p-5">
        <IntakeForm value={value} onChange={setValue} />
        <div>
          <Button type="submit" loading={save.isPending}>
            Guardar valoración
          </Button>
        </div>
      </form>
    </Card>
  )
}

export default function ProfilePage() {
  const me = useMe()
  return (
    <>
      <PageHeader title="Perfil" />
      <div className="flex flex-col gap-6">
        <PersonalData />
        {me.role === 'client' && (
          <>
            <TrainerLinkCard />
            <IntakeCard />
          </>
        )}
      </div>
    </>
  )
}
