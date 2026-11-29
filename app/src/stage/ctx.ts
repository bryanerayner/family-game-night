import { createContext, useContext } from 'react'
import type { Snapshot, Team } from '../contract'

export const SnapCtx = createContext<Snapshot | null>(null)
export const useSnap = () => useContext(SnapCtx)!

export function useTeam(id?: string): Team {
  const snap = useSnap()
  return snap.show.teams.find((t) => t.id === id) ?? { id: id ?? '?', name: id ?? '?', emoji: '🎄', color: '#888' }
}
export const teamStyle = (t: Team) => ({ ['--t' as string]: t.color }) as React.CSSProperties

/** False in a muted preview (projector popout is the audible one). Gates video + sound. */
export const AudibleCtx = createContext(true)
/** Stage chips are clickable: they press the same key the host would (no-op on a passive projector). */
export const PressCtx = createContext<((key: string) => boolean) | null>(null)
export const usePress = () => useContext(PressCtx)
export const useAudible = () => useContext(AudibleCtx)
