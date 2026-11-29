import library from '../../content/library.json'
import { resolveShow, ShowError, type ResolvedShow } from './schema'

const files = import.meta.glob('../../shows/*.json', { eager: true, import: 'default' }) as Record<string, unknown>

export type Loaded = { ok: true; show: ResolvedShow } | { ok: false; id: string; problems: string[] }

export function showIds(): string[] {
  return Object.values(files).map((f) => (f as { id?: string }).id ?? '?')
}

/** Resolve every bundled show (used by tests + the build validator). */
export function loadAll(): Loaded[] {
  return Object.entries(files).map(([path, raw]) => {
    try { return { ok: true as const, show: resolveShow(raw, library) } }
    catch (e) { return { ok: false as const, id: path, problems: e instanceof ShowError ? e.problems : [String(e)] } }
  })
}

/** The show that opens with no ?show= in the URL. */
export const DEFAULT_SHOW = '2026-christmas'

/** Pick ?show=<id>, else DEFAULT_SHOW, else the first show. Never throws. */
export function loadShow(wanted?: string | null): Loaded {
  const all = loadAll()
  const byId = (id: string) => all.find((l) => l.ok && l.show.id === id)
  const found = (wanted && byId(wanted)) || byId(DEFAULT_SHOW) || all[0]
  return found ?? { ok: false, id: '-', problems: ['No show files found in /shows'] }
}
