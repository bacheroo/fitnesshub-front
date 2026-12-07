import { ExternalLink, Pencil, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useDeleteExercise, useExercise, useExercises, useSessions } from '@/api/training'
import { useMe } from '@/auth/AuthProvider'
import { ExerciseFormModal } from '@/components/ExerciseFormModal'
import { ExerciseLibraryPanel, ExerciseThumb } from '@/components/exercises'
import { Button, Card, EmptyState, ErrorState, PageHeader, Spinner, Tabs } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { EQUIPMENT, MUSCLES } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'
import { formatDate, formatNumber, formatShort, setLabel } from '@/lib/format'

type Tab = 'howto' | 'history' | 'stats'

function ExerciseHistory({ exerciseId, mode }: { exerciseId: string; mode: 'history' | 'stats' }) {
  const me = useMe()
  const { data: sessions, isLoading } = useSessions(me.id)
  const entries = useMemo(
    () =>
      (sessions ?? [])
        .map((s) => ({ session: s, sets: s.sets.filter((x) => x.exercise_id === exerciseId) }))
        .filter((x) => x.sets.length > 0),
    [sessions, exerciseId],
  )
  if (isLoading) return <Spinner />
  if (!entries.length) return <EmptyState title="Aún no has registrado este ejercicio" description="Cuando lo hagas verás aquí tus series y tu evolución." />

  if (mode === 'stats') {
    const data = [...entries].reverse().map(({ session, sets }) => ({
      date: formatShort(session.performed_on),
      max: Math.max(...sets.map((s) => s.weight_kg ?? 0)),
      volume: sets.reduce((a, s) => a + (s.weight_kg ?? 0) * (s.reps ?? 0), 0),
    }))
    const best = Math.max(...data.map((d) => d.max))
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Mejor carga registrada: <strong className="text-ink">{formatNumber(best)} kg</strong>
        </p>
        <div className="h-64" role="img" aria-label="Gráfica de carga máxima por sesión">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ left: -16, right: 8, top: 8 }}>
              <CartesianGrid stroke="var(--color-line)" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 12, fill: 'var(--color-muted)' }} />
              <YAxis tick={{ fontSize: 12, fill: 'var(--color-muted)' }} unit=" kg" width={64} />
              <Tooltip formatter={(v: number) => [`${formatNumber(v)} kg`, 'Carga máxima']} />
              <Line type="monotone" dataKey="max" stroke="var(--color-brand-600)" strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    )
  }

  return (
    <ul className="divide-y divide-line">
      {entries.map(({ session, sets }) => (
        <li key={session.id} className="py-3">
          <p className="text-sm font-semibold">
            {formatDate(session.performed_on)} <span className="font-normal text-muted">· {session.routine_name}</span>
          </p>
          <p className="mt-1 text-sm text-muted">
            {sets.map(setLabel).join('  ·  ')}
          </p>
        </li>
      ))}
    </ul>
  )
}

export default function ExerciseDetail() {
  const { exerciseId } = useParams()
  const me = useMe()
  const navigate = useNavigate()
  const toast = useToast()
  const { data: exercise, isLoading, error, refetch } = useExercise(exerciseId)
  const { data: all, isLoading: loadingAll } = useExercises()
  const del = useDeleteExercise()
  const [tab, setTab] = useState<Tab>('howto')
  const [editing, setEditing] = useState(false)

  const isTrainer = me.role === 'trainer'
  const canEdit = isTrainer && exercise?.owner_id === me.id

  const onDelete = async () => {
    if (!exercise || !confirm(`¿Eliminar "${exercise.name}"?`)) return
    try {
      await del.mutateAsync(exercise.id)
      toast.success('Ejercicio eliminado')
      navigate('/ejercicios')
    } catch (err) {
      toast.error((err as { code?: string }).code === '23503' ? 'No se puede eliminar: está incluido en alguna rutina.' : friendlyError(err))
    }
  }

  const tabs: { id: Tab; label: string }[] = isTrainer
    ? [{ id: 'howto', label: 'Indicaciones' }]
    : [
        { id: 'howto', label: 'Indicaciones' },
        { id: 'history', label: 'Historial' },
        { id: 'stats', label: 'Estadísticas' },
      ]

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
      <div className="min-w-0">
        <PageHeader
          title="Ejercicio"
          back={isTrainer ? '/ejercicios' : undefined}
          actions={
            canEdit && (
              <>
                <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                  <Pencil className="size-4" /> Editar
                </Button>
                <Button variant="ghost" size="sm" onClick={onDelete} loading={del.isPending}>
                  <Trash2 className="size-4" /> Eliminar
                </Button>
              </>
            )
          }
        />
        {isLoading ? (
          <Spinner />
        ) : error || !exercise ? (
          <ErrorState error={friendlyError(error)} onRetry={() => refetch()} />
        ) : (
          <div className="flex flex-col gap-6">
            <Card className="grid gap-6 p-6 md:grid-cols-[1fr_16rem]">
              <div>
                <h2 className="text-2xl font-extrabold">{exercise.name}</h2>
                <dl className="mt-4 space-y-2 text-sm">
                  <div>
                    <dt className="inline text-muted">Equipamiento: </dt>
                    <dd className="inline font-medium">{EQUIPMENT[exercise.equipment] ?? exercise.equipment}</dd>
                  </div>
                  <div>
                    <dt className="inline text-muted">Grupo muscular principal: </dt>
                    <dd className="inline font-medium">{MUSCLES[exercise.primary_muscle] ?? exercise.primary_muscle}</dd>
                  </div>
                  {exercise.secondary_muscles.length > 0 && (
                    <div>
                      <dt className="inline text-muted">Grupo muscular secundario: </dt>
                      <dd className="inline font-medium">{exercise.secondary_muscles.map((m) => MUSCLES[m] ?? m).join(', ')}</dd>
                    </div>
                  )}
                </dl>
                {exercise.video_url && (
                  <a
                    href={exercise.video_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
                  >
                    Ver vídeo de la técnica <ExternalLink className="size-4" aria-hidden />
                  </a>
                )}
              </div>
              <ExerciseThumb exercise={exercise} size="lg" />
            </Card>

            <Card>
              <div className="px-5 pt-2">
                <Tabs tabs={tabs} value={tab} onChange={setTab} label="Información del ejercicio" />
              </div>
              <div className="p-5">
                {tab === 'howto' &&
                  (exercise.instructions.length ? (
                    <ol className="divide-y divide-line">
                      {exercise.instructions.map((s, i) => (
                        <li key={i} className="flex gap-4 py-3 text-[0.95rem]">
                          <span className="w-5 shrink-0 font-bold">{i + 1}.</span>
                          {s}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-sm text-muted">Sin indicaciones.</p>
                  ))}
                {(tab === 'history' || tab === 'stats') && <ExerciseHistory exerciseId={exercise.id} mode={tab} />}
              </div>
            </Card>
          </div>
        )}
      </div>

      <ExerciseLibraryPanel exercises={all} loading={loadingAll} className="hidden max-h-[calc(100dvh-5rem)] xl:sticky xl:top-10 xl:flex" />

      {editing && exercise && <ExerciseFormModal open onClose={() => setEditing(false)} exercise={exercise} />}
    </div>
  )
}
