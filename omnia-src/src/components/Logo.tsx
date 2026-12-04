import { useId } from 'react'

/** Знак OMNIA: орбита вокруг ядра */
export function Logo({ className }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 40 40" className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#8b5cff" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="15" fill="none" stroke={`url(#${id})`} strokeWidth="1.6" />
      <ellipse cx="20" cy="20" rx="19" ry="6.5" fill="none" stroke={`url(#${id})`} strokeWidth="1.1" transform="rotate(-28 20 20)" opacity=".8" />
      <circle cx="20" cy="20" r="4.2" fill={`url(#${id})`} />
    </svg>
  )
}
