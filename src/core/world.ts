import { Grid } from './grid'
import { radiusForLevel } from './growth'
import type { Creature, MapDef, NestId, PlayerState, Vec2, World } from './types'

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
  }
}

export function createWorld(map: MapDef, player: PlayerState, seed: number, nestId?: NestId): World {
  const nest = map.nests.find((n) => n.id === nestId) ?? map.nests[0]!
  return {
    map,
    rng: { state: seed },
    tick: 0,
    nextId: 1,
    player: makeCreature(0, 'player', nest.at, radiusForLevel(player.level)),
    state: { ...player },
    npcs: [],
    foods: [],
    abundances: map.abundances.map((a) => ({ id: a.id, stock: a.capacity, phase: 'cheio', awayFor: 0 })),
    creatureGrid: new Grid(4),
    foodGrid: new Grid(4),
    spawning: true,
    lastNest: nest.id,
    inNest: nest.id,
    respawnAt: 0,
    protectedUntil: 0,
  }
}
