import { clsx } from 'clsx'

/** Marca FitnessHub: una "F" que se une a un nodo (el "hub") entre entrenador y cliente. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={clsx('size-8', className)} aria-hidden>
      <rect width="32" height="32" rx="9" fill="var(--color-brand-700)" />
      <path d="M9.5 22V10.5h9M9.5 16.2h6.5" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="22.5" cy="20.5" r="3.2" fill="var(--color-accent-500)" />
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-2', className)}>
      <LogoMark />
      <span className="text-xl font-extrabold tracking-tight">
        Fitness<span className="text-brand-700">Hub</span>
      </span>
    </span>
  )
}
