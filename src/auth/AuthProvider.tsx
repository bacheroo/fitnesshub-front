import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import type { Profile } from '@/lib/types'

interface AuthState {
  session: Session | null
  profile: Profile | null
  loading: boolean
  /** true cuando el usuario llega desde el enlace de recuperación de contraseña */
  recovery: boolean
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (error) throw error
  return data as Profile | null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [recovery, setRecovery] = useState(false)

  useEffect(() => {
    let active = true

    const load = async (s: Session | null) => {
      setSession(s)
      if (!s) {
        setProfile(null)
        setLoading(false)
        return
      }
      try {
        const p = await fetchProfile(s.user.id)
        if (active) setProfile(p)
      } catch {
        if (active) setProfile(null)
      } finally {
        if (active) setLoading(false)
      }
    }

    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT') {
        queryClient.clear()
        setRecovery(false)
      }
      // Evita llamadas a Supabase dentro del callback (recomendación oficial).
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED' || event === 'INITIAL_SESSION') {
        setTimeout(() => load(s), 0)
      } else {
        setSession(s)
      }
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [queryClient])

  const refreshProfile = useCallback(async () => {
    if (!session) return
    setProfile(await fetchProfile(session.user.id))
  }, [session])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    queryClient.clear()
    setProfile(null)
    setSession(null)
  }, [queryClient])

  const value = useMemo(
    () => ({ session, profile, loading, recovery, refreshProfile, signOut }),
    [session, profile, loading, recovery, refreshProfile, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth fuera de AuthProvider')
  return ctx
}

/** Perfil del usuario autenticado (solo usar dentro de rutas protegidas). */
export function useMe(): Profile {
  const { profile } = useAuth()
  if (!profile) throw new Error('useMe sin perfil')
  return profile
}
