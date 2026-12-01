import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { Spinner } from '@/components/ui'

const Login = lazy(() => import('@/pages/auth/Login'))
const Register = lazy(() => import('@/pages/auth/Register'))
const ForgotPassword = lazy(() => import('@/pages/auth/ForgotPassword'))
const ResetPassword = lazy(() => import('@/pages/auth/ResetPassword'))
const Legal = lazy(() => import('@/pages/auth/Legal'))
const Home = lazy(() => import('@/pages/Home'))

function FullScreenLoader() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Spinner />
    </div>
  )
}

/** Solo para usuarios sin sesión (login, registro…). */
function PublicOnly({ children }: { children: ReactNode }) {
  const { session, loading, recovery } = useAuth()
  if (loading) return <FullScreenLoader />
  if (session && !recovery) return <Navigate to="/" replace />
  return <>{children}</>
}

/** Requiere sesión iniciada y perfil cargado. */
function Protected({ children }: { children: ReactNode }) {
  const { session, profile, loading, recovery } = useAuth()
  const location = useLocation()
  if (loading) return <FullScreenLoader />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (recovery) return <Navigate to="/restablecer" replace />
  if (!profile) return <FullScreenLoader />
  return <>{children}</>
}

export default function App() {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <Routes>
        <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
        <Route path="/registro" element={<PublicOnly><Register /></PublicOnly>} />
        <Route path="/recuperar" element={<PublicOnly><ForgotPassword /></PublicOnly>} />
        <Route path="/restablecer" element={<ResetPassword />} />
        <Route path="/privacidad" element={<Legal />} />
        {/* El enlace de confirmación del correo lleva aquí; de momento, al inicio. */}
        <Route path="/bienvenida" element={<Navigate to="/" replace />} />
        <Route
          path="/*"
          element={
            <Protected>
              <Home />
            </Protected>
          }
        />
      </Routes>
    </Suspense>
  )
}
