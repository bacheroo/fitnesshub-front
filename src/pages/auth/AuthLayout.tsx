import type { ReactNode } from 'react'
import { Activity, ClipboardList, Salad } from 'lucide-react'
import { Logo } from '@/components/layout/Logo'

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden overflow-hidden bg-brand-800 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="absolute -top-24 -right-24 size-96 rounded-full bg-brand-600/40" />
        <div aria-hidden className="absolute -bottom-32 -left-16 size-80 rounded-full bg-accent-500/25" />
        <div className="relative flex items-center gap-2 text-2xl font-extrabold">
          <span className="inline-flex size-9 items-center justify-center rounded-xl bg-white text-brand-800">F</span>
          FitnessHub
        </div>
        <div className="relative max-w-md">
          <h2 className="text-4xl leading-tight font-extrabold">Entrenamiento, nutrición y progreso en un solo lugar.</h2>
          <p className="mt-4 text-brand-100">
            Tu entrenador prepara el plan; tú lo sigues, lo registras y ves tu evolución. Sin hojas de cálculo ni mensajes perdidos.
          </p>
          <ul className="mt-8 space-y-4">
            {[
              { icon: ClipboardList, text: 'Rutinas personalizadas con series, repeticiones y descansos' },
              { icon: Salad, text: 'Planes de comidas con recetas y objetivos diarios' },
              { icon: Activity, text: 'Gráficas de evolución que priorizan tendencias, no cifras sueltas' },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="inline-flex size-9 items-center justify-center rounded-xl bg-white/10">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="text-sm">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-brand-200">© {new Date().getFullYear()} FitnessHub · TFG UOC</p>
      </aside>

      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  )
}
