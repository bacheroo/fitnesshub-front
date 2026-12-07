import { Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useRecipes } from '@/api/nutrition'
import { MacroRow } from '@/components/nutrition'
import { RecipeFormModal } from '@/components/RecipeFormModal'
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHeader, Select, Spinner } from '@/components/ui'
import { RECIPE_MEAL_TYPES } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'

export default function RecipeLibrary() {
  const { data, isLoading, error, refetch } = useRecipes()
  const [query, setQuery] = useState('')
  const [meal, setMeal] = useState('')
  const [creating, setCreating] = useState(false)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (data ?? []).filter((r) => (!meal || r.meal_type === meal || r.meal_type === 'any') && (!q || r.name.toLowerCase().includes(q)))
  }, [data, query, meal])

  return (
    <>
      <PageHeader
        title="Recetas"
        subtitle="Recetario común y tus recetas propias, con macros por ración."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" /> Nueva receta
          </Button>
        }
      />
      <Card className="mb-4 grid gap-3 p-4 sm:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input type="search" aria-label="Buscar recetas" placeholder="Buscar recetas" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <Select aria-label="Filtrar por momento del día" value={meal} onChange={(e) => setMeal(e.target.value)}>
          <option value="">Todos los momentos</option>
          {Object.entries(RECIPE_MEAL_TYPES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Card>
      {isLoading ? (
        <Spinner />
      ) : error ? (
        <ErrorState error={friendlyError(error)} onRetry={() => refetch()} />
      ) : !filtered.length ? (
        <Card>
          <EmptyState title="No hay recetas con esos filtros" />
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((r) => (
            <li key={r.id}>
              <Link to={`/recetas/${r.id}`} className="flex h-full flex-col gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-4 transition-colors hover:border-brand-200">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold">{r.name}</span>
                  {r.owner_id && <Badge tone="accent">Propia</Badge>}
                </div>
                <Badge tone="brand" className="self-start">
                  {RECIPE_MEAL_TYPES[r.meal_type]}
                </Badge>
                <MacroRow compact kcal={r.kcal} protein={r.protein_g} carbs={r.carbs_g} fat={r.fat_g} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {creating && <RecipeFormModal open onClose={() => setCreating(false)} />}
    </>
  )
}
