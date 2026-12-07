import { Field, Input, Select, Textarea } from '@/components/ui'
import { EXPERIENCE, GOALS, SEX_LABELS } from '@/lib/constants'
import type { Sex } from '@/lib/types'

export interface IntakeValues {
  sex: '' | Sex
  goal: string
  goal_details: string
  experience: string
  days_per_week: string
  minutes_per_session: string
  equipment_access: string
  injuries: string
  food_preferences: string
  allergies: string
}

export const emptyIntake: IntakeValues = {
  sex: '',
  goal: 'health',
  goal_details: '',
  experience: 'beginner',
  days_per_week: '3',
  minutes_per_session: '60',
  equipment_access: '',
  injuries: '',
  food_preferences: '',
  allergies: '',
}

export function IntakeForm({ value, onChange }: { value: IntakeValues; onChange: (v: IntakeValues) => void }) {
  const set = (k: keyof IntakeValues) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value })
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Objetivo principal">
        {(p) => (
          <Select {...p} value={value.goal} onChange={set('goal')}>
            {Object.entries(GOALS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Experiencia entrenando">
        {(p) => (
          <Select {...p} value={value.experience} onChange={set('experience')}>
            {Object.entries(EXPERIENCE).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field
        label="Sexo para el cálculo nutricional"
        optional
        className="sm:col-span-2"
        hint="Solo se usa para proponer el reparto inicial de proteínas, hidratos y grasas de tu plan."
      >
        {(p) => (
          <Select {...p} value={value.sex} onChange={set('sex')}>
            <option value="">Prefiero no indicarlo</option>
            {Object.entries(SEX_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Cuéntanos más sobre tu objetivo" optional className="sm:col-span-2">
        {(p) => <Textarea {...p} maxLength={1000} value={value.goal_details} onChange={set('goal_details')} />}
      </Field>
      <Field label="Días disponibles por semana">
        {(p) => (
          <Select {...p} value={value.days_per_week} onChange={set('days_per_week')}>
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <option key={d} value={d}>
                {d} {d === 1 ? 'día' : 'días'}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Minutos por sesión">
        {(p) => (
          <Input {...p} type="number" inputMode="numeric" min={10} max={300} value={value.minutes_per_session} onChange={set('minutes_per_session')} />
        )}
      </Field>
      <Field label="Material o instalaciones disponibles" optional className="sm:col-span-2" hint="Por ejemplo: gimnasio completo, mancuernas en casa…">
        {(p) => <Input {...p} maxLength={500} value={value.equipment_access} onChange={set('equipment_access')} />}
      </Field>
      <Field label="Lesiones o limitaciones" optional className="sm:col-span-2">
        {(p) => <Textarea {...p} maxLength={1000} value={value.injuries} onChange={set('injuries')} />}
      </Field>
      <Field label="Preferencias alimentarias" optional hint="Vegetariana, sin lactosa, horarios…">
        {(p) => <Textarea {...p} rows={2} maxLength={1000} value={value.food_preferences} onChange={set('food_preferences')} />}
      </Field>
      <Field label="Alergias o intolerancias" optional>
        {(p) => <Textarea {...p} rows={2} maxLength={500} value={value.allergies} onChange={set('allergies')} />}
      </Field>
    </div>
  )
}

const n = (s: string) => (s.trim() ? Number(s) : null)
const t = (s: string) => s.trim() || null

export function intakeToRow(clientId: string, v: IntakeValues) {
  return {
    client_id: clientId,
    sex: (v.sex || null) as Sex | null,
    goal: v.goal,
    goal_details: t(v.goal_details),
    experience: v.experience,
    days_per_week: n(v.days_per_week),
    minutes_per_session: n(v.minutes_per_session),
    equipment_access: t(v.equipment_access),
    injuries: t(v.injuries),
    food_preferences: t(v.food_preferences),
    allergies: t(v.allergies),
  }
}

export function rowToIntake(r: ReturnType<typeof intakeToRow> | null | undefined): IntakeValues {
  if (!r) return emptyIntake
  return {
    sex: r.sex ?? '',
    goal: r.goal,
    goal_details: r.goal_details ?? '',
    experience: r.experience,
    days_per_week: r.days_per_week?.toString() ?? '',
    minutes_per_session: r.minutes_per_session?.toString() ?? '',
    equipment_access: r.equipment_access ?? '',
    injuries: r.injuries ?? '',
    food_preferences: r.food_preferences ?? '',
    allergies: r.allergies ?? '',
  }
}
