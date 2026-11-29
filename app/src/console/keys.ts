import type { HostAction } from '../contract'

/** Keys the shell owns. Game actions may never steal these. */
export const ADVANCE = new Set([' ', 'enter', 'arrowright', 'pagedown', 'mediatracknext'])
export const BACK = new Set(['arrowleft', 'pageup', 'backspace', 'mediatrackprevious'])

/** Normalise a KeyboardEvent to the same string format actions declare in `keys`. */
export function combo(e: KeyboardEvent): string {
  let k = e.key.toLowerCase()
  if (e.code.startsWith('Digit')) k = e.code.slice(5)       // shift+1 => '1', not '!'
  if (k === 'spacebar') k = ' '
  const mods = (e.ctrlKey || e.metaKey ? 'ctrl+' : '') + (e.altKey ? 'alt+' : '') + (e.shiftKey && (k.length > 1 || /\d|[a-z]/.test(k)) ? 'shift+' : '')
  return mods + k
}

export function matchAction(actions: HostAction[], c: string): HostAction | undefined {
  if (ADVANCE.has(c) || BACK.has(c)) return undefined
  return actions.find((a) => !a.disabled && a.keys.includes(c))
}

export const prettyKey = (k: string) => ({ ' ': 'Space', enter: '⏎', arrowright: '→', arrowleft: '←', arrowup: '↑', arrowdown: '↓', pagedown: 'PgDn', pageup: 'PgUp', backspace: '⌫', escape: 'Esc', tab: 'Tab' } as Record<string, string>)[k] ?? k.replace('shift+', '⇧').toUpperCase()

export const HELP: { keys: string[]; what: string }[] = [
  { keys: ['space', '→', 'PgDn'], what: 'Next step (clicker "next")' },
  { keys: ['←', 'PgUp', '⌫'], what: 'Undo / back (clicker "prev")' },
  { keys: ['['], what: 'Previous game' },
  { keys: [']'], what: 'Skip to next game' },
  { keys: ['Home', 'End'], what: 'First / last game' },
  { keys: ['1', '2'], what: 'Team actions in a game (see buttons)' },
  { keys: ['='], what: 'Score pad: 1-9 = +1 family, ⇧ = −1, Z undo' },
  { keys: ['⇧F'], what: 'Families & teams (game-day roster)' },
  { keys: ['Q', 'W'], what: '+1 team WIN Reindeer / Leopards (⇧ = remove one)' },
  { keys: ['G'], what: 'Prize! remember a winner’s name' },
  { keys: ['V'], what: 'Play the YouTube clip (trivia)' },
  { keys: ['Tab', 'S'], what: 'Big scoreboard on projector' },
  { keys: ['B', '.'], what: 'Black out projector (clicker "blank")' },
  { keys: ['T', '⇧T'], what: 'Timer start/stop · reset' },
  { keys: ['R'], what: 'Random music stop (private cue)' },
  { keys: ['P', 'C'], what: 'Present full-screen / back to console' },
  { keys: ['H'], what: 'Host peek: script + buttons over the stage (auto-hides)' },
  { keys: ['O'], what: 'Open projector window' },
  { keys: ['F'], what: 'Browser fullscreen' },
  { keys: ['M'], what: 'Mute sound effects' },
  { keys: ['Ctrl+K', '/'], what: 'Command palette: jump anywhere' },
  { keys: ['?'], what: 'This help' },
  { keys: ['Esc'], what: 'Close overlays (never leaves present mode)' },
]
