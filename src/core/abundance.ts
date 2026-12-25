import { BALANCE } from '../content/balance'
import { DT, STEPS_PER_SECOND } from './clock'
import { gain } from './feeding'
import { mouthPoint, statsOf } from './stats'
import { viewRadius } from './growth'
import type { AbundanceDef, AbundanceState, Creature, GameEvent, Npc, Vec2, World, SpeciesDef } from './types'
import { clamp, dist } from './vec'

/** Lado da grade do bloco, em casas, e metade do tamanho dela, em raios do bloco. */
export const BLOCK_CELLS = 96
export const BLOCK_REACH = 1.3

const cellSize = (spot: AbundanceDef) => (2 * BLOCK_REACH * spot.radius) / (BLOCK_CELLS - 1)

/** Percorre as casas da grade com a posição de cada uma em relação ao centro do bloco. */
function fill(spot: AbundanceDef, value: (x: number, y: number) => number): number[] {
  const size = cellSize(spot)
  const half = BLOCK_REACH * spot.radius
  return Array.from({ length: BLOCK_CELLS * BLOCK_CELLS }, (_, i) =>
    value((i % BLOCK_CELLS) * size - half, Math.floor(i / BLOCK_CELLS) * size - half),
  )
}

/** O bloco inteiro, meio torto. Cada casa guarda a distância até a superfície: positiva dentro, negativa fora. */
export const wholeBlock = (spot: AbundanceDef): number[] =>
  fill(spot, (x, y) => {
    const a = Math.atan2(y, x)
    const bumps = 0.07 * Math.sin(3 * a + 1) + 0.05 * Math.sin(5 * a) + 0.02 * Math.sin(9 * a + 2)
    return spot.radius * (1 + bumps) - Math.hypot(x, y)
  })

const stateOf = (world: World, spot: AbundanceDef) => world.abundances.find((a) => a.id === spot.id)!

/** Quanto resta do bloco, de 0 a 1. */
export const left = (world: World, spot: AbundanceDef) => stateOf(world, spot).solid / stateOf(world, spot).whole

const countSolid = (depth: number[]) => depth.reduce((n, d) => (d > 0 ? n + 1 : n), 0)

export function newBlock(spot: AbundanceDef): AbundanceState {
  const depth = wholeBlock(spot)
  const whole = countSolid(depth)
  return { id: spot.id, depth, whole, solid: whole, bites: 0, phase: 'cheio', awayFor: 0 }
}

/** Distância de um ponto até a superfície do bloco; negativa do lado de dentro. */
export function gapToBlock(world: World, spot: AbundanceDef, p: Vec2): number {
  const far = dist(p, spot.at)
  if (far > spot.radius * 1.25) return far - spot.radius * 1.1
  const { depth } = stateOf(world, spot)
  const x = (p.x - spot.at.x + BLOCK_REACH * spot.radius) / cellSize(spot)
  const y = (p.y - spot.at.y + BLOCK_REACH * spot.radius) / cellSize(spot)
  const [ix, iy] = [Math.floor(x), Math.floor(y)]
  const at = (dx: number, dy: number) => depth[(iy + dy) * BLOCK_CELLS + ix + dx]!
  const [tx, ty] = [x - ix, y - iy]
  const low = at(0, 0) + (at(1, 0) - at(0, 0)) * tx
  const high = at(0, 1) + (at(1, 1) - at(0, 1)) * tx
  return -(low + (high - low) * ty)
}

export const clearOfBlocks = (world: World, p: Vec2, margin: number) =>
  world.map.abundances.every((a) => gapToBlock(world, a, p) > margin)

export const isFull = (world: World, spot: AbundanceDef) => stateOf(world, spot).phase === 'cheio'

/** De 0 a 1: quanto a fartura pesa na população, crescendo antes de ela entrar na tela. */
export function presence(world: World, spot: AbundanceDef): number {
  if (!isFull(world, spot)) return 0
  const view = viewRadius(world.state.level)
  const gap = dist(spot.at, world.player.pos) - spot.radius
  return clamp((2.2 * view - gap) / (1.2 * view), 0, 1)
}

/** O que cada tipo de bloco dá de comer. */
export const FOOD_OF = { algas: 'alga', carcaca: 'carne' } as const

/** Fartura cheia mais próxima cujo cheiro chega até aqui. Carcaça não atrai quem come algas. */
export const scentOf = (world: World, from: Vec2, diet: SpeciesDef['diet']): AbundanceDef | undefined =>
  world.map.abundances
    .filter((a) => isFull(world, a) && (diet === 'carne' || a.kind === 'algas') && dist(a.at, from) <= a.radius * BALANCE.abundanceScent)
    .sort((a, b) => dist(a.at, from) - dist(b.at, from))[0]

export function updateAbundance(world: World) {
  const active = viewRadius(world.state.level) * BALANCE.activeViews
  for (const spot of world.map.abundances) {
    const state = stateOf(world, spot)
    if (state.phase === 'cheio' && left(world, spot) < BALANCE.abundanceEmpty) crumble(state, spot)
    state.awayFor = dist(spot.at, world.player.pos) > spot.radius + active ? state.awayFor + DT : 0
    if (state.awayFor < spot.regrowSeconds || !state.bites) continue
    Object.assign(state, newBlock(spot))
  }
}

/** Esgotou: os restos se desmancham e fica só o miolo duro. */
function crumble(state: AbundanceState, spot: AbundanceDef) {
  const core = spot.radius * BALANCE.blockCore
  state.depth = fill(spot, (x, y) => core - Math.hypot(x, y))
  state.solid = countSolid(state.depth)
  state.bites++
  state.phase = 'esgotado'
}

/** Além desta distância da superfície, a profundidade exata não importa para ninguém. */
const DEEP = 2

/** Tira do bloco o círculo mordido. O miolo duro nunca sai. */
export function carve(world: World, spot: AbundanceDef, at: Vec2, size: number) {
  const state = stateOf(world, spot)
  const cell = cellSize(spot)
  const half = BLOCK_REACH * spot.radius
  const core = spot.radius * BALANCE.blockCore
  const [bx, by] = [at.x - spot.at.x, at.y - spot.at.y]
  const first = (v: number) => Math.max(0, Math.floor((v - size - DEEP + half) / cell))
  const last = (v: number) => Math.min(BLOCK_CELLS - 1, Math.ceil((v + size + DEEP + half) / cell))
  for (let iy = first(by); iy <= last(by); iy++)
    for (let ix = first(bx); ix <= last(bx); ix++) {
      const i = iy * BLOCK_CELLS + ix
      const [x, y] = [ix * cell - half, iy * cell - half]
      const before = state.depth[i]!
      const cut = Math.min(before, Math.hypot(x - bx, y - by) - size)
      const after = Math.max(cut, core - Math.hypot(x, y))
      state.depth[i] = after
      if (before > 0 && after <= 0) state.solid--
    }
  state.bites++
}

/** Quem encosta a boca no bloco arranca um pedaço do tamanho dela. */
export function biteBlocks(world: World, events: GameEvent[]) {
  const { player, npcs } = world
  for (const spot of world.map.abundances) {
    if (!isFull(world, spot)) continue
    const food = FOOD_OF[spot.kind]
    for (const c of [player, ...npcs]) {
      const npc = c === player ? null : (c as Npc)
      if (!c.alive || world.tick < c.chewUntil || (npc && npc.mind.hunger < 0.3)) continue
      const mouth = statsOf(world, c).mouths.find(
        (m) => m.eats[food] > 0 && gapToBlock(world, spot, mouthPoint(c, m)) <= c.radius * m.reach,
      )
      if (!mouth) continue
      // Mordida menor que a grade não deixaria marca.
      carve(world, spot, mouthPoint(c, mouth), Math.max(c.radius * BALANCE.biteSize, cellSize(spot) * 1.3))
      c.chewUntil = world.tick + BALANCE.biteSeconds * STEPS_PER_SECOND
      if (npc) npc.mind.hunger = 0
      else gain(world, food, c.radius, mouth, events)
    }
  }
}

/** O bloco é sólido: empurra para fora, pela saída mais curta, qualquer parte do corpo que entrar nele. */
export function collideBlocks(world: World) {
  for (const spot of world.map.abundances)
    for (const c of [world.player, ...world.npcs]) {
      if (dist(c.pos, spot.at) > spot.radius * 1.2 + c.radius * 1.2) continue
      for (let part = 0; part < 3; part++) {
        const p = bodyCircles(c)[part]!
        const inside = c.radius * BALANCE.bodyCircleRadius - gapToBlock(world, spot, p)
        if (inside <= 0) continue
        const out = wayOut(world, spot, p)
        c.pos.x += out.x * inside
        c.pos.y += out.y * inside
      }
    }
}

/** Direção em que a superfície fica mais perto. */
function wayOut(world: World, spot: AbundanceDef, p: Vec2): Vec2 {
  const e = cellSize(spot) / 2
  const slope = (dx: number, dy: number) =>
    gapToBlock(world, spot, { x: p.x + dx, y: p.y + dy }) - gapToBlock(world, spot, { x: p.x - dx, y: p.y - dy })
  const [x, y] = [slope(e, 0), slope(0, e)]
  const size = Math.hypot(x, y)
  return size > 1e-6 ? { x: x / size, y: y / size } : { x: 1, y: 0 }
}

/** Os três círculos com que um corpo colide. */
export const bodyCircles = (c: Creature): Vec2[] =>
  [-1, 0, 1].map((i) => ({
    x: c.pos.x + Math.cos(c.angle) * c.radius * BALANCE.bodyCircleOffset * i,
    y: c.pos.y + Math.sin(c.angle) * c.radius * BALANCE.bodyCircleOffset * i,
  }))
