// Tipos de las filas de la base de datos (ver supabase/migrations).

export type Role = 'trainer' | 'client'
export type MealType = 'breakfast' | 'lunch' | 'snack' | 'dinner'

export interface Profile {
  id: string
  role: Role
  full_name: string
  birth_year: number | null
  height_cm: number | null
  bio: string | null
  hide_calories: boolean
  onboarding_completed: boolean
  health_consent_at: string | null
  created_at: string
  updated_at: string
}

export interface TrainerClient {
  id: string
  trainer_id: string
  client_id: string
  status: 'active' | 'ended'
  started_at: string
  ended_at: string | null
}

export interface InviteCode {
  code: string
  trainer_id: string
  created_at: string
  expires_at: string
  used_by: string | null
  used_at: string | null
}

export type Sex = 'female' | 'male'

export interface ClientIntake {
  client_id: string
  /** Sexo para el cálculo nutricional; null = prefiere no indicarlo */
  sex: Sex | null
  goal: string
  goal_details: string | null
  experience: string
  days_per_week: number | null
  minutes_per_session: number | null
  equipment_access: string | null
  injuries: string | null
  food_preferences: string | null
  allergies: string | null
  updated_at: string
}

export interface Exercise {
  id: string
  owner_id: string | null
  name: string
  primary_muscle: string
  secondary_muscles: string[]
  equipment: string
  instructions: string[]
  image_url: string | null
  video_url: string | null
  created_at: string
}

export interface Routine {
  id: string
  trainer_id: string
  /** null = plantilla (no se asigna, se duplica para un cliente) */
  client_id: string | null
  name: string
  description: string | null
  /** Duración del mesociclo en semanas (1 = la misma rutina todas las semanas) */
  weeks: number
  created_at: string
  updated_at: string
}

/** Día de entrenamiento del mesociclo (Día A, Día B…), con su día de la semana. */
export interface RoutineDay {
  id: string
  routine_id: string
  position: number
  name: string
  /** 1 = lunes … 7 = domingo; null = sin día fijo */
  weekday: number | null
  created_at: string
}

/** Objetivo de un ejercicio en una semana concreta del mesociclo. */
export interface WeekTarget {
  sets: number
  reps_min?: number | null
  reps_max?: number | null
  weight_kg?: number | null
  /** Repeticiones en reserva */
  rir?: number | null
}

export interface RoutineExercise {
  id: string
  routine_id: string
  day_id: string
  exercise_id: string
  position: number
  rest_seconds: number | null
  notes: string | null
  /** Un objetivo por semana: week_targets[0] = semana 1 */
  week_targets: WeekTarget[]
}

export interface RoutineExerciseWithExercise extends RoutineExercise {
  exercise: Exercise
}

export interface RoutineAssignment {
  id: string
  routine_id: string
  trainer_id: string
  client_id: string
  days_of_week: number[]
  start_date: string
  end_date: string | null
  created_at: string
}

/** Día de una semana que el entrenador ha saltado. */
export interface RoutineDaySkip {
  id: string
  day_id: string
  week: number
  created_at: string
}

/** Lo justo de una sesión para saber qué día y semana del mesociclo completa. */
export interface RoutineSessionRef {
  id: string
  day_id: string | null
  week: number | null
  performed_on: string
}

export interface WorkoutSession {
  id: string
  client_id: string
  routine_id: string | null
  day_id: string | null
  /** Semana del mesociclo en que se hizo la sesión */
  week: number | null
  routine_name: string
  performed_on: string
  duration_minutes: number | null
  perceived_effort: number | null
  notes: string | null
  created_at: string
}

export interface SessionSet {
  id: string
  session_id: string
  exercise_id: string | null
  exercise_name: string
  set_number: number
  reps: number | null
  weight_kg: number | null
  /** Repeticiones en reserva anotadas por el cliente (nulo en series antiguas) */
  rir: number | null
}

export interface Ingredient {
  name: string
  /** Cantidad tal y como se escribe en la receta: «60 g», «1 unidad», «al gusto»… */
  quantity: string
  /** Peso o volumen de esa cantidad, para las que se miden por piezas (opcional) */
  amount?: number | null
  unit?: 'g' | 'ml' | null
}

export interface Recipe {
  id: string
  owner_id: string | null
  name: string
  description: string | null
  meal_type: MealType | 'any'
  servings: number
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  ingredients: Ingredient[]
  steps: string[]
  prep_minutes: number | null
  created_at: string
}

export interface NutritionPlan {
  id: string
  trainer_id: string
  /** null = plantilla (no se asigna, se duplica para un cliente) */
  client_id: string | null
  name: string
  description: string | null
  kcal_target: number | null
  protein_target_g: number | null
  carbs_target_g: number | null
  fat_target_g: number | null
  /** Reparto del objetivo diario por comida (suman 100) */
  breakfast_pct: number
  lunch_pct: number
  snack_pct: number
  dinner_pct: number
  created_at: string
  updated_at: string
}

export interface NutritionPlanMeal {
  id: string
  plan_id: string
  meal_type: MealType
  position: number
  recipe_id: string
  servings: number
  notes: string | null
}

export interface NutritionPlanMealWithRecipe extends NutritionPlanMeal {
  recipe: Recipe
}

export interface NutritionAssignment {
  id: string
  plan_id: string
  trainer_id: string
  client_id: string
  start_date: string
  end_date: string | null
  created_at: string
}

export interface MealLog {
  id: string
  client_id: string
  logged_on: string
  meal_type: MealType
  recipe_id: string | null
  description: string
  servings: number
  kcal: number | null
  protein_g: number | null
  carbs_g: number | null
  fat_g: number | null
  /** true = opción del plan elegida para esa comida y día */
  plan_choice: boolean
  created_at: string
}

export interface BodyMeasurement {
  id: string
  client_id: string
  measured_on: string
  weight_kg: number | null
  waist_cm: number | null
  hip_cm: number | null
  arm_right_cm: number | null
  arm_left_cm: number | null
  thigh_right_cm: number | null
  thigh_left_cm: number | null
  notes: string | null
  created_at: string
}

export interface Habit {
  id: string
  trainer_id: string
  client_id: string
  title: string
  description: string | null
  target_per_week: number
  active: boolean
  created_at: string
}

export interface HabitLog {
  id: string
  habit_id: string
  client_id: string
  logged_on: string
}

export interface TrainerNote {
  id: string
  trainer_id: string
  client_id: string
  content: string
  created_at: string
}

/** session: un hilo por sesión. nutrition y body: un único hilo por cliente (target_id = cliente). */
export type FeedbackTarget = 'session' | 'nutrition' | 'body'

export interface FeedbackComment {
  id: string
  trainer_id: string
  client_id: string
  target_type: FeedbackTarget
  target_id: string
  /** Quién lo escribe: el entrenador o el cliente */
  author_id: string
  content: string
  /** Cuándo lo leyó la otra persona */
  read_at: string | null
  created_at: string
}
