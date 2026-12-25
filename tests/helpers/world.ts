import { GOTA } from '../../src/content/maps/gota'
import { STARTER_BODY } from '../../src/core/body'
import { step } from '../../src/core/step'
import type { GameEvent, Intent, MapDef, PlayerState, World } from '../../src/core/types'
import { createWorld } from '../../src/core/world'

export const IDLE: Intent = { dir: { x: 0, y: 0 }, ability: false }
export const EAST: Intent = { dir: { x: 1, y: 0 }, ability: false }

/** Gota sem fartura nem criaturas, para testar uma regra de cada vez. */
export const EMPTY: MapDef = { ...GOTA, abundances: [] }

export function newWorld(over: Partial<PlayerState> = {}, map: MapDef = EMPTY, seed = 1): World {
  return createWorld(map, { body: STARTER_BODY, level: 1, growth: 0, dnaEarned: 0, ...over }, seed)
}

export function run(world: World, seconds: number, intent: Intent | ((w: World) => Intent) = IDLE) {
  const events: GameEvent[] = []
  for (let i = 0; i < Math.round(seconds * 60); i++)
    events.push(...step(world, typeof intent === 'function' ? intent(world) : intent))
  return events
}
