import { nextFloat } from '../core/rng'
import type { MapDef, World } from '../core/types'
import { PlaneGeometry } from 'three'
import { BALANCE } from '../content/balance'
import { Batch, blobBatch, rgb } from './batch'
import { blobMaterial, mudMaterial, veilMaterial } from './materials'
import type { QualitySettings } from './quality'

const ALGA = { tint: rgb('#7cc843'), tint2: rgb('#dff48a') }
const MEAT = { tint: rgb('#e0525c'), tint2: rgb('#ffc0a8') }
const DUST = { tint: rgb('#d6fff0'), tint2: rgb('#d6fff0') }
const LOOSE = { tint: rgb('#8a7a66'), tint2: rgb('#c2ad8c') }
const VENOM = [0.62, 0.32, 0.86]
const PULL = [0.75, 0.9, 1]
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
  const pair = ([tint, tint2]: [string, string]) => ({ tint: rgb(tint), tint2: rgb(tint2) })
  const DEEP = pair(map.look.shapes)
  const ROCK = pair(map.look.rock)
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
  const scenery = blobBatch(soft, 190, quality.scenerySegments)
  const rocks = blobBatch(blobMaterial(0.12, 0, true), 48, quality.scenerySegments)
  const mud = new Batch(new PlaneGeometry(1, 1), mudMaterial(), Math.max(1, map.mud.length), {})
  mud.mesh.renderOrder = -2
  const veils = new Batch(new PlaneGeometry(1, 1), veilMaterial(), 72, { veil: 4, hollow: 1 })
  veils.mesh.renderOrder = 1
  const born = new Map<number, number>()

  const wrap = (unit: number, center: number, span: number) => {
    const at = unit * span
    return at - Math.round((at - center) / span) * span
  }

  /** Desenha só o cenário perto da tela. */
  function drawScenery({ rubble }: World, center: { x: number; y: number }, view: number) {
    scenery.begin()
    const put = (x: number, y: number, z: number, angle: number, sx: number, sy: number, sz: number, look: object, i: number) => {
      if (Math.hypot(x - center.x, y - center.y) < view * 1.3 + sx) scenery.add(x, y, z, angle, sx, sy, sz, { ...look, phase: [i] })
    }
    const ring = { state: 5 }
    const stones = 110
    const big = map.radius / 140
    for (let i = 0; i < stones; i++) {
      const a = (i / stones) * 2 * Math.PI
      const r = map.radius + (2 + nextFloat(ring) * 5) * big
      const s = (4 + nextFloat(ring) * 5) * big
      put(Math.cos(a) * r, Math.sin(a) * r, -1.5, a, s, s * 0.8, s * 0.7, ROCK, i)
    }
    rocks.begin()
    map.rocks.forEach(({ at, radius }, i) => {
      if (Math.hypot(at.x - center.x, at.y - center.y) < view * 1.3 + radius)
        rocks.add(at.x, at.y, -1.5, i * 1.9, radius * 1.08, radius * 1.04, radius * 0.5, { ...ROCK, phase: [i] })
    })
    rubble.forEach(({ at, radius }, i) => {
      // Gira conforme anda, para se ver que está solta.
      if (Math.hypot(at.x - center.x, at.y - center.y) < view * 1.3 + radius) rocks.add(at.x, at.y, 0, (at.x + at.y) * 0.05 + i, radius, radius * 0.94, radius * 0.7, { ...LOOSE, phase: [i] })
    })
    rocks.end()
    for (const nest of map.nests) {
      const petals = 22
      const k = nest.radius / 8
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * 2 * Math.PI
        const x = nest.at.x + Math.cos(a) * nest.radius
        const y = nest.at.y + Math.sin(a) * nest.radius
        put(x, y, -2 * k, a, 1.5 * k, 0.95 * k, 0.8 * k, NEST, i)
        if (i % 2) put(x + Math.cos(a) * 1.5 * k, y + Math.sin(a) * 1.5 * k, -1.4 * k, a, 0.38 * k, 0.38 * k, 0.38 * k, PEARL, i)
      }
    }
    scenery.end()
  }

  /** Rastro de veneno e o que o Sugador está fazendo com a água. */
  function drawVeils({ clouds, tick, boss }: World, now: number) {
    veils.begin()
    for (const c of clouds.slice(-40)) {
      const age = Math.min(1, (c.until - tick) / 60)
      veils.add(c.pos.x, c.pos.y, 0.2, 0, c.radius * 3.2, c.radius * 3.2, 1, { veil: [...VENOM, 0.6 * age], hollow: [0] })
    }
    if (boss?.phase === 'sugar' || boss?.phase === 'cuspir') {
      const { body } = boss
      const { reach, half } = BALANCE.sucker
      const suck = boss.phase === 'sugar'
      for (let i = 0; i < 30; i++) {
        const t = (now * (suck ? 0.55 : 1.4) + i * 0.618) % 1
        const far = body.radius * (1 + (suck ? 1 - t : t * 0.5) * (reach - 1))
        const a = body.angle + (((i * 7) % 30) / 15 - 1) * half
        const s = body.radius * 0.5
        veils.add(body.pos.x + Math.cos(a) * far, body.pos.y + Math.sin(a) * far, 0.5, a, s * 1.9, s * 0.35, 1, { veil: [...PULL, 0.75 * Math.sin(t * Math.PI)], hollow: [0] })
      }
    }
    veils.end()
  }

  return {
    meshes: [mud.mesh, veils.mesh, deep.mesh, scenery.mesh, rocks.mesh, food.mesh, dust.mesh],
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
      drawScenery(world, center, view)
      drawVeils(world, now)
      mud.begin()
      for (const { at, radius } of map.mud)
        if (Math.hypot(at.x - center.x, at.y - center.y) < view * 1.3 + radius) mud.add(at.x, at.y, -1.2, 0, radius * 2.24)
      mud.end()
    },
    dispose() {
      for (const b of [mud, veils, deep, dust, food, scenery, rocks]) b.dispose()
    },
  }
}
