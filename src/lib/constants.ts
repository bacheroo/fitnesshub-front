import type { MealType, Sex } from './types'

export const MUSCLES: Record<string, string> = {
  chest: 'Pecho',
  back: 'Espalda',
  shoulders: 'Hombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  forearms: 'Antebrazos',
  abs: 'Abdominales',
  lower_back: 'Lumbares',
  glutes: 'Glúteos',
  quads: 'Cuádriceps',
  hamstrings: 'Isquiotibiales',
  calves: 'Gemelos',
  full_body: 'Cuerpo completo',
}

export const EQUIPMENT: Record<string, string> = {
  barbell: 'Barra',
  dumbbell: 'Mancuernas',
  machine: 'Máquina',
  cable: 'Polea',
  bodyweight: 'Peso corporal',
  kettlebell: 'Kettlebell',
  band: 'Banda elástica',
  other: 'Otro',
}

export const MEAL_TYPES: Record<MealType, string> = {
  breakfast: 'Desayuno',
  lunch: 'Comida',
  snack: 'Merienda / tentempié',
  dinner: 'Cena',
}
export const MEAL_ORDER: MealType[] = ['breakfast', 'lunch', 'snack', 'dinner']

export const RECIPE_MEAL_TYPES: Record<string, string> = { ...MEAL_TYPES, any: 'Cualquier momento' }

export const GOALS: Record<string, string> = {
  health: 'Mejorar la salud general',
  strength: 'Ganar fuerza',
  muscle: 'Ganar masa muscular',
  fat_loss: 'Reducir grasa corporal',
  endurance: 'Mejorar la resistencia',
  mobility: 'Mejorar la movilidad',
  other: 'Otro',
}

export const EXPERIENCE: Record<string, string> = {
  none: 'Nunca he entrenado',
  beginner: 'Principiante (menos de 1 año)',
  intermediate: 'Intermedio (1-3 años)',
  advanced: 'Avanzado (más de 3 años)',
}

export const SEX_LABELS: Record<Sex, string> = { female: 'Mujer', male: 'Hombre' }

/** Reparto por defecto de las kcal en macros (%), editable por el entrenador. */
export const DEFAULT_MACRO_SPLIT: Record<Sex, { protein: number; carbs: number; fat: number }> = {
  male: { protein: 30, carbs: 45, fat: 25 },
  female: { protein: 30, carbs: 40, fat: 30 },
}

export const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
export const WEEKDAYS_LONG = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

export const WEIGHT_FIELD = { key: 'weight_kg', label: 'Peso', unit: 'kg', step: 0.1 } as const

/** Perímetros que el cliente anota una vez por semana. */
export const PERIMETER_FIELDS = [
  { key: 'thigh_right_cm', label: 'Muslo derecho', unit: 'cm', step: 0.5 },
  { key: 'thigh_left_cm', label: 'Muslo izquierdo', unit: 'cm', step: 0.5 },
  { key: 'hip_cm', label: 'Cadera', unit: 'cm', step: 0.5 },
  { key: 'waist_cm', label: 'Cintura', unit: 'cm', step: 0.5 },
  { key: 'arm_right_cm', label: 'Brazo derecho', unit: 'cm', step: 0.5 },
  { key: 'arm_left_cm', label: 'Brazo izquierdo', unit: 'cm', step: 0.5 },
] as const

export const MEASUREMENT_FIELDS = [WEIGHT_FIELD, ...PERIMETER_FIELDS] as const

export type MeasurementKey = (typeof MEASUREMENT_FIELDS)[number]['key']
export type PerimeterKey = (typeof PERIMETER_FIELDS)[number]['key']
