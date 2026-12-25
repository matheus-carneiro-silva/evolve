import { ExtrudeGeometry, PlaneGeometry, Shape, SphereGeometry } from 'three'
import { BALANCE } from '../content/balance'
import { SPECIES } from '../content/species'
import { STEPS_PER_SECOND } from '../core/clock'
import { STARTERS } from '../core/items'
import { nextFloat } from '../core/rng'
import { grown } from '../core/growth'
import { shockReach } from '../core/abilities'
import type { GameEvent, MapDef, PartId, World } from '../core/types'
import { Batch, blobBatch, rgb } from './batch'
import { buildPartGeometry } from './creature-mesh'
import { blobMaterial, bubbleMaterial, creatureMaterial, veilMaterial } from './materials'
import type { QualitySettings } from './quality'

const GLOW = { comum: rgb('#fff3c4'), mutante: rgb('#8dffcf'), aberrante: rgb('#ff8ae2') }
const LIFE = 0.9
/** O que as criaturas podem soltar. */
const dropsOf = ({ rivals }: MapDef) => rivals.flatMap((id) => SPECIES[id].body.parts.map((p) => p.part)).filter((p) => !STARTERS.includes(p))

interface Fizz {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  born: number
}

const PINK = { tint: rgb('#ff5f8f'), tint2: rgb('#ff9ab8'), phase: [0] }

function heartGeometry() {
  const s = new Shape()
  s.moveTo(0, -1)
  s.bezierCurveTo(-1.6, 0.1, -1, 1.15, 0, 0.5)
  s.bezierCurveTo(1, 1.15, 1.6, 0.1, 0, -1)
  return new ExtrudeGeometry(s, { depth: 0.15, bevelThickness: 0.2, bevelSize: 0.15, bevelSegments: 2, curveSegments: 8 })
}

/** O que há para achar: cistos com a peça dentro, peças soltas, a espuma do jato e os corações da dança. */
export function createFinds(world: World, quality: QualitySettings) {
  const skin = creatureMaterial()
  const parts = new Map<PartId, Batch>(
    [...new Set([...world.map.cysts.map((c) => c.part), ...dropsOf(world.map)])].map((part) => [
      part,
      new Batch(buildPartGeometry(part, 'comum', quality.npcDetail), skin, 8, { mood: 4, look: 2 }),
    ]),
  )
  const bubbles = new Batch(new SphereGeometry(1, quality.scenerySegments, quality.scenerySegments), bubbleMaterial(), 48, { bubble: 3 })
  bubbles.mesh.renderOrder = 2
  const glow = blobBatch(blobMaterial(1, 0), 24, 6)
  const hearts = new Batch(heartGeometry(), blobMaterial(1, 0), 8, { tint: 3, tint2: 3, phase: 1 })
  hearts.mesh.renderOrder = 3
  const ring = new Batch(new PlaneGeometry(1, 1), veilMaterial(), 1, { veil: 4, hollow: 1 })
  ring.mesh.renderOrder = 3
  const all = [...parts.values(), glow, bubbles, hearts, ring]
  const rng = { state: 9 }
  let fizz: Fizz[] = []
  /** Onde cada criatura estava no último quadro: quem morre já saiu do mundo quando a notícia chega. */
  const seen = new Map<number, { x: number; y: number; radius: number }>()
  let now = 0
  /** Quando foi a última descarga. */
  let shock = -9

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
    meshes: all.map((b) => b.mesh),
    react(events: readonly GameEvent[]) {
      const { player } = world
      for (const e of events) {
        if (e.type === 'abilityUsed' && e.part === 'choque') {
          burst(player.pos.x, player.pos.y, player.radius, null)
          shock = now
        }
        if (e.type === 'abilityUsed' && e.part === 'jato')
          burst(player.pos.x - Math.cos(player.angle) * player.radius, player.pos.y - Math.sin(player.angle) * player.radius, player.radius, player.angle + Math.PI)
        const lost = e.type === 'died' && e.by === player.id && seen.get(e.id)
        if (lost) burst(lost.x, lost.y, lost.radius, null)
        if (e.type === 'cystOpened') {
          const { at, radius } = world.map.cysts.find((c) => c.id === e.cyst)!
          burst(at.x, at.y, radius, null)
        }
      }
    },
    draw(center: { x: number; y: number }, view: number, seconds: number) {
      now = seconds
      seen.clear()
      for (const c of world.npcs) seen.set(c.id, { ...c.pos, radius: c.radius })
      const near = (p: { x: number; y: number }) => Math.hypot(p.x - center.x, p.y - center.y) < view * 1.4
      for (const b of all) b.begin()
      const still = { mood: [0, 0, 0, 0], look: [0, 0] }
      world.map.cysts.forEach((c, i) => {
        const state = world.cysts[i]!
        if (state.open || !near(c.at)) return
        parts.get(c.part)?.add(c.at.x, c.at.y, 0, seconds * 0.4 + i, c.radius * 1.1, c.radius * 1.1, c.radius * 1.1, still)
        bubbles.add(c.at.x, c.at.y, 0, i, c.radius, c.radius, c.radius, { bubble: [state.hits / 3, 1, i * 1.7] })
      })
      for (const { item, pos } of world.pickups) {
        if (!near(pos)) continue
        const k = grown(world.player.radius)
        const size = (1.1 + 0.08 * Math.sin(seconds * 3)) * k
        parts.get(item.part)?.add(pos.x, pos.y, 0.3, seconds * 0.9, size, size, size, still)
        const look = { tint: GLOW[item.tier], tint2: GLOW[item.tier], phase: [0] }
        for (let j = 0; j < 6; j++) {
          const a = (j / 6) * 2 * Math.PI - seconds
          glow.add(pos.x + Math.cos(a) * 1.25 * k, pos.y + Math.sin(a) * 1.25 * k, 0, 0, 0.11 * k, 0.11 * k, 0.11 * k, look)
        }
      }
      fizz = fizz.filter((f) => seconds - f.born < LIFE)
      for (const f of fizz) {
        const t = seconds - f.born
        const glide = (1 - Math.exp(-3 * t)) / 3
        const s = f.size * (0.6 + t)
        bubbles.add(f.x + f.vx * glide, f.y + f.vy * glide, 0.1, 0, s, s, s, { bubble: [0, 1 - t / LIFE, f.size * 90] })
      }
      const { mate, player } = world
      const wave = (seconds - shock) / 0.45
      if (wave >= 0 && wave < 1) {
        const wide = shockReach(world) * 2 * (0.3 + 0.7 * Math.sqrt(wave))
        ring.add(player.pos.x, player.pos.y, player.radius, 0, wide, wide, 1, { veil: [1, 0.93, 0.45, 1 - wave], hollow: [1] })
      }
      if (mate?.phase === 'danca') {
        const t = (world.tick - mate.since) / STEPS_PER_SECOND
        const x = (mate.body.pos.x + player.pos.x) / 2
        const y = (mate.body.pos.y + player.pos.y) / 2
        for (let k = 0; k < 6; k++) {
          // Um atrás do outro; todos somem antes de o editor abrir.
          const age = (t - 0.4 - k * 0.22) / (BALANCE.danceSeconds - 1.5)
          if (age <= 0 || age >= 1) continue
          const size = player.radius * 0.42 * Math.sin(Math.PI * age ** 0.6)
          hearts.add(x + player.radius * Math.sin(k * 2.4 + t * 2) * 1.1, y + player.radius * (0.4 + age * 3), player.radius * 2, Math.sin(k + t * 4) * 0.25, size, size, size, PINK)
        }
      }
      for (const b of all) b.end()
    },
    dispose() {
      for (const b of all) b.dispose()
    },
  }
}
