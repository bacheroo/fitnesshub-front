import { clsx } from 'clsx'
import { ChevronDown, MessageSquare, Send, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAddComment, useDeleteComment, useFeedback, useMarkRead } from '@/api/feedback'
import { mealTarget, type PlanWithMeals } from '@/api/nutrition'
import { useMyClients, useMyTrainer } from '@/api/people'
import { useDeleteSession } from '@/api/training'
import { useMe } from '@/auth/AuthProvider'
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, IconButton, PageHeader, Select, Spinner, Tabs, Textarea } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { isActiveOn } from '@/lib/analytics'
import { MEAL_ORDER, MEAL_TYPES, PERIMETER_FIELDS } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'
import { formatDate, formatNumber, formatShort, setLabel, toISODate } from '@/lib/format'
import type { FeedbackComment, FeedbackTarget } from '@/lib/types'

const ALL = '__all'
const PAGE = 5
const TABS: { id: FeedbackTarget; label: string; empty: string; hint?: string }[] = [
  { id: 'session', label: 'Entrenamientos', empty: 'Cuando se registre un entrenamiento, aparecerá aquí para comentarlo.' },
  { id: 'nutrition', label: 'Comidas', empty: 'No hay clientes todavía.', hint: 'El plan vigente y una única conversación sobre la nutrición.' },
  { id: 'body', label: 'Medidas', empty: 'No hay clientes todavía.', hint: 'El último peso, las últimas medidas y una única conversación.' },
]

/** Detalle del plan: objetivo y opciones de cada comida. */
function PlanDetail({ plan, hideCalories }: { plan: PlanWithMeals; hideCalories: boolean }) {
  return (
    <ul className="space-y-2 text-sm">
      {MEAL_ORDER.map((meal) => {
        const options = plan.meals.filter((m) => m.meal_type === meal && m.recipe)
        const target = mealTarget(plan, meal)
        if (!options.length && !target.kcal) return null
        return (
          <li key={meal}>
            <span className="font-medium">{MEAL_TYPES[meal]}</span>
            {!hideCalories && target.kcal ? <span className="text-muted"> · {formatNumber(target.kcal, 0)} kcal</span> : null}
            <p className="text-muted">{options.length ? options.map((m) => m.recipe.name).join(' · ') : 'Sin opciones'}</p>
          </li>
        )
      })}
    </ul>
  )
}

interface Item {
  type: FeedbackTarget
  id: string
  clientId: string
  date: string
  title: string
  meta: string
  body?: ReactNode
  comments: FeedbackComment[]
  unread: number
  canDelete: boolean
}

function Conversation({
  item,
  trainerId,
  nameOf,
}: {
  item: Item
  trainerId: string | null
  nameOf: (id: string) => string
}) {
  const me = useMe()
  const toast = useToast()
  const add = useAddComment()
  const del = useDeleteComment()
  const [text, setText] = useState('')

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim() || !trainerId) return
    try {
      await add.mutateAsync({ author_id: me.id, trainer_id: trainerId, client_id: item.clientId, target_type: item.type, target_id: item.id, content: text.trim() })
      setText('')
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <div className="mt-4 border-t border-line pt-4">
      {item.comments.length > 0 ? (
        <ul className="mb-3 flex flex-col gap-2">
          {item.comments.map((c) => {
            const mine = c.author_id === me.id
            return (
              <li key={c.id} className={clsx('flex items-start gap-1', mine && 'flex-row-reverse')}>
                <div className={clsx('max-w-[85%] rounded-2xl px-3 py-2 text-sm', mine ? 'bg-brand-50' : 'bg-canvas')}>
                  <p className="text-xs text-muted">
                    <span className="font-semibold">{mine ? 'Tú' : nameOf(c.author_id)}</span> · {formatShort(c.created_at)}
                  </p>
                  <p className="whitespace-pre-wrap">{c.content}</p>
                </div>
                {mine && (
                  <IconButton label="Eliminar mi comentario" className="size-7" onClick={() => confirm('¿Eliminar este comentario?') && del.mutate(c.id, { onError: (err) => toast.error(err) })}>
                    <Trash2 className="size-3.5" />
                  </IconButton>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mb-3 text-sm text-muted">Todavía no hay comentarios.</p>
      )}
      {trainerId ? (
        <form onSubmit={onSubmit} className="flex items-end gap-2">
          <Textarea aria-label="Escribe un comentario" rows={2} maxLength={2000} placeholder="Escribe un comentario…" value={text} onChange={(e) => setText(e.target.value)} className="flex-1" />
          <Button type="submit" loading={add.isPending} disabled={!text.trim()}>
            <Send className="size-4" /> Enviar
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted">Vincúlate con un entrenador/a desde tu perfil para poder comentar.</p>
      )}
    </div>
  )
}

/** Un registro dentro de la lista: se despliega para ver su detalle y la conversación. */
function FeedbackRow({ item, trainerId, nameOf, defaultOpen = false }: { item: Item; trainerId: string | null; nameOf: (id: string) => string; defaultOpen?: boolean }) {
  const me = useMe()
  const toast = useToast()
  const delSession = useDeleteSession()
  const { mutate: markRead } = useMarkRead(me.id)
  const [open, setOpen] = useState(defaultOpen)

  // Al abrir la conversación, sus mensajes quedan leídos.
  useEffect(() => {
    if (open && item.unread > 0) markRead({ target_type: item.type, target_id: item.id })
  }, [open, item.unread, item.type, item.id, markRead])

  const panelId = `fb-${item.id}`
  const lastComment = item.comments.at(-1)
  const awaitingReply = me.role === 'trainer' && item.unread === 0 && !!lastComment && lastComment.author_id !== me.id
  return (
    <li>
      <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-canvas sm:px-5">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{item.title}</p>
          <p className="text-sm text-muted">{item.meta}</p>
        </div>
        {item.unread > 0 && <Badge tone="accent">{item.unread} sin leer</Badge>}
        {awaitingReply && <Badge tone="warn">Por responder</Badge>}
        {item.comments.length > 0 && (
          <span className="flex shrink-0 items-center gap-1 text-sm text-muted">
            <MessageSquare className="size-4" aria-hidden />
            <span className="sr-only">Comentarios: </span>
            {item.comments.length}
          </span>
        )}
        <ChevronDown className={clsx('size-5 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div id={panelId} className="px-4 pb-4 sm:px-5 sm:pb-5">
          {item.body}
          {item.canDelete && (
            <Button
              variant="ghost"
              size="sm"
              className="mt-2 text-danger-600"
              loading={delSession.isPending}
              onClick={() => confirm('Se eliminará esta sesión y su conversación. Si era de un mesociclo, tendrás que volver a hacer ese día. ¿Continuar?') && delSession.mutate(item.id, { onError: (e) => toast.error(e) })}
            >
              <Trash2 className="size-4" /> Eliminar sesión
            </Button>
          )}
          <Conversation item={item} trainerId={trainerId} nameOf={nameOf} />
        </div>
      )}
    </li>
  )
}

/** Lista de registros de un cliente, con los más recientes visibles y el resto bajo «Ver más». */
function ItemList({ items, trainerId, nameOf, defaultOpen, openId }: { items: Item[]; trainerId: string | null; nameOf: (id: string) => string; defaultOpen?: boolean; openId?: string | null }) {
  const [visible, setVisible] = useState(PAGE)
  return (
    <>
      <ul className="divide-y divide-line">
        {items.slice(0, visible).map((item) => (
          <FeedbackRow key={item.id} item={item} trainerId={trainerId} nameOf={nameOf} defaultOpen={defaultOpen || item.id === openId} />
        ))}
      </ul>
      {items.length > visible && (
        <div className="border-t border-line p-2 text-center">
          <Button variant="ghost" size="sm" onClick={() => setVisible((v) => v + PAGE * 2)}>
            Ver más ({items.length - visible})
          </Button>
        </div>
      )}
    </>
  )
}

/** Bloque de un cliente en la vista del entrenador. */
function ClientGroup({ name, items, trainerId, nameOf, defaultOpen, openId }: { name: string; items: Item[]; trainerId: string | null; nameOf: (id: string) => string; defaultOpen?: boolean; openId?: string | null }) {
  const [open, setOpen] = useState(true)
  const unread = items.reduce((a, i) => a + i.unread, 0)
  return (
    <Card as="section">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={clsx('flex w-full items-center gap-3 p-4 text-left sm:px-5', open && 'border-b border-line')}>
        <Avatar name={name} size="sm" />
        <h2 className="min-w-0 flex-1 truncate font-bold">{name}</h2>
        {unread > 0 && <Badge tone="accent">{unread} sin leer</Badge>}
        <span className="text-sm text-muted">{items.length}</span>
        <ChevronDown className={clsx('size-5 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && <ItemList items={items} trainerId={trainerId} nameOf={nameOf} defaultOpen={defaultOpen} openId={openId} />}
    </Card>
  )
}

export default function FeedbackPage() {
  const me = useMe()
  const [params] = useSearchParams()
  const isTrainer = me.role === 'trainer'
  const { data: clients } = useMyClients()
  const { data: trainer } = useMyTrainer(isTrainer ? undefined : me.id)
  const tabParam = params.get('tab')
  const threadParam = params.get('hilo')
  const [tab, setTab] = useState<FeedbackTarget>(TABS.find((t) => t.id === tabParam)?.id ?? 'session')
  const [clientFilter, setClientFilter] = useState(params.get('cliente') ?? ALL)

  const clientIds = useMemo(() => (isTrainer ? (clients ?? []).map((c) => c.client_id) : [me.id]), [isTrainer, clients, me.id])
  const { data, isLoading, error, refetch } = useFeedback(clientIds)

  const nameOf = (id: string) => {
    if (id === me.id) return me.full_name
    if (isTrainer) return clients?.find((c) => c.client_id === id)?.client.full_name || 'Sin nombre'
    return trainer?.trainer.full_name || 'Tu entrenador/a'
  }

  const items = useMemo(() => {
    if (!data) return []
    const threads = new Map<string, FeedbackComment[]>()
    for (const c of data.comments) {
      const k = `${c.target_type}:${c.target_id}`
      threads.set(k, [...(threads.get(k) ?? []), c])
    }
    const build = (base: Omit<Item, 'comments' | 'unread'>): Item => {
      const comments = threads.get(`${base.type}:${base.id}`) ?? []
      return { ...base, comments, unread: comments.filter((c) => !c.read_at && c.author_id !== me.id).length }
    }

    const list: Item[] = [
      ...data.sessions.map((s) => {
        const byExercise = s.sets.reduce<Record<string, typeof s.sets>>((acc, x) => {
          ;(acc[x.exercise_name] ??= []).push(x)
          return acc
        }, {})
        return build({
          type: 'session',
          id: s.id,
          clientId: s.client_id,
          date: s.performed_on,
          canDelete: !isTrainer,
          title: s.routine_name || 'Sesión libre',
          meta: [
            formatDate(s.performed_on),
            s.week ? `semana ${s.week}` : null,
            `${s.sets.length} ${s.sets.length === 1 ? 'serie' : 'series'}`,
            s.duration_minutes ? `${s.duration_minutes} min` : null,
            s.perceived_effort ? `esfuerzo ${s.perceived_effort}/10` : null,
          ]
            .filter(Boolean)
            .join(' · '),
          body: (
            <>
              <ul className="space-y-1 text-sm">
                {Object.entries(byExercise).map(([name, sets]) => (
                  <li key={name}>
                    <span className="font-medium">{name}:</span> <span className="text-muted">{sets.map(setLabel).join(' · ')}</span>
                  </li>
                ))}
              </ul>
              {s.notes && <p className="mt-2 text-sm italic text-ink/80">“{s.notes}”</p>}
            </>
          ),
        })
      }),
      ...clientIds.flatMap((clientId) => {
        // Comidas: el plan vigente más reciente y un único hilo por cliente.
        const today = toISODate()
        const plan = data.plans
          .filter((a) => a.client_id === clientId && a.plan && isActiveOn(a, today))
          .sort((x, y) => y.start_date.localeCompare(x.start_date))[0]?.plan
        // Medidas: último peso y últimos perímetros (ya vienen de más reciente a más antiguo).
        const measurements = data.measurements.filter((m) => m.client_id === clientId)
        const weight = measurements.find((m) => m.weight_kg != null)
        const perimeters = measurements.find((m) => PERIMETER_FIELDS.some((f) => m[f.key] != null))
        const perimeterText = perimeters
          ? PERIMETER_FIELDS.filter((f) => perimeters[f.key] != null)
              .map((f) => `${f.label} ${formatNumber(Number(perimeters[f.key]))} ${f.unit}`)
              .join(' · ')
          : null
        return [
          build({
            type: 'nutrition',
            id: clientId,
            clientId,
            date: '',
            canDelete: false,
            title: plan ? plan.name : 'Sin plan vigente',
            meta: plan
              ? [
                  plan.kcal_target && !me.hide_calories ? `${formatNumber(plan.kcal_target, 0)} kcal` : null,
                  plan.protein_target_g ? `P ${plan.protein_target_g} g` : null,
                  plan.carbs_target_g ? `H ${plan.carbs_target_g} g` : null,
                  plan.fat_target_g ? `G ${plan.fat_target_g} g` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')
              : 'Conversación sobre la nutrición',
            body: plan ? <PlanDetail plan={plan} hideCalories={me.hide_calories} /> : undefined,
          }),
          build({
            type: 'body',
            id: clientId,
            clientId,
            date: '',
            canDelete: false,
            title: weight ? `Peso: ${formatNumber(weight.weight_kg)} kg · ${formatShort(weight.measured_on)}` : 'Sin peso anotado',
            meta: perimeters ? `Medidas del ${formatShort(perimeters.measured_on)}` : 'Sin medidas anotadas',
            body: perimeterText ? <p className="text-sm text-muted">{perimeterText}</p> : undefined,
          }),
        ]
      }),
    ]

    return list
      .filter((i) => clientFilter === ALL || i.clientId === clientFilter)
      .sort((a, b) => Number(b.id === threadParam) - Number(a.id === threadParam) || Number(b.unread > 0) - Number(a.unread > 0) || b.date.localeCompare(a.date))
  }, [data, clientIds, me.id, me.hide_calories, isTrainer, clientFilter, threadParam])

  const shown = items.filter((i) => i.type === tab)
  const unreadIn = (t: FeedbackTarget) => items.filter((i) => i.type === t).reduce((a, i) => a + i.unread, 0)
  const current = TABS.find((t) => t.id === tab)!
  const trainerId = isTrainer ? me.id : (trainer?.trainer_id ?? null)

  // Clientes con registros en esta pestaña: primero los que tienen mensajes sin leer y luego por nombre.
  const byClient = new Map<string, Item[]>()
  for (const i of shown) byClient.set(i.clientId, [...(byClient.get(i.clientId) ?? []), i])
  const unreadOf = (list: Item[]) => list.reduce((n, i) => n + i.unread, 0)
  const groups = [...byClient.entries()].sort(([idA, a], [idB, b]) => unreadOf(b) - unreadOf(a) || nameOf(idA).localeCompare(nameOf(idB), 'es'))

  return (
    <>
      <PageHeader
        title="Feedback"
        subtitle={isTrainer ? 'Comenta con tus clientes sus entrenamientos, comidas y medidas.' : 'Comenta con tu entrenador/a tus entrenamientos, comidas y medidas.'}
        actions={
          isTrainer && (
            <Select aria-label="Filtrar por cliente" value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} className="w-56">
              <option value={ALL}>Todos los clientes</option>
              {clients?.map((c) => (
                <option key={c.client_id} value={c.client_id}>
                  {c.client.full_name || 'Sin nombre'}
                </option>
              ))}
            </Select>
          )
        }
      />
      <div className="mb-4">
        <Tabs label="Tipo de registro" value={tab} onChange={setTab} tabs={TABS.map((t) => ({ id: t.id, label: unreadIn(t.id) ? `${t.label} (${unreadIn(t.id)})` : t.label }))} />
        {current.hint && <p className="mt-2 text-sm text-muted">{current.hint}</p>}
      </div>
      {isLoading ? (
        <Spinner />
      ) : error ? (
        <ErrorState error={friendlyError(error)} onRetry={() => refetch()} />
      ) : !shown.length ? (
        <Card>
          <EmptyState icon={<MessageSquare className="size-6" />} title="Nada que comentar todavía" description={current.empty} />
        </Card>
      ) : isTrainer ? (
        <div className="flex flex-col gap-4">
          {groups.map(([clientId, list]) => (
            <ClientGroup key={`${tab}-${clientId}-${clientFilter}`} name={nameOf(clientId)} items={list} trainerId={trainerId} nameOf={nameOf} defaultOpen={tab !== 'session' && clientFilter !== ALL} openId={threadParam} />
          ))}
        </div>
      ) : (
        <Card as="div">
          <ItemList key={tab} items={shown} trainerId={trainerId} nameOf={nameOf} defaultOpen={tab !== 'session'} />
        </Card>
      )}
    </>
  )
}
