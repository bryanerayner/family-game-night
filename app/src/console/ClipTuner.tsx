import { useEffect, useState } from 'react'
import type { Command, Snapshot } from '../contract'
import { youtubeId } from '../engine/schema'
import { ytLive, ytTime } from '../lib/youtube'

/**
 * Host-only YouTube clip tuner for the current question. Paste a link, play it,
 * and tap "STOP here" right before the slogan. Saved instantly (in this browser).
 */
export function ClipTuner({ snap, d }: { snap: Snapshot; d: (c: Command) => void }) {
  const sc = snap.scene
  const [url, setUrl] = useState('')
  const [t, setT] = useState<number | null>(null)
  useEffect(() => { const iv = setInterval(() => setT(ytTime()), 200); return () => clearInterval(iv) }, [])
  if (sc.type !== 'question' || sc.interstitial) return null
  const key = sc.video?.key ?? `${snap.segments[snap.cursor].id}:${sc.index}`
  const v = sc.video
  const set = (patch: { id?: string; start?: number; stop?: number; end?: number }) => d({ type: 'clip', key, patch })
  const live = ytLive.player && ytLive.clipKey === key
  const now = live ? t : null
  return (
    // Video is off tonight: the tuner stays folded away unless this question actually has a clip.
    <details className="panel clip-tuner" data-testid="clip-tuner" open={!!v}>
      <summary style={{ cursor: 'pointer', fontWeight: 800, opacity: v ? 1 : 0.6 }} data-testid="clip-summary">🎬 {v ? 'YouTube clip for this question' : 'Optional: add a video clip (off tonight)'}</summary>
      <div className="mini">
        <input className="input" placeholder="Paste a YouTube link…" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { const id = youtubeId(url); if (id) { set({ id, start: 0, stop: 8 }); setUrl('') } } }} data-testid="clip-url" />
        <button className="btn" onClick={() => { const id = youtubeId(url); if (id) { set({ id, start: 0, stop: 8 }); setUrl('') } }}>Load</button>
      </div>
      {v ? (
        <>
          {!v.tuned && <div className="t" style={{ marginTop: 8, color: '#ffd45e', fontWeight: 900 }}>⚠️ Not tuned yet: it pauses a few seconds before the end. Press Play, then tap STOP = now right before the slogan.</div>}
          <div className="t" style={{ marginTop: 8 }}>start {v.start.toFixed(2)}s · STOP {v.stop < 0 ? `auto: ${(-v.stop).toFixed(1)}s before the end${live && ytLive.resolvedStop ? ` (= ${ytLive.resolvedStop.toFixed(2)}s)` : ''}` : `${v.stop.toFixed(2)}s`}{v.end ? ` · end ${v.end.toFixed(2)}s` : ''} · now {now === null ? '—' : `${now.toFixed(2)}s`}</div>
          <div className="row">
            <button className="btn" onClick={() => d({ type: 'action', id: 'play' })}>▶ Play clip <span className="kbd">V</span></button>
            <button className="btn" disabled={now === null} onClick={() => now !== null && set({ start: now })}>⏮ START = now</button>
            <button className="btn" disabled={now === null} onClick={() => now !== null && set({ stop: now })} style={{ background: '#5d2a8a' }}>⏸ STOP = now</button>
            <button className="btn" disabled={now === null} onClick={() => now !== null && set({ end: now })}>🏁 END = now</button>
          </div>
          <div className="row">
            <button className="btn" onClick={() => set({ stop: (v.stop < 0 && ytLive.resolvedStop ? ytLive.resolvedStop : v.stop) - 0.25 })}>stop −¼s</button>
            <button className="btn" onClick={() => set({ stop: (v.stop < 0 && ytLive.resolvedStop ? ytLive.resolvedStop : v.stop) + 0.25 })}>stop +¼s</button>
            <button className="btn" onClick={() => set({ start: Math.max(0, v.start - 1) })}>start −1s</button>
            <button className="btn" onClick={() => set({ start: v.start + 1 })}>start +1s</button>
            <button className="btn" onClick={() => d({ type: 'clip', key, patch: null })}>Reset</button>
          </div>
          {!live && <div className="t" style={{ marginTop: 6 }}>Press Play once so the tuner can read the video time{snap.scene.type === 'question' ? ' (it plays where the sound is: this window, or the projector window)' : ''}.</div>}
        </>
      ) : <div className="t" style={{ marginTop: 8 }}>No clip. The question works without one (read it aloud).</div>}
    </details>
  )
}
