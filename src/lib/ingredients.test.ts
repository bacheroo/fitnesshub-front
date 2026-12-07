import { describe, expect, it } from 'vitest'
import { ingredientAmount, scaleQuantity } from './ingredients'

describe('scaleQuantity', () => {
  it('escala pesos y volúmenes', () => {
    expect(scaleQuantity('60 g', 1.5)).toBe('90 g')
    expect(scaleQuantity('1,5 kg', 2)).toBe('3 kg')
    expect(scaleQuantity('200 ml', 0.5)).toBe('100 ml')
  })

  it('redondea a la unidad por debajo de 20 g y de 5 en 5 por encima', () => {
    expect(scaleQuantity('7 g', 1.37)).toBe('10 g')
    expect(scaleQuantity('100 g', 1.37)).toBe('135 g')
    expect(scaleQuantity('1 g', 0.5)).toBe('0,5 g')
  })

  it('muestra las unidades contables como fracciones y pluraliza', () => {
    expect(scaleQuantity('1/2 unidad', 3)).toBe('1 ½ unidades')
    expect(scaleQuantity('1 unidad', 2)).toBe('2 unidades')
    expect(scaleQuantity('1 1/2 rebanada', 0.5)).toBe('¾ rebanada')
  })

  it('pasa a singular cuando la cantidad baja a una', () => {
    expect(scaleQuantity('2 huevos', 0.5)).toBe('1 huevo')
  })

  it('escala también el peso entre paréntesis', () => {
    expect(scaleQuantity('1 lata (80 g)', 1.5)).toBe('1 ½ latas (120 g)')
  })

  it('no toca los textos sin número ni el factor 1', () => {
    expect(scaleQuantity('al gusto', 2)).toBe('al gusto')
    expect(scaleQuantity('60 g', 1)).toBe('60 g')
    expect(scaleQuantity('', 2)).toBe('')
  })
})

describe('ingredientAmount', () => {
  it('da los gramos exactos y la pieza como aproximación', () => {
    expect(ingredientAmount({ name: 'Plátano', quantity: '1 unidad', amount: 120, unit: 'g' }, 1.25)).toEqual({
      main: '150 g',
      approx: '≈ 1 ¼ unidades',
    })
  })

  it('con la ración original la pieza no lleva «≈»', () => {
    expect(ingredientAmount({ name: 'Plátano', quantity: '1 unidad', amount: 120, unit: 'g' }, 1).approx).toBe('1 unidad')
  })

  it('si la cantidad ya es un peso no añade aproximación', () => {
    expect(ingredientAmount({ name: 'Avena', quantity: '60 g', amount: 60, unit: 'g' }, 1.5)).toEqual({ main: '90 g', approx: null })
  })

  it('sin peso conocido escala el texto de la receta', () => {
    expect(ingredientAmount({ name: 'Huevo', quantity: '2 huevos' }, 1.5)).toEqual({ main: '3 huevos', approx: null })
  })

  it('usa ml cuando la unidad es de volumen', () => {
    expect(ingredientAmount({ name: 'Leche', quantity: '1 vaso', amount: 250, unit: 'ml' }, 2)).toEqual({ main: '500 ml', approx: '≈ 2 vasos' })
  })
})
