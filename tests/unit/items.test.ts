import { expect, test } from 'vitest'
import { BONUSES } from '../../src/content/bonuses'
import { PARTS } from '../../src/content/parts'
import { STARTER_BODY } from '../../src/core/body'
import { bag, itemName, newPlayer, rollItem, STARTERS } from '../../src/core/items'
import type { Item, PartId, PlacedPart, World } from '../../src/core/types'
import { put } from '../helpers/creatures'
import { EAST, IDLE, newWorld, run } from '../helpers/world'

const ODDS = { comum: 0.4, mutante: 0.45, aberrante: 0.15 }
const FOUND = (Object.keys(PARTS) as PartId[]).filter((p) => !STARTERS.includes(p))
const isRule = (id: string) => 'rule' in BONUSES[id]!.effect

const item = (part: PartId, ...bonuses: [string, number][]): Item => ({
  uid: 5, part, tier: 'mutante', bonuses: bonuses.map(([id, value]) => ({ id, value })), favorite: false, keep: false,
})
/** Mundo com um item no corpo; a boca, se for, substitui a do começo. */
function wearing(it: Item, at: PlacedPart['at'] = { on: 'edge', angle: PARTS[it.part].eats ? 0 : 1.3 }): World {
  const placed: PlacedPart = { uid: 90, part: it.part, at, rot: 0, scale: 1, item: it.uid }
  const rest = STARTER_BODY.parts.filter((p) => !(PARTS[it.part].eats && PARTS[p.part].eats))
  const w = newWorld({ items: [it], body: { ...STARTER_BODY, parts: [placed, ...rest] } })
  w.spawning = false
  w.player.pos = { x: 0, y: 0 }
  return w
}

test('a mesma semente dá o mesmo item', () => {
  const roll = () => rollItem({ state: 7 }, 'tromba', ODDS, 1)
  expect(roll()).toEqual(roll())
})

test('dez mil sorteios ficam perto das chances pedidas', () => {
  const rng = { state: 1 }
  const count = { comum: 0, mutante: 0, aberrante: 0 }
  for (let i = 0; i < 10_000; i++) count[rollItem(rng, 'jato', ODDS, i).tier]++
  expect(count.comum / 10_000).toBeCloseTo(0.4, 1)
  expect(Math.abs(count.mutante / 10_000 - 0.45)).toBeLessThan(0.02)
  expect(Math.abs(count.aberrante / 10_000 - 0.15)).toBeLessThan(0.02)
})

test.each(FOUND)('%s: cada tipo traz os bônus certos, dentro da faixa', (part) => {
  const rng = { state: 3 }
  for (let i = 0; i < 500; i++) {
    const it = rollItem(rng, part, ODDS, i)
    expect(it.bonuses).toHaveLength({ comum: 0, mutante: 1, aberrante: 2 }[it.tier])
    expect(it.bonuses.filter((b) => isRule(b.id))).toHaveLength(it.tier === 'aberrante' ? 1 : 0)
    for (const b of it.bonuses) {
      const def = BONUSES[b.id]!
      expect(def.part).toBe(part)
      if (!def.range) continue
      expect(b.value).toBeGreaterThanOrEqual(Math.min(...def.range))
      expect(b.value).toBeLessThanOrEqual(Math.max(...def.range))
      expect(Math.round(b.value * 100) / 100).toBe(b.value)
    }
    expect(itemName(it)).not.toMatch(/undefined|null/)
  }
})

test('o nome diz o que a peça tem de diferente', () => {
  expect(itemName(item('nadadeira'))).toBe('Nadadeira')
  expect(itemName(item('nadadeira', ['agil', 0.2]))).toBe('Nadadeira ágil')
  expect(itemName(item('tromba', ['sifao', 1], ['comprida', 0.3]))).toBe('Tromba comprida com sifão')
  expect(itemName(item('tromba', ['sumiu', 1]))).toBe('Tromba')
})

test('bolsa só mostra o que não está no corpo', () => {
  const [a, b] = [item('jato'), { ...item('jato'), uid: 6 }]
  const body = { ...STARTER_BODY, parts: [...STARTER_BODY.parts, { uid: 9, part: 'jato', at: { on: 'edge', angle: 2 }, rot: 0, scale: 1, item: 5 } as PlacedPart] }
  expect(bag({ ...newPlayer(), body, items: [a, b] })).toEqual([b])
})

test('bônus de número somam ao da peça', () => {
  expect(wearing(item('nadadeira', ['agil', 0.2])).stats.turn).toBeCloseTo(1.45)
  expect(wearing(item('nadadeira', ['veloz', 0.05])).stats.speed).toBeCloseTo(1.2)
  expect(wearing(item('mandibula', ['voraz', 0.2])).stats.eats.carne).toBeCloseTo(1.2)
  expect(wearing(item('tromba', ['comprida', 0.4])).stats.mouths[0]!.reach).toBeCloseTo(0.42)
  expect(wearing(item('jato', ['longo', 0.25], ['ligeiro', -0.2])).stats.ability).toMatchObject({
    part: 'jato',
    seconds: expect.closeTo(0.5), recharge: expect.closeTo(3.2),
  })
  expect(wearing(item('nadadeira', ['sumiu', 9])).stats.turn).toBeCloseTo(1.25)
})

test('triturar engole presas maiores', () => {
  const swallows = (it: Item) => {
    const w = wearing(it)
    put(w, 'virgula', { x: 0.85, y: 0 }, 0.3)
    run(w, 1 / 60)
    return w.npcs.length === 0
  }
  expect(swallows(item('mandibula'))).toBe(false)
  expect(swallows(item('mandibula', ['triturar', 1]))).toBe(true)
})

test('sifão puxa a comida que está perto da boca', () => {
  const eaten = (it: Item) => {
    const w = wearing(it)
    w.foods = [{ id: 1, kind: 'alga', pos: { x: 1.1, y: 0 }, radius: 0.15 }]
    run(w, 1)
    return w.foods.length === 0
  }
  expect(eaten(item('tromba'))).toBe(false)
  expect(eaten(item('tromba', ['sifao', 1]))).toBe(true)
})

test('planar desliza mais longe ao soltar, sem ficar mais rápido', () => {
  const glide = (it: Item) => {
    const w = wearing(it)
    run(w, 2, EAST)
    const [from, top] = [w.player.pos.x, w.player.vel.x]
    run(w, 3, IDLE)
    return { far: w.player.pos.x - from, top }
  }
  const [plain, planing] = [glide(item('nadadeira')), glide(item('nadadeira', ['planar', 1]))]
  expect(planing.top).toBeCloseTo(plain.top)
  expect(planing.far).toBeGreaterThan(plain.far * 2)
})
