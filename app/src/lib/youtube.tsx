import { useEffect, useRef, useState } from 'react'
import type { VideoClip } from '../contract'

/* Minimal typing for the YouTube IFrame API. */
interface YTPlayer {
  seekTo(s: number, allowSeekAhead: boolean): void
  playVideo(): void
  pauseVideo(): void
  getCurrentTime(): number
  getDuration(): number
  getPlayerState(): number
  destroy(): void
  loadVideoById(o: { videoId: string; startSeconds?: number }): void
  cueVideoById(o: { videoId: string; startSeconds?: number }): void
}
interface YTNamespace { Player: new (el: HTMLElement, o: Record<string, unknown>) => YTPlayer }
declare global { interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void } }

let apiPromise: Promise<YTNamespace> | null = null
function loadApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  apiPromise ??= new Promise<YTNamespace>((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => { prev?.(); if (window.YT) resolve(window.YT) }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'; s.async = true
    s.onerror = () => { apiPromise = null; reject(new Error('offline')) }
    document.head.appendChild(s)
    setTimeout(() => { if (!window.YT?.Player) { apiPromise = null; reject(new Error('timeout')) } }, 12000)
  })
  return apiPromise
}

/** The clip-tuner in the console reads the live player time through this. */
export const ytLive: { player: YTPlayer | null; clipKey?: string; resolvedStop?: number } = { player: null }
export const ytTime = (): number | null => { try { return ytLive.player ? Math.round(ytLive.player.getCurrentTime() * 100) / 100 : null } catch { return null } }

/**
 * Plays clip.start -> clip.stop and pauses EXACTLY there (polled every animation frame),
 * so the room hears the ad up to the missing slogan. mode 'answer' plays stop -> end.
 * `active=false` (a muted preview window) shows the thumbnail only, never sound.
 */
export function YouTubeClip({ clip, active }: { clip: VideoClip; active: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const player = useRef<YTPlayer | null>(null)
  const raf = useRef(0)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [paused, setPaused] = useState(false)

  // create / swap video
  useEffect(() => {
    if (!active || !host.current) return
    let dead = false
    setReady(false); setFailed(false)
    loadApi().then((YT) => {
      if (dead || !host.current) return
      const el = document.createElement('div'); host.current.innerHTML = ''; host.current.appendChild(el)
      player.current = new YT.Player(el, {
        videoId: clip.id, width: '100%', height: '100%',
        playerVars: { controls: 0, rel: 0, modestbranding: 1, playsinline: 1, disablekb: 1, fs: 0, iv_load_policy: 3, start: Math.floor(clip.start), cc_load_policy: 0 },
        events: { onReady: () => { if (dead) return; ytLive.player = player.current; ytLive.clipKey = clip.key; setReady(true) }, onError: () => setFailed(true) },
      })
    }).catch(() => setFailed(true))
    return () => { dead = true; cancelAnimationFrame(raf.current); try { player.current?.destroy() } catch { /* */ } if (ytLive.player === player.current) ytLive.player = null; player.current = null }
  }, [clip.id, active, clip.key, clip.start])

  // play according to mode whenever the host presses play (nonce)
  useEffect(() => {
    const p = player.current
    if (!active || !ready || !p) return
    cancelAnimationFrame(raf.current)
    setPaused(false)
    try {
      if (clip.mode === 'idle') { p.seekTo(clip.start, true); p.pauseVideo(); return }
      // negative stop = seconds before the end (the slogan is almost always last)
      const dur = p.getDuration() || 0
      const stop = clip.stop < 0 ? Math.max(clip.start + 1, dur + clip.stop) : clip.stop
      ytLive.resolvedStop = stop
      const from = clip.mode === 'clip' ? clip.start : stop
      const until = clip.mode === 'clip' ? stop : clip.end
      p.seekTo(from, true); p.playVideo()
      const tick = () => {
        try {
          const t = p.getCurrentTime()
          if (until !== undefined && t >= until - 0.04) { p.pauseVideo(); setPaused(clip.mode === 'clip'); return }
        } catch { return }
        raf.current = requestAnimationFrame(tick)
      }
      raf.current = requestAnimationFrame(tick)
    } catch { /* player not ready */ }
    return () => cancelAnimationFrame(raf.current)
  }, [clip.nonce, clip.mode, ready, active, clip.start, clip.stop, clip.end])

  if (!active || failed) {
    return (
      <div className="yt" data-testid="yt-thumb">
        <img src={`https://i.ytimg.com/vi/${clip.id}/hqdefault.jpg`} alt="" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />
        <span className="badge">{failed ? '📵 clip offline: read it aloud' : '🎬 clip'}</span>
      </div>
    )
  }
  return (
    <div className="yt" data-testid="yt-player">
      <div ref={host} />
      {(!ready || clip.mode === 'idle') && <img className="yt-poster" src={`https://i.ytimg.com/vi/${clip.id}/hqdefault.jpg`} alt="" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />}
      {paused && <div className="paused">🤔 Finish it!</div>}
    </div>
  )
}
