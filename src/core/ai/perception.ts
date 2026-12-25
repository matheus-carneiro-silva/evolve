import { SPECIES } from '../../content/species'
import { canEngulf } from '../growth'
import { isProtected } from '../nest'
import { inCalm } from '../rocks'
import { seenWithin } from '../senses'
import { statsOf } from '../stats'
import type { Creature, Food, Npc, World } from '../types'
import { dist } from '../vec'

const couldSwallow = (world: World, eater: Creature, target: Creature) => {
  const stats = statsOf(world, eater)
  return stats.eats.carne > 0 && canEngulf(eater.radius, target.radius, stats.engulf)
}

function nearest<T extends { pos: Creature['pos']; radius: number }>(from: Npc, items: T[]): T | null {
  let best: T | null = null
  let bestGap = Infinity
  for (const item of items) {
    const gap = dist(from.pos, item.pos) - item.radius
    if (gap < bestGap) [best, bestGap] = [item, gap]
  }
  return best
}

/** Num lugar maior, todos enxergam mais longe. */
const sightOf = (world: World, c: Npc) => SPECIES[c.species].sight * world.map.scale

const around = (world: World, c: Npc) =>
  world.creatureGrid
    .near(c.pos, sightOf(world, c))
    .filter((o) => o !== c && o.alive && dist(o.pos, c.pos) - o.radius <= seenWithin(world, o.pos, sightOf(world, c)))

/** Quem está perto e poderia engolir esta criatura. */
export const nearestThreat = (world: World, c: Npc) =>
  nearest(c, around(world, c).filter((o) => couldSwallow(world, o, c)))

export const nearestPrey = (world: World, c: Npc) =>
  nearest(
    c,
    around(world, c).filter(
      (o) => canEngulf(c.radius, o.radius) && !inCalm(world, o.pos) && !(o === world.player && isProtected(world)),
    ),
  )

export const nearestAlga = (world: World, c: Npc): Food | null =>
  nearest(c, world.foodGrid.near(c.pos, sightOf(world, c)).filter((f) => f.kind === 'alga'))
