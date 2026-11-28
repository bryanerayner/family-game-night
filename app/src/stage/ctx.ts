import { createContext, useContext } from 'react'
import type { Snapshot, Team } from '../contract'

export const SnapCtx = createContext<Snapshot | null>(null)
export const useSnap = () => useContext(SnapCtx)!

export function useTeam(id?: string): Team {
  const snap = useSnap()
  return snap.show.teams.find((t) => t.id === id) ?? { id: id ?? '?', name: id ?? '?', emoji: '🎄', color: '#888' }
}
export const teamStyle = (t: Team) => ({ ['--t' as string]: t.color }) as React.CSSProperties
