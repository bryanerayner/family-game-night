import { describe, expect, it } from 'vitest'
import type { HostAction } from '../contract'
import { ADVANCE, BACK, combo, matchAction } from './keys'

const ev = (key: string, o: Partial<KeyboardEvent> = {}) => ({ key, code: /^\d$/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...o }) as KeyboardEvent

describe('combo', () => {
  it('lowercases letters', () => expect(combo(ev('Y'))).toBe('y'))
  it('shift+digit is shift+1, not "!"', () => expect(combo(ev('!', { code: 'Digit1', shiftKey: true }))).toBe('shift+1'))
  it('ctrl+k', () => expect(combo(ev('k', { ctrlKey: true }))).toBe('ctrl+k'))
  it('cmd+k maps to ctrl+k for Mac hosts', () => expect(combo(ev('k', { metaKey: true }))).toBe('ctrl+k'))
  it('space', () => expect(combo(ev(' ', { code: 'Space' }))).toBe(' '))
  it('shift+T', () => expect(combo(ev('T', { shiftKey: true }))).toBe('shift+t'))
})

describe('clicker keys are reserved by the shell', () => {
  const acts: HostAction[] = [
    { id: 'steal', label: 'steals space', keys: [' '] },
    { id: 'bad', label: 'steals back', keys: ['arrowleft'] },
    { id: 'ok', label: 'ok', keys: ['y'] },
    { id: 'off', label: 'disabled', keys: ['n'], disabled: true },
  ]
  it('advance/back keys never match a game action', () => {
    for (const k of [...ADVANCE, ...BACK]) expect(matchAction(acts, k)).toBeUndefined()
  })
  it('normal keys match', () => expect(matchAction(acts, 'y')?.id).toBe('ok'))
  it('disabled actions are ignored', () => expect(matchAction(acts, 'n')).toBeUndefined())
})

describe('PowerPoint-style clickers', () => {
  it('next = PgDn/→/space/enter, back = PgUp/←/backspace', () => {
    for (const k of ['pagedown', 'arrowright', ' ', 'enter']) expect(ADVANCE.has(k)).toBe(true)
    for (const k of ['pageup', 'arrowleft', 'backspace']) expect(BACK.has(k)).toBe(true)
  })
})
