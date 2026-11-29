// Tiny WebAudio synth: no asset files, works offline in a church basement.
let ctx: AudioContext | null = null
let muted = false

export function setMuted(m: boolean) { muted = m }
export function isMuted() { return muted }

function ac(): AudioContext | null {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch { return null }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.18, slideTo?: number) {
  const c = ac(); if (!c) return
  const t0 = c.currentTime + start
  const o = c.createOscillator(); const g = c.createGain()
  o.type = type; o.frequency.setValueAtTime(freq, t0)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.05)
}

const SOUNDS: Record<string, () => void> = {
  ding: () => { tone(880, 0, 0.25, 'triangle'); tone(1320, 0.12, 0.45, 'triangle') },
  buzz: () => { tone(140, 0, 0.5, 'sawtooth', 0.22); tone(145, 0, 0.5, 'square', 0.1) },
  wrong: () => { tone(300, 0, 0.5, 'sawtooth', 0.2, 90) },
  pop: () => tone(520, 0, 0.12, 'sine', 0.2, 900),
  tick: () => tone(1200, 0, 0.04, 'square', 0.06),
  whoosh: () => tone(200, 0, 0.35, 'sine', 0.12, 1400),
  horn: () => { tone(220, 0, 0.7, 'sawtooth', 0.2); tone(277, 0, 0.7, 'sawtooth', 0.15) },
  siren: () => { for (let i = 0; i < 4; i++) tone(i % 2 ? 600 : 900, i * 0.18, 0.18, 'square', 0.1) },
  win: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.5, 'triangle', 0.2)) },
  drumroll: () => { for (let i = 0; i < 15; i++) tone(95 + (i % 2) * 12, i * 0.068, 0.07, 'triangle', 0.1 + i * 0.008) },
  drumrollLong: () => { for (let i = 0; i < 36; i++) tone(95 + (i % 2) * 12, i * 0.068, 0.07, 'triangle', 0.08 + i * 0.006) },
  jingle: () => { [659, 659, 659, 659, 659, 659, 659, 784, 523, 587, 659].forEach((f, i) => tone(f, i * 0.16, 0.2, 'triangle', 0.15)) },
}

export function playSfx(name: string) {
  if (muted) return
  SOUNDS[name]?.()
}
