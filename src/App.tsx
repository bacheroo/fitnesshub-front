import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { AppShell } from '@/components/layout/AppShell'
import { Spinner } from '@/components/ui'

const Login = lazy(() => import('@/pages/auth/Login'))
const Register = lazy(() => import('@/pages/auth/Register'))
const ForgotPassword = lazy(() => import('@/pages/auth/ForgotPassword'))
const ResetPassword = lazy(() => import('@/pages/auth/ResetPassword'))
const Legal = lazy(() => import('@/pages/auth/Legal'))

const Onboarding = lazy(() => import('@/pages/common/Onboarding'))
const ProfilePage = lazy(() => import('@/pages/common/Profile'))
const SettingsPage = lazy(() => import('@/pages/common/Settings'))
const ExerciseDetail = lazy(() => import('@/pages/common/ExerciseDetail'))
const RecipeDetail = lazy(() => import('@/pages/common/RecipeDetail'))
const NotFound = lazy(() => import('@/pages/common/NotFound'))

const TrainerDashboard = lazy(() => import('@/pages/trainer/Dashboard'))
const ClientList = lazy(() => import('@/pages/trainer/ClientList'))
const ClientDetail = lazy(() => import('@/pages/trainer/ClientDetail'))
const RoutineList = lazy(() => import('@/pages/trainer/RoutineList'))
const RoutineEditor = lazy(() => import('@/pages/trainer/RoutineEditor'))
const ExerciseLibrary = lazy(() => import('@/pages/trainer/ExerciseLibrary'))
const PlanList = lazy(() => import('@/pages/trainer/PlanList'))
const PlanEditor = lazy(() => import('@/pages/trainer/PlanEditor'))
const RecipeLibrary = lazy(() => import('@/pages/trainer/RecipeLibrary'))

const ClientDashboard = lazy(() => import('@/pages/client/Dashboard'))
const MyRoutines = lazy(() => import('@/pages/client/MyRoutines'))
const RoutineView = lazy(() => import('@/pages/client/RoutineView'))
const WorkoutLogger = lazy(() => import('@/pages/client/WorkoutLogger'))
const MyNutrition = lazy(() => import('@/pages/client/MyNutrition'))
const Measurements = lazy(() => import('@/pages/client/Measurements'))
const Habits = lazy(() => import('@/pages/client/Habits'))
const HistoryPage = lazy(() => import('@/pages/client/History'))
const FeedbackPage = lazy(() => import('@/pages/common/Feedback'))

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

/** Requiere sesión y perfil; fuerza el onboarding la primera vez. */
function Protected({ children, allowIncomplete = false }: { children: ReactNode; allowIncomplete?: boolean }) {
  const { session, profile, loading, recovery } = useAuth()
  const location = useLocation()
  if (loading) return <FullScreenLoader />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (recovery) return <Navigate to="/restablecer" replace />
  if (!profile) return <FullScreenLoader />
  if (!profile.onboarding_completed && !allowIncomplete) return <Navigate to="/bienvenida" replace />
  return <>{children}</>
}

/** Rutas de la aplicación según el rol. */
function AppRoutes() {
  const { profile } = useAuth()
  if (profile?.role === 'trainer') {
    return (
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<TrainerDashboard />} />
          <Route path="clientes" element={<ClientList />} />
          <Route path="clientes/:clientId" element={<ClientDetail />} />
          <Route path="rutinas" element={<RoutineList />} />
          <Route path="rutinas/nueva" element={<RoutineEditor />} />
          <Route path="rutinas/:routineId" element={<RoutineEditor />} />
          <Route path="ejercicios" element={<ExerciseLibrary />} />
          <Route path="ejercicios/:exerciseId" element={<ExerciseDetail />} />
          <Route path="nutricion" element={<PlanList />} />
          <Route path="nutricion/nuevo" element={<PlanEditor />} />
          <Route path="nutricion/:planId" element={<PlanEditor />} />
          <Route path="recetas" element={<RecipeLibrary />} />
          <Route path="recetas/:recipeId" element={<RecipeDetail />} />
          <Route path="feedback" element={<FeedbackPage />} />
          <Route path="perfil" element={<ProfilePage />} />
          <Route path="configuracion" element={<SettingsPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    )
  }
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<ClientDashboard />} />
        <Route path="entrenar" element={<MyRoutines />} />
        <Route path="entrenar/:assignmentId" element={<RoutineView />} />
        <Route path="entrenar/:assignmentId/sesion/:dayId" element={<WorkoutLogger />} />
        <Route path="ejercicios/:exerciseId" element={<ExerciseDetail />} />
        <Route path="nutricion" element={<MyNutrition />} />
        <Route path="recetas/:recipeId" element={<RecipeDetail />} />
        <Route path="medidas" element={<Measurements />} />
        <Route path="habitos" element={<Habits />} />
        <Route path="historial" element={<HistoryPage />} />
        <Route path="feedback" element={<FeedbackPage />} />
        <Route path="perfil" element={<ProfilePage />} />
        <Route path="configuracion" element={<SettingsPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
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
        <Route
          path="/bienvenida"
          element={
            <Protected allowIncomplete>
              <Onboarding />
            </Protected>
          }
        />
        <Route
          path="/*"
          element={
            <Protected>
              <AppRoutes />
            </Protected>
          }
        />
      </Routes>
    </Suspense>
  )
}
