import { ExternalLink, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useDeleteExercise, useExercise, useExercises } from '@/api/training'
import { useMe } from '@/auth/AuthProvider'
import { ExerciseFormModal } from '@/components/ExerciseFormModal'
import { ExerciseLibraryPanel, ExerciseThumb } from '@/components/exercises'
import { Button, Card, ErrorState, PageHeader, Spinner } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { EQUIPMENT, MUSCLES } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'

export default function ExerciseDetail() {
  const { exerciseId } = useParams()
  const me = useMe()
  const navigate = useNavigate()
  const toast = useToast()
  const { data: exercise, isLoading, error, refetch } = useExercise(exerciseId)
  const { data: all, isLoading: loadingAll } = useExercises()
  const del = useDeleteExercise()
  const [editing, setEditing] = useState(false)

  const canEdit = exercise?.owner_id === me.id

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

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
      <div className="min-w-0">
        <PageHeader
          title="Ejercicio"
          back="/ejercicios"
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

            <Card className="p-5">
              <h3 className="mb-2 font-bold">Indicaciones</h3>
              {exercise.instructions.length ? (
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
              )}
            </Card>
          </div>
        )}
      </div>

      <ExerciseLibraryPanel exercises={all} loading={loadingAll} className="hidden max-h-[calc(100dvh-5rem)] xl:sticky xl:top-10 xl:flex" />

      {editing && exercise && <ExerciseFormModal open onClose={() => setEditing(false)} exercise={exercise} />}
    </div>
  )
}
