import { Minus, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useSaveExercise } from '@/api/training'
import { useMe } from '@/auth/AuthProvider'
import { Alert, Button, Field, IconButton, Input, Modal, Select } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { EQUIPMENT, MUSCLES } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'
import type { Exercise } from '@/lib/types'

const isHttps = (s: string) => !s || /^https:\/\/\S+$/.test(s)

export function ExerciseFormModal({
  open,
  onClose,
  exercise,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  exercise?: Exercise
  onSaved?: (e: Exercise) => void
}) {
  const me = useMe()
  const toast = useToast()
  const save = useSaveExercise()
  const [name, setName] = useState(exercise?.name ?? '')
  const [primary, setPrimary] = useState(exercise?.primary_muscle ?? 'chest')
  const [secondary, setSecondary] = useState<string[]>(exercise?.secondary_muscles ?? [])
  const [equipment, setEquipment] = useState(exercise?.equipment ?? 'barbell')
  const [steps, setSteps] = useState<string[]>(exercise?.instructions.length ? exercise.instructions : [''])
  const [imageUrl, setImageUrl] = useState(exercise?.image_url ?? '')
  const [videoUrl, setVideoUrl] = useState(exercise?.video_url ?? '')
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) return setError('Escribe un nombre.')
    if (!isHttps(imageUrl.trim()) || !isHttps(videoUrl.trim())) return setError('Los enlaces deben empezar por https://')
    setError(null)
    try {
      const saved = await save.mutateAsync({
        id: exercise?.id,
        owner_id: me.id,
        name: name.trim(),
        primary_muscle: primary,
        secondary_muscles: secondary.filter((m) => m !== primary),
        equipment,
        instructions: steps.map((s) => s.trim()).filter(Boolean),
        image_url: imageUrl.trim() || null,
        video_url: videoUrl.trim() || null,
      })
      toast.success(exercise ? 'Ejercicio actualizado' : 'Ejercicio creado')
      onSaved?.(saved)
      onClose()
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={exercise ? 'Editar ejercicio' : 'Ejercicio personalizado'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="exercise-form" loading={save.isPending}>
            Guardar
          </Button>
        </>
      }
    >
      <form id="exercise-form" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
        {error && (
          <div className="sm:col-span-2">
            <Alert tone="error">{error}</Alert>
          </div>
        )}
        <Field label="Nombre" className="sm:col-span-2">
          {(p) => <Input {...p} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Grupo muscular principal">
          {(p) => (
            <Select {...p} value={primary} onChange={(e) => setPrimary(e.target.value)}>
              {Object.entries(MUSCLES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Equipamiento">
          {(p) => (
            <Select {...p} value={equipment} onChange={(e) => setEquipment(e.target.value)}>
              {Object.entries(EQUIPMENT).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-sm font-semibold">Músculos secundarios</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(MUSCLES)
              .filter(([k]) => k !== primary)
              .map(([k, v]) => {
                const on = secondary.includes(k)
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSecondary(on ? secondary.filter((m) => m !== k) : [...secondary, k])}
                    className={`rounded-full border px-3 py-1 text-sm font-medium ${on ? 'border-brand-700 bg-brand-50 text-brand-800' : 'border-line text-muted hover:text-ink'}`}
                  >
                    {v}
                  </button>
                )
              })}
          </div>
        </fieldset>
        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-sm font-semibold">Indicaciones de ejecución</legend>
          <ol className="flex flex-col gap-2">
            {steps.map((s, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-5 text-right text-sm font-bold text-muted">{i + 1}.</span>
                <Input
                  aria-label={`Paso ${i + 1}`}
                  value={s}
                  maxLength={300}
                  onChange={(e) => setSteps(steps.map((x, j) => (j === i ? e.target.value : x)))}
                />
                <IconButton label="Quitar paso" onClick={() => setSteps(steps.filter((_, j) => j !== i))} disabled={steps.length === 1}>
                  <Minus className="size-4" />
                </IconButton>
              </li>
            ))}
          </ol>
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => setSteps([...steps, ''])}>
            <Plus className="size-4" /> Añadir paso
          </Button>
        </fieldset>
        <Field label="URL de imagen" optional hint="https://…">
          {(p) => <Input {...p} type="url" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} />}
        </Field>
        <Field label="URL de vídeo" optional hint="YouTube, Vimeo… (https://)">
          {(p) => <Input {...p} type="url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} />}
        </Field>
      </form>
    </Modal>
  )
}
