import { BALANCE } from '../content/balance'
import { bodyCircles } from './abundance'
import { attack } from './combat'
import { gain, touchingMouth } from './feeding'
import { canEngulf } from './growth'
import { isProtected, killPlayer } from './nest'
import { statsOf } from './stats'
import type { Creature, GameEvent, Vec2, World } from './types'
import { dist } from './vec'

/** Quem tem boca e tamanho para isso engole; os demais se empurram. */
export function resolveContacts(world: World, events: GameEvent[]) {
  const everyone = [world.player, ...world.npcs]
  world.creatureGrid.rebuild(everyone.filter((c) => c.alive))
  for (const a of everyone) {
    if (!a.alive) continue
    const reach = (a.radius + world.creatureGrid.maxRadius) * BALANCE.bodySpan
    for (const b of world.creatureGrid.near(a.pos, reach)) {
      if (b.id <= a.id || !a.alive || !b.alive) continue
      // O gigante alarga a busca de todos: aqui saem os pares longe demais para qualquer contato.
      if (dist(a.pos, b.pos) > (a.radius + b.radius) * BALANCE.bodySpan * 1.25) continue
      if (tryEngulf(world, a, b, events) || tryEngulf(world, b, a, events)) continue
      const touch = overlap(a, b)
      const reach = BALANCE.spikeReach * Math.min(a.radius, b.radius)
      if (a.species !== b.species && touch.depth > -reach * 2) {
        const contact = { near: touch.depth > -reach, point: touch.point }
        attack(world, a, b, contact, events)
        attack(world, b, a, contact, events)
      }
      if (touch.depth > 0) push(a, b, touch)
    }
  }
  world.npcs = world.npcs.filter((c) => c.alive)
}

function tryEngulf(world: World, eater: Creature, target: Creature, events: GameEvent[]): boolean {
  // Chefe tem o seu próprio jeito de ferir.
  if (eater === world.boss?.body) return false
  const stats = statsOf(world, eater)
  if (!canEngulf(eater.radius, target.radius, stats.engulf)) return false
  if (target === world.player && isProtected(world)) return false
  const mouth = touchingMouth(eater, stats, 'carne', target)
  if (!mouth) return false
  if (target === world.player) {
    killPlayer(world, events, true)
    return true
  }
  target.alive = false
  events.push({ type: 'died', id: target.id, by: eater.id })
  if (eater === world.player) gain(world, 'carne', target.radius, mouth, events)
  return true
}

interface Touch {
  /** Quanto os corpos se sobrepõem; negativo é a folga entre eles. */
  depth: number
  nx: number
  ny: number
  point: Vec2
}

/** Onde dois corpos ficam mais perto. */
export function overlap(a: Creature, b: Creature): Touch {
  const limit = (a.radius + b.radius) * BALANCE.bodyCircleRadius
  let best: Touch = { depth: -Infinity, nx: 1, ny: 0, point: a.pos }
  for (const p of bodyCircles(a))
    for (const q of bodyCircles(b)) {
      const d = Math.hypot(q.x - p.x, q.y - p.y)
      if (limit - d <= best.depth) continue
      const [nx, ny] = d > 1e-6 ? [(q.x - p.x) / d, (q.y - p.y) / d] : [1, 0]
      const out = a.radius * BALANCE.bodyCircleRadius
      best = { depth: limit - d, nx, ny, point: { x: p.x + nx * out, y: p.y + ny * out } }
    }
  return best
}

/** Separa dois corpos sobrepostos; o mais leve se afasta mais. */
function push(a: Creature, b: Creature, { depth, nx, ny }: Touch) {
  const [ma, mb] = [a.radius ** 2, b.radius ** 2]
  const shareA = mb / (ma + mb)
  a.pos.x -= nx * depth * shareA
  a.pos.y -= ny * depth * shareA
  b.pos.x += nx * depth * (1 - shareA)
  b.pos.y += ny * depth * (1 - shareA)
}
