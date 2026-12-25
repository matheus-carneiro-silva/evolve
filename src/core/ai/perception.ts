import { SPECIES } from '../../content/species'
import { efficiency } from '../feeding'
import { canEngulf } from '../growth'
import { isProtected } from '../nest'
import type { Creature, Food, Npc, World } from '../types'
import { dist } from '../vec'

const eatsMeat = (world: World, c: Creature) =>
  c.species === 'player' ? efficiency(world.state.body, 'carne') > 0 : SPECIES[c.species].diet === 'carne'

function nearest<T extends { pos: Creature['pos']; radius: number }>(from: Npc, items: T[]): T | null {
  let best: T | null = null
  let bestGap = Infinity
  for (const item of items) {
    const gap = dist(from.pos, item.pos) - item.radius
    if (gap < bestGap) [best, bestGap] = [item, gap]
  }
  return best
}

const around = (world: World, c: Npc) =>
  world.creatureGrid.near(c.pos, SPECIES[c.species].sight).filter((o) => o !== c && o.alive)

/** Quem está perto e poderia engolir esta criatura. */
export const nearestThreat = (world: World, c: Npc) =>
  nearest(c, around(world, c).filter((o) => canEngulf(o.radius, c.radius) && eatsMeat(world, o)))

export const nearestPrey = (world: World, c: Npc) =>
  nearest(
    c,
    around(world, c).filter(
      (o) => canEngulf(c.radius, o.radius) && !(o === world.player && isProtected(world)),
    ),
  )

export const nearestAlga = (world: World, c: Npc): Food | null =>
  nearest(c, world.foodGrid.near(c.pos, SPECIES[c.species].sight).filter((f) => f.kind === 'alga'))
