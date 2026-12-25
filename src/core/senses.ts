import type { Circle, Creature, Vec2, World } from './types'
import { BALANCE } from '../content/balance'
import { dist } from './vec'

export const inMud = (world: World, p: Vec2) => world.map.mud.some((m) => dist(m.at, p) < m.radius)

/** De quão longe se percebe quem está ali, dado o alcance normal. */
export const seenWithin = (world: World, p: Vec2, sight: number) => (inMud(world, p) ? sight * BALANCE.mudSight : sight)

/** Criatura que o jogador não vê: está na lama, longe, e ele não tem olho para isso. */
export const isHidden = (world: World, c: Creature) =>
  !world.stats.reveals && c !== world.boss?.body && dist(c.pos, world.player.pos) > c.radius + world.player.radius * BALANCE.mudReveal && inMud(world, c.pos)

/** Para onde a antena aponta: a comida que serve e o ninho, os mais próximos. */
export function compass({ stats, player, foods, map }: World): { food: Vec2 | null; nest: Vec2 } | null {
  if (!stats.points) return null
  const nearest = (list: Vec2[]) => list.reduce<Vec2 | null>((a, b) => (a && dist(a, player.pos) <= dist(b, player.pos) ? a : b), null)
  return {
    food: nearest(foods.filter((f) => stats.eats[f.kind] > 0).map((f) => f.pos)),
    nest: nearest(map.nests.map((n: Circle) => n.at))!,
  }
}
