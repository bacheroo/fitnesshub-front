import { Download, LogOut, ShieldCheck, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useUpdateProfile } from '@/api/people'
import { useAuth, useMe } from '@/auth/AuthProvider'
import { Alert, Button, Card, CardHeader, Checkbox, Field, Input, Modal, PageHeader } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { friendlyError } from '@/lib/errors'
import { toISODate } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { passwordProblem } from '@/pages/auth/password'

function ChangePassword() {
  const toast = useToast()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const problem = passwordProblem(password)
    if (problem) return toast.error(problem)
    if (password !== confirm) return toast.error('Las contraseñas no coinciden.')
    setSaving(true)
    const { error } = await supabase.auth.updateUser({ password })
    setSaving(false)
    if (error) return toast.error(error)
    setPassword('')
    setConfirm('')
    toast.success('Contraseña actualizada')
  }

  return (
    <Card>
      <CardHeader title="Seguridad" subtitle="Cambia tu contraseña de acceso." />
      <form onSubmit={onSubmit} className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Nueva contraseña" hint="Mínimo 8 caracteres, con letras y números.">
          {(p) => <Input {...p} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        <Field label="Repite la contraseña">
          {(p) => <Input {...p} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
        </Field>
        <div className="sm:col-span-2">
          <Button type="submit" loading={saving} disabled={!password}>
            Actualizar contraseña
          </Button>
        </div>
      </form>
    </Card>
  )
}

function Preferences() {
  const me = useMe()
  const { refreshProfile } = useAuth()
  const update = useUpdateProfile()
  const toast = useToast()

  const toggle = async (hide: boolean) => {
    try {
      await update.mutateAsync({ id: me.id, hide_calories: hide })
      await refreshProfile()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <Card>
      <CardHeader title="Preferencias" />
      <div className="p-5">
        <Checkbox
          checked={me.hide_calories}
          onChange={toggle}
          label="Ocultar calorías"
          description="Mostrar solo comidas y macronutrientes, sin cifras de calorías. Útil si contar calorías te genera ansiedad."
        />
      </div>
    </Card>
  )
}

const EXPORT_TABLES = [
  'profiles',
  'client_intake',
  'trainer_clients',
  'body_measurements',
  'workout_sessions',
  'session_sets',
  'meal_logs',
  'habits',
  'habit_logs',
  'routine_assignments',
  'nutrition_assignments',
  'feedback_comments',
  'routines',
  'routine_days',
  'routine_exercises',
  'routine_day_skips',
  'nutrition_plans',
  'nutrition_plan_meals',
  'exercises',
  'recipes',
  'invite_codes',
] as const

function Privacy() {
  const me = useMe()
  const { signOut } = useAuth()
  const toast = useToast()
  const [exporting, setExporting] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const exportData = async () => {
    setExporting(true)
    try {
      // RLS limita cada consulta a los datos accesibles por el usuario.
      const out: Record<string, unknown> = { exported_at: new Date().toISOString(), user_id: me.id }
      for (const table of EXPORT_TABLES) {
        let q = supabase.from(table).select('*')
        if (table === 'exercises' || table === 'recipes') q = q.eq('owner_id', me.id)
        const { data, error } = await q
        if (error) throw error
        out[table] = data
      }
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `fitnesshub-mis-datos-${toISODate()}.json`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('Datos descargados')
    } catch (err) {
      toast.error(err)
    } finally {
      setExporting(false)
    }
  }

  const deleteAccount = async () => {
    setDeleting(true)
    setError(null)
    const { error } = await supabase.rpc('delete_my_account')
    setDeleting(false)
    if (error) return setError(friendlyError(error))
    await signOut()
  }

  return (
    <Card>
      <CardHeader title="Privacidad y datos" subtitle="Ejerce tus derechos de acceso y supresión (RGPD)." />
      <div className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas p-4">
          <div>
            <p className="font-semibold">Descargar mis datos</p>
            <p className="text-sm text-muted">Un archivo JSON con todo lo que tienes registrado.</p>
          </div>
          <Button variant="secondary" onClick={exportData} loading={exporting}>
            <Download className="size-4" /> Descargar
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-danger-50 p-4">
          <div>
            <p className="font-semibold text-danger-600">Eliminar mi cuenta</p>
            <p className="text-sm text-muted">Se borrarán definitivamente tu cuenta y todos tus registros.</p>
          </div>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="size-4" /> Eliminar cuenta
          </Button>
        </div>
        <Link to="/privacidad" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:underline">
          <ShieldCheck className="size-4" /> Términos de uso y política de privacidad
        </Link>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Eliminar cuenta"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={deleteAccount} loading={deleting} disabled={confirmText !== 'ELIMINAR'}>
              Eliminar definitivamente
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Alert tone="warn">
            Esta acción no se puede deshacer.{' '}
            {me.role === 'trainer'
              ? 'Se borrarán tus rutinas, planes, ejercicios y recetas propias, y tus clientes quedarán sin entrenador/a.'
              : 'Se borrarán tus medidas, sesiones, comidas y hábitos.'}
          </Alert>
          {error && <Alert tone="error">{error}</Alert>}
          <Field label='Escribe "ELIMINAR" para confirmar'>
            {(p) => <Input {...p} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />}
          </Field>
        </div>
      </Modal>
    </Card>
  )
}

export default function SettingsPage() {
  const me = useMe()
  const { signOut } = useAuth()
  return (
    <>
      <PageHeader
        title="Configuración"
        actions={
          <Button variant="secondary" onClick={signOut}>
            <LogOut className="size-4" /> Cerrar sesión
          </Button>
        }
      />
      <div className="flex flex-col gap-6">
        <ChangePassword />
        {me.role === 'client' && <Preferences />}
        <Privacy />
      </div>
    </>
  )
}
