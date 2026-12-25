import { BALANCE } from '../content/balance'
import { SPECIES } from '../content/species'
import { bodyCircles } from './abundance'
import type { Circle, Creature, Vec2, World } from './types'
import { dist } from './vec'

export const inCalm = (world: World, p: Vec2, margin = 0) =>
  world.map.calm !== null && dist(world.map.calm.at, p) < world.map.calm.radius + margin

export const clearOfRocks = (world: World, p: Vec2, margin: number) =>
  world.map.rocks.every((r) => dist(r.at, p) > r.radius + margin)

/** O ponto mais perto que não fica dentro de pedra, onde ninguém alcançaria. */
export function outOfRocks({ map }: World, p: Vec2, margin: number): Vec2 {
  const out = { ...p }
  const near = map.rocks.filter((r) => dist(r.at, p) < r.radius + margin * 3)
  // Sair de uma pedra pode levar para dentro da vizinha: repete até assentar.
  for (const { at, radius } of Array.from({ length: 8 }, () => near).flat()) {
    const d = dist(out, at)
    if (d >= radius + margin) continue
    const [nx, ny] = d > 1e-6 ? [(out.x - at.x) / d, (out.y - at.y) / d] : [1, 0]
    out.x = at.x + nx * (radius + margin)
    out.y = at.y + ny * (radius + margin)
  }
  return out
}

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
    if (c.species !== 'player' && ['gigante', 'rival'].includes(SPECIES[c.species].role)) {
      keepOut(c, world.map.calm)
      keepOut(c, world.boss && world.map.boss)
    }
  }
}

function keepOut(c: Creature, area: Circle | null) {
  if (!area) return
  const d = dist(c.pos, area.at)
  if (d >= area.radius) return
  const [nx, ny] = d > 1e-6 ? [(c.pos.x - area.at.x) / d, (c.pos.y - area.at.y) / d] : [1, 0]
  c.pos.x = area.at.x + nx * (area.radius + 1e-6)
  c.pos.y = area.at.y + ny * (area.radius + 1e-6)
}
