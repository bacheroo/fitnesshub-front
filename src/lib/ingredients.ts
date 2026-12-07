// Escalado de cantidades de ingredientes escritas como texto libre ("60 g", "1/2 unidad",
// "1 lata (80 g)", "al gusto"…). Si la cantidad no empieza por un número, se deja igual.

import type { Ingredient } from './types'

const MASS_VOLUME = /^(g|gr|kg|mg|ml|cl|dl|l)\b/i
const FRACTIONS: [number, string][] = [
  [0.25, '¼'],
  [0.5, '½'],
  [0.75, '¾'],
]
// Unidades contables que se pluralizan: singular → plural
const COUNT_WORDS: Record<string, string> = {
  unidad: 'unidades',
  rebanada: 'rebanadas',
  cucharada: 'cucharadas',
  cucharadita: 'cucharaditas',
  lata: 'latas',
  diente: 'dientes',
  loncha: 'lonchas',
  taza: 'tazas',
  vaso: 'vasos',
  puñado: 'puñados',
  pieza: 'piezas',
  huevo: 'huevos',
}
const SINGULAR = Object.fromEntries(Object.entries(COUNT_WORDS).map(([s, p]) => [p, s]))

function parseNumber(raw: string): number | null {
  const s = raw.trim().replace(',', '.')
  const mixed = s.match(/^(\d+)\s+(\d+)\/(\d+)$/)
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3])
  const frac = s.match(/^(\d+)\/(\d+)$/)
  if (frac) return Number(frac[2]) ? Number(frac[1]) / Number(frac[2]) : null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

const decimal = (n: number) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 }).format(n)

/** Gramos y mililitros: a la unidad por debajo de 20 y de 5 en 5 por encima. */
function roundMass(n: number): number {
  if (n >= 20) return Math.round(n / 5) * 5
  if (n >= 2) return Math.round(n)
  return Math.round(n * 10) / 10
}

/** Unidades contables: al cuarto más cercano, mostrado como fracción (1 ½, ¾…). */
function formatCount(n: number): string {
  const q = Math.max(0.25, Math.round(n * 4) / 4)
  const whole = Math.floor(q)
  const frac = FRACTIONS.find(([v]) => Math.abs(q - whole - v) < 0.01)?.[1]
  if (!frac) return String(whole)
  return whole ? `${whole} ${frac}` : frac
}

function pluralize(rest: string, amount: number): string {
  const m = rest.match(/^(\p{L}+)(.*)$/u)
  if (!m) return rest
  const [, word, tail] = m
  const lower = word.toLowerCase()
  if (amount > 1 && COUNT_WORDS[lower]) return COUNT_WORDS[lower] + tail
  if (amount <= 1 && SINGULAR[lower]) return SINGULAR[lower] + tail
  return rest
}

/** Escala números entre paréntesis con unidad de peso o volumen: "(80 g)" → "(120 g)". */
function scaleInner(rest: string, factor: number): string {
  return rest.replace(/\((\d+(?:[.,]\d+)?)\s*(g|ml)\)/gi, (_, n: string, unit: string) => {
    const v = parseNumber(n)
    return v == null ? `(${n} ${unit})` : `(${decimal(roundMass(v * factor))} ${unit})`
  })
}

export function scaleQuantity(quantity: string, factor: number): string {
  if (!quantity || factor === 1) return quantity
  const m = quantity.trim().match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)\s*(.*)$/)
  if (!m) return quantity
  const value = parseNumber(m[1])
  if (value == null) return quantity
  const rest = m[2]
  const scaledValue = value * factor
  if (MASS_VOLUME.test(rest)) return `${decimal(roundMass(scaledValue))} ${rest}`.trim()
  const q = Math.max(0.25, Math.round(scaledValue * 4) / 4)
  return `${formatCount(q)} ${pluralize(scaleInner(rest, factor), q)}`.trim()
}

/**
 * Cantidad de un ingrediente para una ración: gramos o ml como valor principal y, si en la receta
 * se mide por piezas, la pieza como aproximación. «1 unidad» de 120 g × 1,25 → 150 g (≈ 1 ¼ unidades).
 */
export function ingredientAmount(ing: Ingredient, factor: number): { main: string; approx: string | null } {
  const quantity = ing.quantity?.trim() ?? ''
  if (ing.amount == null || !(ing.amount > 0)) return { main: scaleQuantity(quantity, factor), approx: null }
  const main = `${decimal(roundMass(ing.amount * factor))} ${ing.unit ?? 'g'}`
  const m = quantity.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)\s*(.*)$/)
  // Si la cantidad escrita ya es un peso o no tiene número, no hace falta aproximación.
  if (!m || MASS_VOLUME.test(m[2])) return { main, approx: null }
  const piece = scaleQuantity(quantity, factor).replace(/\s*\([^)]*\)/g, '').trim()
  return { main, approx: factor === 1 ? piece : `≈ ${piece}` }
}
