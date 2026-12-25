import { expect, test } from 'vitest'
import { GOTA } from '../../src/content/maps/gota'
import { carve, gapToBlock, left } from '../../src/core/abundance'
import { spawnTarget } from '../../src/core/spawner'
import type { GameEvent, World } from '../../src/core/types'
import { dist } from '../../src/core/vec'
import { put } from '../helpers/creatures'
import { EAST, newWorld, run } from '../helpers/world'

const SPOT = GOTA.abundances[0]!
const A1 = SPOT.at
const at = (x: number, y: number, level = 1): World => {
  const w = newWorld({ level }, GOTA)
  w.player.pos = { x, y }
  return w
}
/** Encosta o jogador no lado oeste do bloco, virado para ele. */
const lean = (w: World) => {
  let x = A1.x - 14
  while (gapToBlock(w, SPOT, { x, y: A1.y }) > 0) x += 0.02
  w.player.pos = { x: x - w.player.radius * 1.25, y: A1.y }
  w.player.angle = 0
}
const facing = (level = 1): World => {
  const w = at(0, 0, level)
  w.spawning = false
  w.protectedUntil = 1e9
  lean(w)
  return w
}
const block = (w: World) => w.abundances[0]!
const push = EAST
const bites = (events: GameEvent[]) => events.filter((e) => e.type === 'ate').length
/** Come o bloco pela beirada, até sobrar no máximo esta fração. */
const eatDownTo = (w: World, share: number) => {
  for (let r = SPOT.radius * 1.2; left(w, SPOT) > share; r -= 0.1)
    for (let a = 0; a < 6.3; a += 0.1) carve(w, SPOT, { x: A1.x + Math.cos(a) * r, y: A1.y + Math.sin(a) * r }, 1)
}

test('o ponto começa como um bloco inteiro e sólido', () => {
  const w = at(0, 0)
  expect(left(w, SPOT)).toBeCloseTo(1)
  expect(gapToBlock(w, SPOT, A1)).toBeLessThan(-SPOT.radius * 0.7)
  expect(gapToBlock(w, SPOT, { x: A1.x + SPOT.radius * 1.5, y: A1.y })).toBeGreaterThan(0)
})

test('morder dá alimento e tira um pedaço só onde a boca tocou', () => {
  const w = facing()
  const before = [...block(w).depth]
  const events = run(w, 0.2, push)
  expect(bites(events)).toBe(1)
  expect(w.state.growth).toBeGreaterThan(0)
  const side = Math.sqrt(before.length)
  const gone = before.flatMap((d, i) => (d > 0 && block(w).depth[i]! <= 0 ? [i] : []))
  expect(gone.length).toBeGreaterThan(0)
  for (const i of gone) {
    const cell = (2 * 1.3 * SPOT.radius) / (side - 1)
    const x = A1.x - 1.3 * SPOT.radius + (i % side) * cell
    const y = A1.y - 1.3 * SPOT.radius + Math.floor(i / side) * cell
    expect(dist({ x, y }, w.player.pos)).toBeLessThan(w.player.radius * 3)
  }
})

test('o jogador cabe no buraco que cavou e segue comendo para dentro', () => {
  const w = facing(3)
  const from = w.player.pos.x
  run(w, 12, push)
  expect(w.player.pos.x - from).toBeGreaterThan(2)
  expect(gapToBlock(w, SPOT, w.player.pos)).toBeGreaterThan(0)
})

test('cada mordida leva meio segundo', () => {
  const events = run(facing(), 5, push)
  expect(bites(events)).toBeGreaterThanOrEqual(8)
  expect(bites(events)).toBeLessThanOrEqual(11)
})

test('de costas para o bloco não morde', () => {
  const w = facing()
  w.player.angle = Math.PI
  expect(bites(run(w, 1))).toBe(0)
})

test('criatura maior arranca pedaço maior', () => {
  const eaten = (level: number) => {
    const w = facing(level)
    run(w, 0.2, push)
    return 1 - left(w, SPOT)
  }
  expect(eaten(5)).toBeGreaterThan(eaten(1) * 4)
})

test('ninguém atravessa o bloco', () => {
  const w = facing()
  const prey = put(w, 'pingo', { x: A1.x, y: A1.y + 1 }, 0.3)
  run(w, 1, push)
  expect(gapToBlock(w, SPOT, w.player.pos)).toBeGreaterThan(0)
  expect(gapToBlock(w, SPOT, prey.pos)).toBeGreaterThan(0)
})

test('presa com fome vai até o bloco e também morde', () => {
  const w = at(-70, 0)
  w.spawning = false
  const prey = put(w, 'pingo', { x: A1.x, y: A1.y - 30 }, 0.2)
  prey.mind.hunger = 1
  run(w, 1)
  expect(prey.mind.state).toBe('fartura')
  run(w, 25)
  expect(left(w, SPOT)).toBeLessThan(1)
  expect(dist(prey.pos, A1)).toBeLessThan(SPOT.radius * 2.5)
})

test('presa saciada, ou com o bloco esgotado, não vai', () => {
  for (const [hunger, phase] of [[0, 'cheio'], [1, 'esgotado']] as const) {
    const w = at(-70, 0)
    w.spawning = false
    const prey = put(w, 'pingo', { x: A1.x, y: A1.y - 30 }, 0.2)
    prey.mind.hunger = hunger
    block(w).phase = phase
    run(w, 1)
    expect(prey.mind.state).toBe('passear')
  }
})

test('o bloco atrai mais gente que a água aberta, até 60', () => {
  expect(spawnTarget(at(-70, 0))).toBe(10)
  const w = at(A1.x - 12, A1.y)
  expect(spawnTarget(w)).toBe(18)
  w.map = { ...GOTA, abundances: [{ ...SPOT, crowd: 50 }] }
  expect(spawnTarget(w)).toBe(60)
})

test('quase todo comido, esgota: não dá mais alimento e a multidão se dispersa', () => {
  const w = facing()
  eatDownTo(w, 0.2)
  run(w, 1 / 60)
  expect(block(w).phase).toBe('cheio')
  eatDownTo(w, 0.14)
  lean(w)
  expect(bites(run(w, 1, push))).toBe(0)
  expect(block(w).phase).toBe('esgotado')
  expect(spawnTarget(w)).toBe(10)
})

test('ao esgotar, os restos se desmancham e fica só o miolo', () => {
  const w = at(0, 0)
  w.spawning = false
  eatDownTo(w, 0.14)
  carve(w, SPOT, { x: A1.x, y: A1.y + 5 }, 1)
  run(w, 1 / 60)
  for (let a = 0; a < 6.3; a += 0.1)
    for (let r = SPOT.radius * 0.35; r < SPOT.radius * 1.2; r += 0.2)
      expect(gapToBlock(w, SPOT, { x: A1.x + Math.cos(a) * r, y: A1.y + Math.sin(a) * r })).toBeGreaterThan(0)
  expect(gapToBlock(w, SPOT, A1)).toBeLessThan(0)
})

test('só cresce de novo com o jogador longe por 180 s', () => {
  const near = at(A1.x - 12, A1.y)
  near.spawning = false
  eatDownTo(near, 0.14)
  run(near, 200)
  expect(block(near).phase).toBe('esgotado')

  const far = at(-70, 0)
  far.spawning = false
  eatDownTo(far, 0.14)
  run(far, 178)
  expect(left(far, SPOT)).toBeLessThan(0.15)
  run(far, 3)
  expect(left(far, SPOT)).toBeCloseTo(1)
  expect(block(far).phase).toBe('cheio')
})

test('nada nasce dentro do bloco', () => {
  for (const level of [1, 3, 5]) {
    const w = at(A1.x - 14, A1.y, level)
    w.protectedUntil = 1e9
    for (let i = 0; i < 20; i++) {
      run(w, 0.5)
      for (const f of w.foods) expect(gapToBlock(w, SPOT, f.pos)).toBeGreaterThan(0)
      for (const c of w.npcs) expect(gapToBlock(w, SPOT, c.pos)).toBeGreaterThan(0)
    }
  }
})

test('migalhas ficam mais juntas perto do bloco', () => {
  const foods = [1, 2, 3, 4, 5, 6].flatMap((seed) => {
    const w = newWorld({ level: 3 }, GOTA, seed)
    w.player.pos = { x: A1.x - 30, y: A1.y }
    run(w, 5)
    return w.foods
  })
  const density = (min: number, max: number) =>
    foods.filter((f) => dist(f.pos, A1) >= min && dist(f.pos, A1) < max).length / (max ** 2 - min ** 2)
  expect(density(10, 26)).toBeGreaterThan(density(40, 54) * 1.3)
})

test('o bloco fica longe dos ninhos', () => {
  for (const a of GOTA.abundances)
    for (const n of GOTA.nests) expect(dist(a.at, n.at)).toBeGreaterThan(3 * (a.radius + n.radius))
})
