export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Política mínima: 8 caracteres, con letras y números. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return 'Debe tener al menos 8 caracteres.'
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Debe combinar letras y números.'
  return null
}
