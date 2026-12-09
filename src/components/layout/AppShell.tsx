import { clsx } from 'clsx'
import {
  BookOpen,
  ClipboardList,
  Dumbbell,
  History,
  Home,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  Ruler,
  Salad,
  Settings,
  User,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useFeedbackUnread } from '@/api/feedback'
import { useAuth, useMe } from '@/auth/AuthProvider'
import { Avatar } from '@/components/ui'
import { Logo } from './Logo'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  mobile?: boolean
}

const TRAINER_NAV: NavItem[] = [
  { to: '/', label: 'Inicio', icon: Home, mobile: true },
  { to: '/clientes', label: 'Clientes', icon: Users, mobile: true },
  { to: '/rutinas', label: 'Rutinas', icon: ClipboardList, mobile: true },
  { to: '/ejercicios', label: 'Ejercicios', icon: Dumbbell },
  { to: '/nutricion', label: 'Nutrición', icon: Salad, mobile: true },
  { to: '/recetas', label: 'Recetas', icon: BookOpen },
  { to: '/feedback', label: 'Feedback', icon: MessageSquare, mobile: true },
]

const CLIENT_NAV: NavItem[] = [
  { to: '/', label: 'Inicio', icon: Home, mobile: true },
  { to: '/entrenar', label: 'Entrenar', icon: Dumbbell, mobile: true },
  { to: '/nutricion', label: 'Nutrición', icon: Salad, mobile: true },
  { to: '/medidas', label: 'Medidas', icon: Ruler, mobile: true },
  { to: '/feedback', label: 'Feedback', icon: MessageSquare, mobile: true },
  { to: '/habitos', label: 'Hábitos', icon: ListChecks },
  { to: '/historial', label: 'Historial', icon: History },
]

const ACCOUNT_NAV: NavItem[] = [
  { to: '/perfil', label: 'Perfil', icon: User },
  { to: '/configuracion', label: 'Configuración', icon: Settings },
]

function UnreadBadge({ count, className }: { count: number; className?: string }) {
  if (!count) return null
  return (
    <span className={clsx('inline-flex min-w-5 items-center justify-center rounded-full bg-accent-500 px-1.5 text-xs font-bold text-white', className)}>
      {count}
      <span className="sr-only"> sin leer</span>
    </span>
  )
}

function SideLink({ item, onNavigate, unread = 0 }: { item: NavItem; onNavigate?: () => void; unread?: number }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      onClick={onNavigate}
      className={({ isActive }) =>
        clsx(
          'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.95rem] font-medium transition-colors',
          isActive ? 'bg-brand-50 text-brand-800' : 'text-ink/80 hover:bg-canvas hover:text-ink',
        )
      }
    >
      <Icon className="size-5" aria-hidden />
      {item.label}
      <UnreadBadge count={unread} className="ml-auto" />
    </NavLink>
  )
}

export function AppShell() {
  const me = useMe()
  const { signOut } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const nav = me.role === 'trainer' ? TRAINER_NAV : CLIENT_NAV

  // Sin tiempo real: el contador se actualiza al navegar y al volver a la pestaña.
  const { data: unread = 0, refetch: refetchUnread } = useFeedbackUnread(me.id)

  useEffect(() => {
    setMenuOpen(false)
    refetchUnread()
  }, [location.pathname, refetchUnread])

  const sidebar = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col">
      <div className="px-5 pt-6 pb-6">
        <Logo />
      </div>
      <nav aria-label="Principal" className="flex flex-1 flex-col gap-1 overflow-y-auto px-3">
        {nav.map((item) => (
          <SideLink key={item.to} item={item} onNavigate={onNavigate} unread={item.to === '/feedback' ? unread : 0} />
        ))}
        <div className="my-3 border-t border-line" />
        {ACCOUNT_NAV.map((item) => (
          <SideLink key={item.to} item={item} onNavigate={onNavigate} />
        ))}
      </nav>
      <div className="flex items-center gap-3 border-t border-line px-4 py-4">
        <Avatar name={me.full_name || 'Usuario'} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{me.full_name || 'Sin nombre'}</p>
          <p className="text-xs text-muted">{me.role === 'trainer' ? 'Entrenador/a' : 'Cliente'}</p>
        </div>
        <button
          type="button"
          onClick={signOut}
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
          className="inline-flex size-9 items-center justify-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
        >
          <LogOut className="size-5" />
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-dvh lg:pl-64">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">
        Saltar al contenido
      </a>

      {/* Escritorio */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-line bg-surface lg:block">{sidebar()}</aside>

      {/* Móvil: cabecera */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface/95 px-4 py-3 backdrop-blur lg:hidden">
        <Logo />
        <button
          type="button"
          aria-label="Abrir menú"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
          className="inline-flex size-10 items-center justify-center rounded-xl hover:bg-canvas"
        >
          <Menu className="size-6" />
        </button>
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-y-0 right-0 w-72 max-w-[85%] bg-surface shadow-xl">
            <button
              type="button"
              aria-label="Cerrar menú"
              onClick={() => setMenuOpen(false)}
              className="absolute top-5 right-3 inline-flex size-9 items-center justify-center rounded-lg hover:bg-canvas"
            >
              <X className="size-5" />
            </button>
            {sidebar(() => setMenuOpen(false))}
          </div>
        </div>
      )}

      <main id="main" className="mx-auto w-full max-w-6xl px-4 pt-6 pb-28 sm:px-6 lg:px-10 lg:pt-10 lg:pb-12">
        <Outlet />
      </main>

      {/* Móvil: barra inferior */}
      <nav
        aria-label="Accesos rápidos"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {nav
          .filter((i) => i.mobile)
          .map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  clsx(
                    'relative flex flex-col items-center gap-0.5 py-2.5 text-[0.7rem] font-semibold',
                    isActive ? 'text-brand-700' : 'text-muted',
                  )
                }
              >
                <Icon className="size-5" aria-hidden />
                {item.to === '/feedback' && <UnreadBadge count={unread} className="absolute top-1 left-1/2 ml-1" />}
                {item.label}
              </NavLink>
            )
          })}
      </nav>
    </div>
  )
}
