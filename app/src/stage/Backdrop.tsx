import { useEffect, useRef } from 'react'

/** Gentle falling snow. ~90 flakes, cheap enough for an old church laptop. */
export function Snow() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current!; const c = cv.getContext('2d')!
    const W = 1920, H = 1080
    const flakes = Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 2 + Math.random() * 6, v: 0.6 + Math.random() * 1.6, d: Math.random() * Math.PI * 2 }))
    let raf = 0
    const tick = () => {
      c.clearRect(0, 0, W, H)
      for (const f of flakes) {
        f.y += f.v; f.d += 0.012; f.x += Math.sin(f.d) * 0.7
        if (f.y > H + 10) { f.y = -10; f.x = Math.random() * W }
        c.globalAlpha = 0.25 + f.r / 12
        c.beginPath(); c.arc(f.x, f.y, f.r, 0, 7); c.fillStyle = '#fff'; c.fill()
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [])
  return <canvas ref={ref} className="snow" width={1920} height={1080} />
}

const COLORS = ['#ff5a5f', '#ffd45e', '#5ec8ff', '#7ee08a', '#ff9bd2']
export function Lights() {
  const n = 28
  const bulbs = Array.from({ length: n }, (_, i) => {
    const x = (i + 0.5) * (1920 / n)
    const y = 30 + Math.sin((i / n) * Math.PI * 6) * 14 + 18
    return { x, y, c: COLORS[i % COLORS.length], d: (i % 7) * 0.33 }
  })
  const path = bulbs.map((b, i) => `${i ? 'L' : 'M'}${b.x},${b.y - 14}`).join(' ')
  return (
    <svg className="lights" viewBox="0 0 1920 90" aria-hidden>
      <path d={path} stroke="#0a0a0a" strokeWidth="4" fill="none" opacity=".7" />
      {bulbs.map((b, i) => (
        <g key={i}>
          <rect x={b.x - 7} y={b.y - 18} width="14" height="12" rx="3" fill="#222" />
          <circle className="bulb" cx={b.x} cy={b.y + 6} r="15" fill={b.c} style={{ animationDelay: `${b.d}s`, filter: `drop-shadow(0 0 14px ${b.c})` }} />
        </g>
      ))}
    </svg>
  )
}
