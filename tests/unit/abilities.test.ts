import { expect, test } from 'vitest'
import { STARTER_BODY } from '../../src/core/body'
import type { Intent, Item, World } from '../../src/core/types'
import { GOTA } from '../../src/content/maps/gota'
import { gapToBlock } from '../../src/core/abundance'
import { put } from '../helpers/creatures'
import { EAST, EMPTY, IDLE, newWorld, run } from '../helpers/world'

const PRESS: Intent = { dir: { x: 0, y: 0 }, ability: true }
const jet: Item = { uid: 1, part: 'jato', tier: 'comum', bonuses: [], favorite: false, keep: false }
function jetter(item: Item | null = jet, map = EMPTY): World {
  const parts = [...STARTER_BODY.parts]
  if (item) parts.push({ uid: 9, part: 'jato', at: { on: 'edge', angle: 2.5 }, rot: 0, scale: 1, item: item.uid })
  const w = newWorld({ items: item ? [item] : [], body: { ...STARTER_BODY, parts } }, map)
  w.spawning = false
  w.player.pos = { x: 0, y: 0 }
  return w
}

test('o jato dispara para onde a criatura olha, a três vezes a velocidade, por 0,4 s', () => {
  const w = jetter()
  w.player.angle = Math.PI / 2
  const events = run(w, 1 / 60, PRESS)
  expect(events).toContainEqual({ type: 'abilityUsed', part: 'jato' })
  run(w, 0.3, EAST)
  expect(w.player.vel.y).toBeCloseTo(5 * w.stats.speed * 3, 1)
  expect(w.player.vel.x).toBeCloseTo(0, 1)
  run(w, 1.5)
  expect(Math.hypot(w.player.vel.x, w.player.vel.y)).toBeLessThan(1)
})

test('recarrega em 4 s, e apertar antes não fica guardado', () => {
  const w = jetter()
  const uses = (seconds: number, i: Intent) => run(w, seconds, i).filter((e) => e.type === 'abilityUsed').length
  expect(uses(1 / 60, PRESS)).toBe(1)
  expect(uses(3.9, PRESS)).toBe(0)
  expect(uses(1, IDLE)).toBe(0)
  expect(uses(1 / 60, PRESS)).toBe(1)
})

test('sem jato no corpo, ou engolido, apertar não faz nada', () => {
  const plain = jetter(null)
  expect(run(plain, 0.5, PRESS)).toEqual([])
  expect(plain.player.pos).toEqual({ x: 0, y: 0 })
  const dead = jetter()
  dead.player.alive = false
  dead.respawnAt = 9999
  expect(run(dead, 0.5, PRESS)).toEqual([])
})

test('nem com jato se atravessa a borda ou o bloco', () => {
  const edge = jetter()
  edge.player.pos = { x: 135, y: 0 }
  run(edge, 5, { ...EAST, ability: true })
  expect(edge.player.pos.x).toBeLessThanOrEqual(140)
  const spot = GOTA.abundances[0]!
  const w = jetter(jet, GOTA)
  w.player.pos = { x: spot.at.x - spot.radius - 2, y: spot.at.y }
  run(w, 1, { ...EAST, ability: true })
  expect(w.player.pos.x).toBeLessThan(spot.at.x)
  expect(gapToBlock(w, spot, w.player.pos)).toBeGreaterThan(0)
})

test('esguicho empurra só quem está atrás e perto', () => {
  const w = jetter({ ...jet, bonuses: [{ id: 'esguicho', value: 1 }] })
  const behind = put(w, 'virgula', { x: -1.2, y: 0 }, 0.4)
  const ahead = put(w, 'virgula', { x: 1.6, y: 0 }, 0.4)
  const far = put(w, 'virgula', { x: -4, y: 0 }, 0.4)
  run(w, 1 / 60, PRESS)
  expect(behind.vel.x).toBeLessThan(-3)
  expect(Math.abs(ahead.vel.x)).toBeLessThan(1)
  expect(Math.abs(far.vel.x)).toBeLessThan(1)
})

test('jato faminto: comer adianta a recarga em 1 segundo, sem passar do agora', () => {
  const w = jetter()
  w.stats.rules = new Set(['jato-faminto'])
  run(w, 1 / 60, PRESS)
  const before = w.ability.readyAt
  const feed = () => {
    w.foods.push({ id: 5, kind: 'alga', pos: { ...w.player.pos, x: w.player.pos.x + 0.6 }, radius: 0.3 })
    run(w, 1 / 60)
  }
  feed()
  expect(w.ability.readyAt).toBe(before - 60)
  for (let i = 0; i < 6; i++) feed()
  expect(w.ability.readyAt).toBeGreaterThanOrEqual(w.tick - 8)
  expect(w.ability.readyAt).toBeLessThanOrEqual(w.tick)
})
