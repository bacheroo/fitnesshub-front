import { ProgressBar } from '@/components/ui'
import { formatNumber } from '@/lib/format'

export function MacroRow({
  kcal,
  protein,
  carbs,
  fat,
  hideCalories,
  compact,
}: {
  kcal: number
  protein: number
  carbs: number
  fat: number
  hideCalories?: boolean
  compact?: boolean
}) {
  const items = [
    ...(hideCalories ? [] : [{ label: 'Calorías', value: formatNumber(kcal, 0), unit: 'kcal' }]),
    { label: 'Proteína', value: formatNumber(protein, 0), unit: 'g' },
    { label: 'Hidratos', value: formatNumber(carbs, 0), unit: 'g' },
    { label: 'Grasas', value: formatNumber(fat, 0), unit: 'g' },
  ]
  if (compact) {
    return <span className="text-xs text-muted">{items.map((i) => `${i.value} ${i.unit} ${i.label.toLowerCase().slice(0, 4)}.`).join(' · ')}</span>
  }
  return (
    <dl className={`grid gap-3 ${items.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
      {items.map((i) => (
        <div key={i.label} className="rounded-xl bg-canvas p-3">
          <dt className="text-xs text-muted">{i.label}</dt>
          <dd className="mt-1 text-lg font-extrabold">
            {i.value}
            <span className="ml-0.5 text-xs font-semibold text-muted">{i.unit}</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function MacroProgress({
  consumed,
  target,
  hideCalories,
}: {
  consumed: { kcal: number; protein: number; carbs: number; fat: number }
  target: { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null }
  hideCalories?: boolean
}) {
  const rows = [
    ...(hideCalories ? [] : [{ label: 'Calorías', c: consumed.kcal, t: target.kcal, unit: 'kcal' }]),
    { label: 'Proteína', c: consumed.protein, t: target.protein, unit: 'g' },
    { label: 'Hidratos', c: consumed.carbs, t: target.carbs, unit: 'g' },
    { label: 'Grasas', c: consumed.fat, t: target.fat, unit: 'g' },
  ]
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="mb-1 flex justify-between text-sm">
            <span className="font-medium">{r.label}</span>
            <span className="text-muted tabular-nums">
              {formatNumber(r.c, 0)}
              {r.t ? ` / ${formatNumber(r.t, 0)}` : ''} {r.unit}
            </span>
          </div>
          {r.t ? <ProgressBar value={r.c} max={r.t} label={`${r.label} consumidas frente al objetivo`} /> : null}
        </li>
      ))}
    </ul>
  )
}
