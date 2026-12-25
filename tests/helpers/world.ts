import { GOTA } from '../../src/content/maps/gota'
import { STARTER_BODY } from '../../src/core/body'
import { newPlayer } from '../../src/core/items'
import { step } from '../../src/core/step'
import type { BodyPlan, GameEvent, Intent, MapDef, PlayerState, World } from '../../src/core/types'
import { createWorld } from '../../src/core/world'

export const IDLE: Intent = { dir: { x: 0, y: 0 }, ability: false }
export const EAST: Intent = { dir: { x: 1, y: 0 }, ability: false }

/** Só água e ninhos, para testar uma regra de cada vez. */
export const EMPTY: MapDef = { ...GOTA, abundances: [], rocks: [], cysts: [], calm: null, currents: [], boss: null }

/** Come algas e carne: o corpo da etapa 1, para testar regras que não dependem da boca. */
export const OMNI_BODY: BodyPlan = {
  ...STARTER_BODY,
  parts: [{ ...STARTER_BODY.parts[0]!, part: 'tromba' }, ...STARTER_BODY.parts.slice(1)],
}

export function newWorld(over: Partial<PlayerState> = {}, map: MapDef = EMPTY, seed = 1): World {
  return createWorld(map, { ...newPlayer(), body: OMNI_BODY, ...over }, seed)
}

export function run(world: World, seconds: number, intent: Intent | ((w: World) => Intent) = IDLE) {
  const events: GameEvent[] = []
  for (let i = 0; i < Math.round(seconds * 60); i++)
    events.push(...step(world, typeof intent === 'function' ? intent(world) : intent))
  return events
}
