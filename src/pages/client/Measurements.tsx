import { CalendarPlus, Check, Clock, Ruler, Scale } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useDeleteMeasurement, useMeasurements, useSaveMeasurement, weeklyMeasures } from '@/api/tracking'
import { useMe } from '@/auth/AuthProvider'
import { MeasurementChart, MeasurementList } from '@/components/evolution'
import { Alert, Badge, Button, Card, CardHeader, Field, Input, Modal, PageHeader, Spinner, Textarea } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { MEASUREMENT_FIELDS, PERIMETER_FIELDS, WEIGHT_FIELD, type MeasurementKey } from '@/lib/constants'
import { friendlyError } from '@/lib/errors'
import { formatDate, formatNumber, formatShort, numOrNull, toISODate } from '@/lib/format'
import type { BodyMeasurement } from '@/lib/types'

type FormMode = 'week' | 'full'
type Values = Record<MeasurementKey, string>

const toValues = (m?: BodyMeasurement): Values =>
  Object.fromEntries(MEASUREMENT_FIELDS.map((f) => [f.key, m?.[f.key]?.toString() ?? ''])) as Values

function NumberField({ field, value, onChange }: { field: (typeof MEASUREMENT_FIELDS)[number]; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={`${field.label} (${field.unit})`}>
      {(p) => <Input {...p} type="number" inputMode="decimal" step={field.step} min={0} value={value} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  )
}

/**
 * Formulario del registro de un día. Carga el registro existente de la fecha elegida
 * (solo hay uno por día) y en modo «week» únicamente muestra y guarda los perímetros.
 */
function MeasurementForm({
  mode,
  measurements,
  initialDate,
  minDate,
  onClose,
}: {
  mode: FormMode
  measurements: BodyMeasurement[]
  initialDate: string
  minDate?: string
  onClose: () => void
}) {
  const me = useMe()
  const toast = useToast()
  const save = useSaveMeasurement()
  const del = useDeleteMeasurement()
  const [date, setDate] = useState(initialDate)
  const existing = measurements.find((m) => m.measured_on === date)
  const [values, setValues] = useState<Values>(() => toValues(existing))
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [error, setError] = useState<string | null>(null)
  const fields = mode === 'week' ? PERIMETER_FIELDS : MEASUREMENT_FIELDS

  // Al cambiar de fecha se cargan los datos que ya hubiera ese día.
  const changeDate = (d: string) => {
    const m = measurements.find((x) => x.measured_on === d)
    setDate(d)
    setValues(toValues(m))
    setNotes(m?.notes ?? '')
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const today = toISODate()
    if (!date || date > today) return setError('La fecha no puede ser futura.')
    if (minDate && date < minDate) return setError('Elige un día de esta semana.')
    const parsed = Object.fromEntries(fields.map((f) => [f.key, numOrNull(values[f.key])]))
    const filled = Object.values(parsed).some((v) => v !== null)
    if (mode === 'week' && !filled) return setError('Introduce al menos un perímetro.')
    const payload = { client_id: me.id, measured_on: date, notes: notes.trim() || null, ...parsed }
    // Si en la edición completa se vacía todo, el registro del día se elimina.
    const empty = mode === 'full' && !filled && !payload.notes
    setError(null)
    try {
      if (empty) {
        if (!existing) return setError('Introduce al menos una medida.')
        await del.mutateAsync(existing.id)
        toast.success('Registro eliminado')
      } else {
        await save.mutateAsync({ id: existing?.id, ...payload })
        toast.success(mode === 'week' ? 'Medidas de la semana guardadas' : 'Registro guardado')
      }
      onClose()
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={mode === 'week' ? 'Medidas de la semana' : existing ? 'Editar registro' : 'Registrar otro día'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="measure-form" loading={save.isPending || del.isPending}>
            Guardar
          </Button>
        </>
      }
    >
      <form id="measure-form" onSubmit={onSubmit} className="grid grid-cols-2 gap-4" noValidate>
        {error && (
          <div className="col-span-2">
            <Alert tone="error">{error}</Alert>
          </div>
        )}
        <p className="col-span-2 text-sm text-muted">
          {mode === 'week'
            ? 'Mide siempre en las mismas condiciones: por la mañana, en ayunas y con la cinta métrica sin apretar.'
            : 'Rellena solo lo que tomaras ese día. Si ya había un registro, se actualiza.'}
        </p>
        <Field label="Fecha" className="col-span-2">
          {(p) => <Input {...p} type="date" min={minDate} max={toISODate()} value={date} onChange={(e) => changeDate(e.target.value)} />}
        </Field>
        {fields.map((f) => (
          <NumberField key={f.key} field={f} value={values[f.key]} onChange={(v) => setValues({ ...values, [f.key]: v })} />
        ))}
        <Field label="Notas" optional className="col-span-2">
          {(p) => <Textarea {...p} rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />}
        </Field>
      </form>
    </Modal>
  )
}

/** Peso diario en ayunas: un único valor por día que se sustituye si se vuelve a anotar. */
function TodayWeight({ measurements }: { measurements: BodyMeasurement[] }) {
  const me = useMe()
  const toast = useToast()
  const save = useSaveMeasurement()
  const today = toISODate()
  const todays = measurements.find((m) => m.measured_on === today && m.weight_kg != null)
  const previous = measurements.find((m) => m.measured_on < today && m.weight_kg != null)
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const kg = numOrNull(value)
    if (kg == null || kg < 20 || kg > 400) return setError('Introduce un peso entre 20 y 400 kg.')
    setError(null)
    try {
      await save.mutateAsync({ client_id: me.id, measured_on: today, weight_kg: kg })
      toast.success('Peso de hoy guardado')
      setEditing(false)
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  const diff = todays && previous ? Number(todays.weight_kg) - Number(previous.weight_kg) : null

  return (
    <Card>
      <CardHeader
        title="Peso de hoy"
        subtitle="En ayunas, nada más levantarte"
        action={todays ? <Badge tone="brand"><Check className="size-3" /> Anotado</Badge> : <Badge tone="warn"><Clock className="size-3" /> Pendiente</Badge>}
      />
      <div className="p-5 pt-0">
        {todays && !editing ? (
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-3xl font-extrabold tracking-tight">
                {formatNumber(todays.weight_kg)} <span className="text-base font-semibold text-muted">kg</span>
              </p>
              {diff !== null && previous && (
                <p className="text-sm text-muted">
                  {diff === 0 ? 'Igual que' : `${diff > 0 ? '+' : '−'}${formatNumber(Math.abs(diff), 2)} kg respecto a`} tu último peso ({formatShort(previous.measured_on)})
                </p>
              )}
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setValue(String(todays.weight_kg))
                setEditing(true)
              }}
            >
              Cambiar
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
            {error && <Alert tone="error">{error}</Alert>}
            <div className="flex items-end gap-3">
              <Field label={`${WEIGHT_FIELD.label} (${WEIGHT_FIELD.unit})`} className="flex-1">
                {(p) => (
                  <Input
                    {...p}
                    type="number"
                    inputMode="decimal"
                    step={WEIGHT_FIELD.step}
                    min={20}
                    max={400}
                    placeholder={previous ? String(previous.weight_kg) : undefined}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                  />
                )}
              </Field>
              <Button type="submit" loading={save.isPending}>
                Guardar
              </Button>
              {editing && (
                <Button variant="ghost" onClick={() => setEditing(false)}>
                  Cancelar
                </Button>
              )}
            </div>
          </form>
        )}
      </div>
    </Card>
  )
}

function WeeklyMeasures({ measurements, onOpen }: { measurements: BodyMeasurement[]; onOpen: (date: string, minDate: string) => void }) {
  const { from, to, entry } = weeklyMeasures(measurements)
  return (
    <Card>
      <CardHeader
        title="Medidas de la semana"
        subtitle={`Del ${formatShort(from)} al ${formatShort(to)}`}
        action={entry ? <Badge tone="brand"><Check className="size-3" /> Hechas</Badge> : <Badge tone="warn"><Clock className="size-3" /> Pendientes</Badge>}
      />
      <div className="p-5 pt-0">
        {entry ? (
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {PERIMETER_FIELDS.filter((f) => entry[f.key] != null).map((f) => (
                  <div key={f.key}>
                    <dt className="inline text-muted">{f.label}: </dt>
                    <dd className="inline font-semibold">
                      {formatNumber(entry[f.key])} {f.unit}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-1 text-xs text-muted">Tomadas el {formatDate(entry.measured_on)}</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => onOpen(entry.measured_on, from)}>
              Editar
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">Anota tus perímetros una vez esta semana, el día que mejor te venga.</p>
            <Button onClick={() => onOpen(toISODate(), from)}>
              <Ruler className="size-4" /> Anotar medidas
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}

export default function Measurements() {
  const me = useMe()
  const toast = useToast()
  const { data = [], isLoading } = useMeasurements(me.id)
  const del = useDeleteMeasurement()
  const [form, setForm] = useState<{ mode: FormMode; date: string; minDate?: string } | null>(null)

  return (
    <>
      <PageHeader
        title="Medidas corporales"
        subtitle="Anota tu peso cada mañana en ayunas y tus perímetros una vez por semana."
        actions={
          <Button variant="secondary" onClick={() => setForm({ mode: 'full', date: toISODate() })}>
            <CalendarPlus className="size-4" /> Registrar otro día
          </Button>
        }
      />
      {isLoading ? (
        <Spinner />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid gap-6 md:grid-cols-2">
            <TodayWeight measurements={data} />
            <WeeklyMeasures measurements={data} onOpen={(date, minDate) => setForm({ mode: 'week', date, minDate })} />
          </div>
          <Card>
            <CardHeader title="Evolución" />
            <div className="p-5">
              <MeasurementChart measurements={data} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Historial" subtitle={<span className="inline-flex items-center gap-1"><Scale className="size-3.5" aria-hidden /> Un registro por día</span>} />
            <div className="px-5">
              <MeasurementList
                measurements={data}
                onEdit={(m) => setForm({ mode: 'full', date: m.measured_on })}
                onDelete={(id) => confirm('¿Eliminar este registro?') && del.mutate(id, { onError: (e) => toast.error(e) })}
              />
            </div>
          </Card>
        </div>
      )}
      {form && <MeasurementForm mode={form.mode} measurements={data} initialDate={form.date} minDate={form.minDate} onClose={() => setForm(null)} />}
    </>
  )
}
