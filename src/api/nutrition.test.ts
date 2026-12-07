import { describe, expect, it, vi } from 'vitest'

// Solo se prueban los cálculos: el cliente de Supabase no se necesita.
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { defaultMacros, mealTarget, portionFor, scaled } = await import('./nutrition')

describe('defaultMacros', () => {
  it('reparte las kcal según el sexo (4 kcal/g proteína e hidratos, 9 kcal/g grasa)', () => {
    expect(defaultMacros(2000, 'male')).toEqual({ protein: 150, carbs: 225, fat: 56 })
    expect(defaultMacros(2000, 'female')).toEqual({ protein: 150, carbs: 200, fat: 67 })
  })
})

describe('mealTarget', () => {
  const plan = {
    kcal_target: 2000,
    protein_target_g: 150,
    carbs_target_g: null,
    fat_target_g: 60,
    breakfast_pct: 25,
    lunch_pct: 35,
    snack_pct: 15,
    dinner_pct: 25,
  }

  it('aplica el porcentaje de la comida a cada objetivo diario', () => {
    expect(mealTarget(plan, 'lunch')).toEqual({ pct: 35, kcal: 700, protein: 52.5, carbs: null, fat: 21 })
  })

  it('el reparto por defecto suma el 100 % del día', () => {
    const total = (['breakfast', 'lunch', 'snack', 'dinner'] as const).reduce((a, m) => a + (mealTarget(plan, m).kcal ?? 0), 0)
    expect(total).toBe(2000)
  })
})

describe('portionFor', () => {
  it('ajusta la ración a las kcal de la comida en pasos de 0,05', () => {
    expect(portionFor({ kcal: 400 }, 700)).toBe(1.75)
    expect(portionFor({ kcal: 500 }, 612)).toBe(1.2)
  })

  it('limita la ración entre 0,25 y 20', () => {
    expect(portionFor({ kcal: 500 }, 10)).toBe(0.25)
    expect(portionFor({ kcal: 100 }, 100000)).toBe(20)
  })

  it('sin objetivo o sin kcal en la receta usa una ración', () => {
    expect(portionFor({ kcal: 400 }, null)).toBe(1)
    expect(portionFor({ kcal: 0 }, 700)).toBe(1)
  })
})

describe('scaled', () => {
  it('multiplica kcal y macros por las raciones', () => {
    expect(scaled({ kcal: 400, protein_g: 30, carbs_g: 40, fat_g: 10 }, 1.5)).toEqual({ kcal: 600, protein: 45, carbs: 60, fat: 15 })
  })
})
