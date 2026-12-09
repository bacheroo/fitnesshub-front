import { describe, expect, it, vi } from 'vitest'
import { friendlyError, unwrap } from './errors'

describe('friendlyError', () => {
  it('traduce los códigos de Supabase Auth', () => {
    expect(friendlyError({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toBe('Correo o contraseña incorrectos.')
    expect(friendlyError({ code: 'over_email_send_rate_limit' })).toMatch(/demasiados correos/)
    expect(friendlyError({ code: 'weak_password' })).toMatch(/requisitos mínimos/)
  })

  it('traduce los errores propios de las funciones de la base de datos', () => {
    expect(friendlyError(new Error('invalid_code'))).toMatch(/no es válido/)
    expect(friendlyError(new Error('already_linked'))).toMatch(/Ya tienes un entrenador/)
  })

  it('distingue red, permisos y validación', () => {
    const network = friendlyError(new TypeError('Failed to fetch'))
    const permission = friendlyError({ code: '42501', message: 'permission denied for table routines' })
    const validation = friendlyError({ code: '23514', message: 'new row violates check constraint' })
    expect(network).toMatch(/conexión/)
    expect(permission).toMatch(/permiso/)
    expect(validation).toMatch(/no es válido/)
    expect(new Set([network, permission, validation]).size).toBe(3)
  })

  it('reconoce el límite de peticiones por código HTTP', () => {
    expect(friendlyError({ status: 429, message: 'x' })).toMatch(/demasiados intentos/)
  })

  it('no expone detalles técnicos de errores desconocidos', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const msg = friendlyError({ code: 'XX000', message: 'internal: relation "secret_table" failed at line 42' })
    expect(msg).toBe('Ha ocurrido un error inesperado. Inténtalo de nuevo.')
    expect(msg).not.toMatch(/secret_table/)
    spy.mockRestore()
  })

  it('tiene un mensaje para la ausencia de error', () => {
    expect(friendlyError(null)).toBe('Ha ocurrido un error inesperado.')
  })
})

describe('unwrap', () => {
  it('devuelve los datos o lanza el error', () => {
    expect(unwrap({ data: [1, 2], error: null })).toEqual([1, 2])
    const err = { code: '42501' }
    expect(() => unwrap({ data: null, error: err })).toThrow()
  })
})
