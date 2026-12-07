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
