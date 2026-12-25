import { BALANCE } from '../content/balance'
import { newBlock } from './abundance'
import { Grid } from './grid'
import { radiusForLevel } from './growth'
import { deriveStats } from './stats'
import type { Creature, CystId, MapDef, NestId, PlayerState, Vec2, World } from './types'

export function makeCreature(
  id: number,
  species: Creature['species'],
  at: Vec2,
  radius: number,
  angle = 0,
): Creature {
  return {
    id,
    species,
    pos: { ...at },
    prev: { ...at },
    vel: { x: 0, y: 0 },
    angle,
    prevAngle: angle,
    radius,
    alive: true,
    chewUntil: 0,
  }
}

export function createWorld(map: MapDef, player: PlayerState, seed: number, nestId?: NestId, taken: readonly CystId[] = []): World {
  const nest = map.nests.find((n) => n.id === nestId) ?? map.nests[0]!
  return {
    map,
    rng: { state: seed },
    tick: 0,
    nextId: 1,
    player: makeCreature(0, 'player', nest.at, radiusForLevel(player.level)),
    state: { ...player },
    stats: deriveStats(player),
    npcs: [],
    mate: null,
    mateReadyAt: 0,
    ability: { readyAt: 0, until: 0 },
    foods: [],
    abundances: map.abundances.map(newBlock),
    cysts: map.cysts.map(({ id }) => ({ id, hits: taken.includes(id) ? BALANCE.cystHits : 0, open: taken.includes(id) })),
    pickups: [],
    bagWarnAt: 0,
    creatureGrid: new Grid(4),
    foodGrid: new Grid(4),
    spawning: true,
    lastNest: nest.id,
    inNest: nest.id,
    respawnAt: 0,
    protectedUntil: 0,
  }
}

/** Muda corpo, peças ou passivas do jogador e recalcula o que ele faz. */
export function setBuild(world: World, build: Partial<PlayerState>) {
  Object.assign(world.state, build)
  world.stats = deriveStats(world.state)
}
