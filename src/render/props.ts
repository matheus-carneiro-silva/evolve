import { nextFloat } from '../core/rng'
import type { MapDef, World } from '../core/types'
import { blobBatch, rgb } from './batch'
import { blobMaterial } from './materials'
import type { QualitySettings } from './quality'

const ALGA = { tint: rgb('#7cc843'), tint2: rgb('#dff48a') }
const MEAT = { tint: rgb('#e0525c'), tint2: rgb('#ffc0a8') }
const DEEP = { tint: rgb('#2c8f86'), tint2: rgb('#58b796') }
const DUST = { tint: rgb('#d6fff0'), tint2: rgb('#d6fff0') }
const ROCK = { tint: rgb('#3f5a5c'), tint2: rgb('#6d8478') }
const NEST = { tint: rgb('#f7a8b8'), tint2: rgb('#ffe3c2') }
const PEARL = { tint: rgb('#fff6da'), tint2: rgb('#ffd9a0') }

const STREAKS = 26

interface Floating {
  x: number
  y: number
  z: number
  s: number
  phase: number
}

/** Tudo que não é criatura: comida, ninho, borda, partículas e formas ao fundo. */
export function createProps(map: MapDef, quality: QualitySettings) {
  const rng = { state: 20 }
  const random = () => nextFloat(rng)
  // Posições de 0 a 1, repetidas em volta do jogador conforme o tamanho da tela.
  const scatter = (n: number): Floating[] =>
    Array.from({ length: n }, () => ({ x: random(), y: random(), z: random(), s: random(), phase: random() * 9 }))
  const dustAt = scatter(quality.dust)
  const deepAt = scatter(quality.blobs)

  const soft = blobMaterial(0.25, 0)
  const shiny = blobMaterial(1, 1)
  const deep = blobBatch(soft, quality.blobs, 24)
  const dust = blobBatch(soft, quality.dust + map.currents.length * STREAKS, 5)
  const food = blobBatch(shiny, 250, quality.foodSegments)
  const scenery = blobBatch(soft, 160, quality.scenerySegments)
  const rocks = blobBatch(blobMaterial(0.12, 0, true), 48, quality.scenerySegments)
  const born = new Map<number, number>()

  const wrap = (unit: number, center: number, span: number) => {
    const at = unit * span
    return at - Math.round((at - center) / span) * span
  }

  /** Desenha só o cenário perto da tela. */
  function drawScenery(center: { x: number; y: number }, view: number) {
    scenery.begin()
    const put = (x: number, y: number, z: number, angle: number, sx: number, sy: number, sz: number, look: object, i: number) => {
      if (Math.hypot(x - center.x, y - center.y) < view * 1.3 + sx) scenery.add(x, y, z, angle, sx, sy, sz, { ...look, phase: [i] })
    }
    const ring = { state: 5 }
    const stones = 110
    for (let i = 0; i < stones; i++) {
      const a = (i / stones) * 2 * Math.PI
      const r = map.radius + 2 + nextFloat(ring) * 5
      const s = 4 + nextFloat(ring) * 5
      put(Math.cos(a) * r, Math.sin(a) * r, -1.5, a, s, s * 0.8, s * 0.7, ROCK, i)
    }
    rocks.begin()
    map.rocks.forEach(({ at, radius }, i) => {
      if (Math.hypot(at.x - center.x, at.y - center.y) < view * 1.3 + radius)
        rocks.add(at.x, at.y, -1.5, i * 1.9, radius * 1.08, radius * 1.04, radius * 0.5, { ...ROCK, phase: [i] })
    })
    rocks.end()
    for (const nest of map.nests) {
      const petals = 22
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * 2 * Math.PI
        const x = nest.at.x + Math.cos(a) * nest.radius
        const y = nest.at.y + Math.sin(a) * nest.radius
        put(x, y, -2, a, 1.5, 0.95, 0.8, NEST, i)
        if (i % 2) put(x + Math.cos(a) * 1.5, y + Math.sin(a) * 1.5, -1.4, a, 0.38, 0.38, 0.38, PEARL, i)
      }
    }
    scenery.end()
  }

  return {
    meshes: [deep.mesh, scenery.mesh, rocks.mesh, food.mesh, dust.mesh],
    draw(world: World, center: { x: number; y: number }, view: number, now: number) {
      deep.begin()
      for (const b of deepAt) {
        const span = view * 4
        const s = view * (0.06 + b.s * 0.16)
        const z = -view * (0.55 + b.z * 0.9)
        deep.add(wrap(b.x, center.x, span), wrap(b.y, center.y, span), z, b.phase, s, s * 0.8, s * 0.8, {
          ...DEEP,
          phase: [b.phase],
        })
      }
      deep.end()

      dust.begin()
      for (const d of dustAt) {
        const span = view * 2.6
        const s = view * (0.0022 + d.s * 0.004)
        dust.add(wrap(d.x, center.x, span), wrap(d.y, center.y, span), (d.z - 0.8) * view * 0.4, 0, s, s, s, {
          ...DUST,
          phase: [d.phase],
        })
      }
      // Riscos claros correndo com a água mostram para onde a correnteza leva.
      for (const [k, { from, to, width }] of map.currents.entries()) {
        const [dx, dy] = [to.x - from.x, to.y - from.y]
        const length = Math.hypot(dx, dy)
        const angle = Math.atan2(dy, dx)
        for (let i = 0; i < STREAKS; i++) {
          const along = (now * 0.12 + i * 0.618 + k * 0.3) % 1
          const across = (((i * 7) % STREAKS) / STREAKS - 0.5) * 1.7 * width
          const x = from.x + dx * along - Math.sin(angle) * across
          const y = from.y + dy * along + Math.cos(angle) * across
          if (Math.hypot(x - center.x, y - center.y) > view * 1.2) continue
          const thick = view * 0.0035 * Math.sin(along * Math.PI)
          dust.add(x, y, -0.6, angle, (length / STREAKS) * 1.1 * Math.sin(along * Math.PI), thick, thick, { ...DUST, phase: [0] })
        }
      }
      dust.end()

      food.begin()
      for (const f of world.foods) {
        const since = born.get(f.id) ?? now
        born.set(f.id, since)
        const s = f.radius * Math.min(1, 0.15 + (now - since) * 2.5)
        food.add(f.pos.x, f.pos.y, 0, f.id * 1.7, s, s * 0.8, s * 0.8, { ...(f.kind === 'carne' ? MEAT : ALGA), phase: [f.id % 9] })
      }
      food.end()
      if (born.size > 800) {
        const alive = new Set(world.foods.map((f) => f.id))
        for (const id of born.keys()) if (!alive.has(id)) born.delete(id)
      }
      drawScenery(center, view)
    },
    dispose() {
      for (const b of [deep, dust, food, scenery, rocks]) b.dispose()
    },
  }
}
