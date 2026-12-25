import { SphereGeometry } from 'three'
import { nextFloat } from '../core/rng'
import type { GameEvent, PartId, World } from '../core/types'
import { Batch, blobBatch, rgb } from './batch'
import { buildPartGeometry } from './creature-mesh'
import { blobMaterial, bubbleMaterial, creatureMaterial } from './materials'
import type { QualitySettings } from './quality'

const GLOW = { comum: rgb('#fff3c4'), mutante: rgb('#8dffcf'), aberrante: rgb('#ff8ae2') }
const LIFE = 0.9

interface Fizz {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  born: number
}

/** O que há para achar: cistos com a peça dentro, peças soltas e a espuma do jato. */
export function createFinds(world: World, quality: QualitySettings) {
  const skin = creatureMaterial()
  const parts = new Map<PartId, Batch>(
    [...new Set(world.map.cysts.map((c) => c.part))].map((part) => [
      part,
      new Batch(buildPartGeometry(part, 'comum', quality.npcDetail), skin, 8, { mood: 3, look: 2 }),
    ]),
  )
  const bubbles = new Batch(new SphereGeometry(1, quality.scenerySegments, quality.scenerySegments), bubbleMaterial(), 48, { bubble: 3 })
  bubbles.mesh.renderOrder = 2
  const glow = blobBatch(blobMaterial(1, 0), 24, 6)
  const rng = { state: 9 }
  let fizz: Fizz[] = []
  let now = 0

  /** Bolhas saindo de um ponto; sem direção, para todos os lados. */
  function burst(x: number, y: number, size: number, angle: number | null) {
    for (let i = 0; i < 12; i++) {
      const a = angle === null ? nextFloat(rng) * 7 : angle + (nextFloat(rng) - 0.5) * 0.9
      const pace = size * (2 + nextFloat(rng) * 5)
      fizz.push({ x, y, vx: Math.cos(a) * pace, vy: Math.sin(a) * pace, size: size * (0.08 + nextFloat(rng) * 0.14), born: now })
    }
    fizz = fizz.slice(-36)
  }

  return {
    meshes: [...parts.values(), glow, bubbles].map((b) => b.mesh),
    react(events: readonly GameEvent[]) {
      const { player } = world
      for (const e of events) {
        if (e.type === 'abilityUsed')
          burst(player.pos.x - Math.cos(player.angle) * player.radius, player.pos.y - Math.sin(player.angle) * player.radius, player.radius, player.angle + Math.PI)
        if (e.type === 'cystOpened') {
          const { at, radius } = world.map.cysts.find((c) => c.id === e.cyst)!
          burst(at.x, at.y, radius, null)
        }
      }
    },
    draw(center: { x: number; y: number }, view: number, seconds: number) {
      now = seconds
      const near = (p: { x: number; y: number }) => Math.hypot(p.x - center.x, p.y - center.y) < view * 1.4
      for (const b of [...parts.values(), glow, bubbles]) b.begin()
      const still = { mood: [0, 0, 0], look: [0, 0] }
      world.map.cysts.forEach((c, i) => {
        const state = world.cysts[i]!
        if (state.open || !near(c.at)) return
        parts.get(c.part)?.add(c.at.x, c.at.y, 0, seconds * 0.4 + i, c.radius * 1.1, c.radius * 1.1, c.radius * 1.1, still)
        bubbles.add(c.at.x, c.at.y, 0, i, c.radius, c.radius, c.radius, { bubble: [state.hits / 3, 1, i * 1.7] })
      })
      for (const { item, pos } of world.pickups) {
        if (!near(pos)) continue
        const size = 1.1 + 0.08 * Math.sin(seconds * 3)
        parts.get(item.part)?.add(pos.x, pos.y, 0.3, seconds * 0.9, size, size, size, still)
        const look = { tint: GLOW[item.tier], tint2: GLOW[item.tier], phase: [0] }
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * 2 * Math.PI - seconds
          glow.add(pos.x + Math.cos(a) * 1.25, pos.y + Math.sin(a) * 1.25, 0, 0, 0.11, 0.11, 0.11, look)
        }
      }
      fizz = fizz.filter((f) => seconds - f.born < LIFE)
      for (const f of fizz) {
        const t = seconds - f.born
        const glide = (1 - Math.exp(-3 * t)) / 3
        const s = f.size * (0.6 + t)
        bubbles.add(f.x + f.vx * glide, f.y + f.vy * glide, 0.1, 0, s, s, s, { bubble: [0, 1 - t / LIFE, f.size * 90] })
      }
      for (const b of [...parts.values(), glow, bubbles]) b.end()
    },
    dispose() {
      for (const b of [...parts.values(), glow, bubbles]) b.dispose()
    },
  }
}
