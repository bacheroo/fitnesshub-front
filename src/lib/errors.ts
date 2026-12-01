// Traduce errores técnicos a mensajes claros, sin exponer detalles internos (RF-18).

interface MaybeError {
  message?: string
  code?: string
  status?: number
  name?: string
}

const KNOWN: Record<string, string> = {
  invalid_code: 'El código no es válido, ya se ha usado o ha caducado.',
  already_linked: 'Ya tienes un entrenador vinculado. Desvincúlate antes de usar otro código.',
  only_clients: 'Solo las cuentas de cliente pueden usar códigos de invitación.',
  not_authenticated: 'Tu sesión ha caducado. Vuelve a iniciar sesión.',
  'Invalid login credentials': 'Correo o contraseña incorrectos.',
  'Email not confirmed': 'Confirma tu correo antes de iniciar sesión. Revisa tu bandeja de entrada.',
  'User already registered': 'Ya existe una cuenta con ese correo.',
  'New password should be different': 'La nueva contraseña debe ser distinta de la anterior.',
}

// Códigos de error de Supabase Auth (AuthApiError.code).
const AUTH_CODES: Record<string, string> = {
  email_address_invalid:
    'No podemos enviar el correo de confirmación a esa dirección. Usa un correo real al que tengas acceso.',
  email_address_not_authorized:
    'Ahora mismo solo se pueden registrar direcciones autorizadas. Contacta con el administrador de la plataforma.',
  over_email_send_rate_limit:
    'Se han enviado demasiados correos en poco tiempo. Espera unos minutos e inténtalo de nuevo.',
  over_request_rate_limit: 'Has hecho demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
  user_already_exists: 'Ya existe una cuenta con ese correo.',
  email_exists: 'Ya existe una cuenta con ese correo.',
  weak_password: 'La contraseña no cumple los requisitos mínimos de seguridad.',
  invalid_credentials: 'Correo o contraseña incorrectos.',
  email_not_confirmed: 'Confirma tu correo antes de iniciar sesión. Revisa tu bandeja de entrada.',
  same_password: 'La nueva contraseña debe ser distinta de la anterior.',
  signup_disabled: 'El registro de nuevas cuentas está desactivado temporalmente.',
  session_expired: 'Tu sesión ha caducado. Vuelve a iniciar sesión.',
  otp_expired: 'El enlace ha caducado. Solicita uno nuevo.',
}

export function friendlyError(err: unknown): string {
  if (!err) return 'Ha ocurrido un error inesperado.'
  const e = err as MaybeError
  const msg = e.message ?? String(err)

  if (e.code && AUTH_CODES[e.code]) return AUTH_CODES[e.code]

  for (const [key, text] of Object.entries(KNOWN)) {
    if (msg.includes(key)) return text
  }
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return 'No hay conexión con el servidor. Comprueba tu conexión a internet e inténtalo de nuevo.'
  }
  if (/rate limit|too many/i.test(msg) || e.status === 429) {
    return 'Has hecho demasiados intentos. Espera unos minutos e inténtalo de nuevo.'
  }
  if (/password/i.test(msg) && /(characters|short|weak)/i.test(msg)) {
    return 'La contraseña no cumple los requisitos mínimos de seguridad.'
  }
  switch (e.code) {
    case '42501':
    case 'PGRST301':
      return 'No tienes permiso para realizar esta acción.'
    case '23505':
      return 'Ese registro ya existe.'
    case '23503':
      return 'No se puede completar: el elemento está en uso o ya no existe.'
    case '23514':
    case '22P02':
    case '22003':
      return 'Algún dato no es válido. Revisa los valores introducidos.'
    case 'PGRST116':
      return 'No se ha encontrado el elemento solicitado.'
  }
  if (import.meta.env.DEV) console.error(err)
  return 'Ha ocurrido un error inesperado. Inténtalo de nuevo.'
}

/** Lanza el error de Supabase si existe; si no, devuelve los datos. */
export function unwrap<T>(res: { data: T | null; error: unknown }): T {
  if (res.error) throw res.error
  return res.data as T
}
