import { clsx } from 'clsx'
import { Dumbbell, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Input, Select, Spinner } from '@/components/ui'
import { EQUIPMENT, MUSCLES } from '@/lib/constants'
import type { Exercise } from '@/lib/types'

const MUSCLE_TINT: Record<string, string> = {
  chest: 'bg-[#e6f0ff] text-[#1d4ed8]',
  back: 'bg-[#efe9ff] text-[#5b21b6]',
  shoulders: 'bg-[#fff1e6] text-[#b45309]',
  biceps: 'bg-[#ffe9ef] text-[#be123c]',
  triceps: 'bg-[#ffe9ef] text-[#be123c]',
  forearms: 'bg-[#ffe9ef] text-[#be123c]',
  abs: 'bg-[#fff8db] text-[#854d0e]',
  lower_back: 'bg-[#efe9ff] text-[#5b21b6]',
  glutes: 'bg-brand-50 text-brand-800',
  quads: 'bg-brand-50 text-brand-800',
  hamstrings: 'bg-brand-50 text-brand-800',
  calves: 'bg-brand-50 text-brand-800',
  full_body: 'bg-accent-100 text-accent-700',
}

export function ExerciseThumb({ exercise, size = 'md' }: { exercise: Pick<Exercise, 'image_url' | 'primary_muscle' | 'name'>; size?: 'sm' | 'md' | 'lg' }) {
  const s = { sm: 'size-10', md: 'size-12', lg: 'size-full min-h-48' }[size]
  if (exercise.image_url) {
    return <img src={exercise.image_url} alt="" loading="lazy" className={clsx(s, 'shrink-0 rounded-xl border border-line object-cover')} />
  }
  return (
    <span aria-hidden className={clsx(s, 'inline-flex shrink-0 items-center justify-center rounded-xl', MUSCLE_TINT[exercise.primary_muscle] ?? 'bg-canvas text-muted')}>
      <Dumbbell className={size === 'lg' ? 'size-16' : 'size-5'} />
    </span>
  )
}

export function useExerciseFilter(exercises: Exercise[] | undefined) {
  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState('')
  const [equipment, setEquipment] = useState('')
  const filtered = useMemo(() => {
    const q = query
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
    return (exercises ?? []).filter((e) => {
      if (muscle && e.primary_muscle !== muscle && !e.secondary_muscles.includes(muscle)) return false
      if (equipment && e.equipment !== equipment) return false
      if (q && !e.name.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').includes(q)) return false
      return true
    })
  }, [exercises, query, muscle, equipment])
  return { query, setQuery, muscle, setMuscle, equipment, setEquipment, filtered }
}

/** Biblioteca lateral con filtros (patrón de referencia: buscador a la derecha del editor). */
export function ExerciseLibraryPanel({
  exercises,
  loading,
  onPick,
  linkTo,
  title = 'Biblioteca',
  action,
  className,
}: {
  exercises: Exercise[] | undefined
  loading?: boolean
  onPick?: (e: Exercise) => void
  linkTo?: (e: Exercise) => string
  title?: string
  action?: React.ReactNode
  className?: string
}) {
  const f = useExerciseFilter(exercises)
  return (
    <section aria-label={title} className={clsx('flex flex-col rounded-[var(--radius-card)] border border-line bg-surface', className)}>
      <div className="flex items-center justify-between px-4 pt-4">
        <h2 className="font-bold">{title}</h2>
        {action}
      </div>
      <div className="flex flex-col gap-2 p-4">
        <Select aria-label="Filtrar por equipamiento" value={f.equipment} onChange={(e) => f.setEquipment(e.target.value)}>
          <option value="">Todo el equipamiento</option>
          {Object.entries(EQUIPMENT).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select aria-label="Filtrar por músculo" value={f.muscle} onChange={(e) => f.setMuscle(e.target.value)}>
          <option value="">Todos los músculos</option>
          {Object.entries(MUSCLES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar ejercicios"
            placeholder="Buscar ejercicios"
            className="bg-canvas pl-9"
            value={f.query}
            onChange={(e) => f.setQuery(e.target.value)}
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto border-t border-line">
        {loading ? (
          <Spinner />
        ) : f.filtered.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">No hay ejercicios con esos filtros.</p>
        ) : (
          <ul>
            {f.filtered.map((e) => {
              const body = (
                <>
                  <ExerciseThumb exercise={e} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{e.name}</span>
                    <span className="block text-xs text-muted">
                      {MUSCLES[e.primary_muscle] ?? e.primary_muscle}
                      {e.owner_id && ' · Propio'}
                    </span>
                  </span>
                </>
              )
              return (
                <li key={e.id}>
                  {onPick ? (
                    <button
                      type="button"
                      onClick={() => onPick(e)}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-canvas"
                      aria-label={`Añadir ${e.name}`}
                    >
                      <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-700 text-white">
                        <Plus className="size-4" aria-hidden />
                      </span>
                      {body}
                    </button>
                  ) : (
                    <Link to={linkTo?.(e) ?? `/ejercicios/${e.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-canvas">
                      {body}
                    </Link>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}

/** Series totales por grupo muscular (principal = 1, secundario = 0,5). */
export function muscleVolume(items: { sets: number; exercise?: Exercise | null }[]) {
  const map = new Map<string, number>()
  for (const it of items) {
    if (!it.exercise) continue
    map.set(it.exercise.primary_muscle, (map.get(it.exercise.primary_muscle) ?? 0) + it.sets)
    for (const m of it.exercise.secondary_muscles) map.set(m, (map.get(m) ?? 0) + it.sets * 0.5)
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1])
}

export function MuscleSummary({ items }: { items: { sets: number; exercise?: Exercise | null }[] }) {
  const rows = muscleVolume(items)
  const max = rows[0]?.[1] ?? 1
  if (!rows.length) return <p className="text-sm text-muted">Añade ejercicios para ver el reparto por músculo.</p>
  return (
    <div>
      <div className="mb-2 flex justify-between text-xs font-semibold text-muted">
        <span>Músculo</span>
        <span>Series</span>
      </div>
      <ul className="flex flex-col gap-2">
        {rows.map(([m, sets]) => (
          <li key={m} className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-2 text-sm">
            <span className="truncate">{MUSCLES[m] ?? m}</span>
            <span className="h-2.5 rounded-full bg-canvas">
              <span className="block h-full rounded-full bg-brand-600" style={{ width: `${(sets / max) * 100}%` }} />
            </span>
            <span className="text-right text-muted tabular-nums">{Number.isInteger(sets) ? sets : sets.toFixed(1)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">Los músculos secundarios cuentan como media serie.</p>
    </div>
  )
}
