import { BALANCE } from '../content/balance'
import { SPECIES } from '../content/species'
import { bodyCircles } from './abundance'
import type { Circle, Creature, Vec2, World } from './types'
import { dist } from './vec'

export const inCalm = (world: World, p: Vec2, margin = 0) =>
  world.map.calm !== null && dist(world.map.calm.at, p) < world.map.calm.radius + margin

export const clearOfRocks = (world: World, p: Vec2, margin: number) =>
  world.map.rocks.every((r) => dist(r.at, p) > r.radius + margin)

/** Empurra para fora qualquer parte do corpo que entrar no círculo. */
export function pushOut(c: Creature, { at, radius }: Circle) {
  if (dist(c.pos, at) > radius + c.radius * 1.2) return
  const limit = radius + c.radius * BALANCE.bodyCircleRadius
  for (let part = 0; part < 3; part++) {
    const p = bodyCircles(c)[part]!
    const d = dist(p, at)
    if (d >= limit) continue
    const [nx, ny] = d > 1e-6 ? [(p.x - at.x) / d, (p.y - at.y) / d] : [1, 0]
    c.pos.x += nx * (limit - d)
    c.pos.y += ny * (limit - d)
  }
}

export function collideRocks(world: World) {
  for (const c of [world.player, ...world.npcs]) {
    for (const rock of world.map.rocks) pushOut(c, rock)
    if (c.species !== 'player' && SPECIES[c.species].role === 'gigante') keepOutOfCalm(world, c)
  }
}

function keepOutOfCalm({ map: { calm } }: World, c: Creature) {
  if (!calm) return
  const d = dist(c.pos, calm.at)
  if (d >= calm.radius) return
  const [nx, ny] = d > 1e-6 ? [(c.pos.x - calm.at.x) / d, (c.pos.y - calm.at.y) / d] : [1, 0]
  c.pos.x = calm.at.x + nx * (calm.radius + 1e-6)
  c.pos.y = calm.at.y + ny * (calm.radius + 1e-6)
}
