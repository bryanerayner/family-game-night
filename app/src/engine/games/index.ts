import type { GameModule } from '../types'
import { awards } from './awards'
import { ceremony } from './ceremony'
import { contest } from './contest'
import { elimination } from './elimination'
import { quiz } from './quiz'
import { race } from './race'
import { remember } from './remember'
import { board, cards, hero, steps, teams } from './slides'

/** Every game type a show file may use. Adding a type = add a module here + a schema in ../schema.ts. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GAMES: Record<string, GameModule<any, any>> = { ceremony, hero, steps, cards, teams, board, awards, quiz, contest, elimination, race, remember }
