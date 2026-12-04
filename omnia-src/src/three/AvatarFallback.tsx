/** Замена 3D-сцены для устройств без WebGL: тот же силуэт из света, но в SVG */
export function AvatarFallback({ className }: { className?: string }) {
  return (
    <div className={className + ' grid place-items-center'}>
      <div className="text-center">
        <svg viewBox="0 0 120 300" className="mx-auto h-[60vh] max-h-[520px] drop-shadow-[0_0_18px_rgba(139,92,255,.7)]">
          <defs>
            <linearGradient id="fb" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#22d3ee" />
              <stop offset="1" stopColor="#8b5cff" />
            </linearGradient>
          </defs>
          <g fill="none" stroke="url(#fb)" strokeWidth="1.4">
            <ellipse cx="60" cy="28" rx="15" ry="19" />
            <path d="M53 46v8M67 46v8M53 54c-12 2-24 5-28 10-4 6-6 30-8 60-1 12 0 30 2 38M67 54c12 2 24 5 28 10 4 6 6 30 8 60 1 12 0 30-2 38M38 70c2 30 4 52 6 70 1 10-2 20-2 30l4 120h12l4-110M82 70c-2 30-4 52-6 70-1 10 2 20 2 30l-4 120H62l-4-110" />
          </g>
        </svg>
        <p className="mt-4 text-sm text-mute">3D недоступно на этом устройстве — показан упрощённый образ</p>
      </div>
    </div>
  )
}
