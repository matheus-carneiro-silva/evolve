import { BALANCE } from '../content/balance'
import { SPECIES } from '../content/species'
import { efficiency, gain, mouthTouches } from './feeding'
import { canEngulf } from './growth'
import { isProtected, killPlayer } from './nest'
import type { Creature, GameEvent, Vec2, World } from './types'

/** Quem tem boca e tamanho para isso engole; os demais se empurram. */
export function resolveContacts(world: World, events: GameEvent[]) {
  const everyone = [world.player, ...world.npcs]
  world.creatureGrid.rebuild(everyone.filter((c) => c.alive))
  for (const a of everyone) {
    if (!a.alive) continue
    const reach = a.radius * 1.2 + world.creatureGrid.maxRadius * 0.2
    for (const b of world.creatureGrid.near(a.pos, reach)) {
      if (b.id <= a.id || !a.alive || !b.alive) continue
      if (tryEngulf(world, a, b, events) || tryEngulf(world, b, a, events)) continue
      push(a, b)
    }
  }
  world.npcs = world.npcs.filter((c) => c.alive)
}

function tryEngulf(world: World, eater: Creature, target: Creature, events: GameEvent[]): boolean {
  if (!canEngulf(eater.radius, target.radius)) return false
  if (target === world.player && isProtected(world)) return false
  const body = eater.species === 'player' ? world.state.body : SPECIES[eater.species].body
  if (!efficiency(body, 'carne') || !mouthTouches(eater, body, target)) return false
  if (target === world.player) {
    killPlayer(world, events)
    return true
  }
  target.alive = false
  events.push({ type: 'died', id: target.id, by: eater.id })
  if (eater === world.player) gain(world, 'carne', target.radius, events)
  return true
}

const circles = (c: Creature): Vec2[] =>
  [-1, 0, 1].map((i) => ({
    x: c.pos.x + Math.cos(c.angle) * c.radius * BALANCE.bodyCircleOffset * i,
    y: c.pos.y + Math.sin(c.angle) * c.radius * BALANCE.bodyCircleOffset * i,
  }))

/** Separa dois corpos sobrepostos; o mais leve se afasta mais. */
function push(a: Creature, b: Creature) {
  const limit = (a.radius + b.radius) * BALANCE.bodyCircleRadius
  let depth = 0
  let nx = 1
  let ny = 0
  for (const p of circles(a))
    for (const q of circles(b)) {
      const d = Math.hypot(q.x - p.x, q.y - p.y)
      if (limit - d <= depth) continue
      depth = limit - d
      ;[nx, ny] = d > 1e-6 ? [(q.x - p.x) / d, (q.y - p.y) / d] : [1, 0]
    }
  if (!depth) return
  const [ma, mb] = [a.radius ** 2, b.radius ** 2]
  const shareA = mb / (ma + mb)
  a.pos.x -= nx * depth * shareA
  a.pos.y -= ny * depth * shareA
  b.pos.x += nx * depth * (1 - shareA)
  b.pos.y += ny * depth * (1 - shareA)
}
