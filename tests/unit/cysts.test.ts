import { expect, test } from 'vitest'
import { GOTA } from '../../src/content/maps/gota'
import { BALANCE } from '../../src/content/balance'
import { STARTER_BODY } from '../../src/core/body'
import { takenCysts } from '../../src/core/cysts'
import { radiusForLevel } from '../../src/core/growth'
import { newPlayer } from '../../src/core/items'
import type { CystDef, GameEvent, Item, MapDef, PlayerState, World } from '../../src/core/types'
import { dist } from '../../src/core/vec'
import { createWorld } from '../../src/core/world'
import { findNaN, put } from '../helpers/creatures'
import { reachable } from '../helpers/reach'
import { EAST, EMPTY, IDLE, newWorld, run } from '../helpers/world'

const CYST: CystDef = { id: 'c', at: { x: 0, y: 0 }, radius: 1.4, part: 'nadadeira' }
const MAP: MapDef = { ...EMPTY, cysts: [CYST] }
function facing(over: Partial<PlayerState> = {}, x = -3): World {
  const w = newWorld(over, MAP)
  w.spawning = false
  w.player.pos = { x, y: 0 }
  return w
}
const types = (events: GameEvent[]) => events.map((e) => e.type)
const spare = (uid: number): Item => ({ uid, part: 'jato', tier: 'comum', bonuses: [], favorite: false, keep: false })

test('três mordidas, com meio segundo entre elas, abrem o cisto', () => {
  const w = facing({}, -2)
  const at: number[] = []
  while (w.tick < 300 && !w.cysts[0]!.open)
    for (const e of run(w, 1 / 60, EAST)) if (e.type === 'cystHit') at.push(w.tick)
  expect(w.cysts[0]).toMatchObject({ hits: 3, open: true })
  expect(at).toHaveLength(3)
  expect(at[1]! - at[0]!).toBeGreaterThanOrEqual(30)
  expect(at[2]! - at[0]!).toBeLessThan(70)
})

test('batida forte de lado também conta; encostar parado, não', () => {
  const sideways = (speed: number) => {
    const w = facing()
    w.player.pos = { x: 0, y: -1.7 }
    w.player.vel = { x: 0, y: speed }
    return types(run(w, 1 / 60, IDLE))
  }
  expect(sideways(5)).toContain('cystHit')
  expect(sideways(0)).not.toContain('cystHit')
})

test('presas não abrem cisto', () => {
  const w = facing({}, -60)
  for (let i = 0; i < 6; i++) put(w, 'virgula', { x: 2 + i, y: 0 }, 0.6, Math.PI)
  run(w, 10)
  expect(w.cysts[0]!.hits).toBe(0)
})

test('fechado é sólido; pegar a peça põe na bolsa uma vez', () => {
  const w = facing()
  const events = run(w, 0.8, EAST)
  expect(types(events)).not.toContain('cystOpened')
  expect(w.player.pos.x).toBeLessThan(-1.4)
  const rest = run(w, 5, EAST)
  expect(types(rest).filter((t) => t === 'cystOpened')).toHaveLength(1)
  const found = rest.filter((e) => e.type === 'itemFound')
  expect(found).toHaveLength(1)
  expect(w.state.items).toEqual([found[0]!.item])
  expect(w.state.items[0]).toMatchObject({ uid: 1, part: 'nadadeira' })
  expect(w.pickups).toEqual([])
  expect(w.player.pos.x).toBeGreaterThan(3)
  expect(findNaN(w)).toBeNull()
})

test('bolsa cheia: a peça fica na água e avisa de tempos em tempos; no corpo não conta', () => {
  const items = Array.from({ length: BALANCE.bagSize + 1 }, (_, i) => spare(i + 1))
  const body = { ...STARTER_BODY, parts: [...STARTER_BODY.parts, { uid: 9, part: 'jato' as const, at: { on: 'edge' as const, angle: 2 }, rot: 0, scale: 1, item: 1 }] }
  const w = facing({ items, body })
  w.cysts[0]!.open = true
  w.pickups = [{ item: spare(0), pos: { x: 0, y: 0 }, cyst: 'c' }]
  w.player.pos = { x: 0, y: 0 }
  expect(types(run(w, 9)).filter((t) => t === 'bagFull')).toHaveLength(2)
  expect(w.pickups).toHaveLength(1)
  w.state.items = items.slice(1)
  w.state.items.pop()
  w.state.body = STARTER_BODY
  expect(types(run(w, 0.1))).toContain('itemFound')
  expect(new Set(w.state.items.map((i) => i.uid)).size).toBe(BALANCE.bagSize)
})

test('só fica salvo quando a peça é pega; reaberto, vem vazio e deixa passar', () => {
  const w = facing()
  w.cysts[0]!.open = true
  w.pickups = [{ item: spare(0), pos: { x: 0, y: 0 }, cyst: 'c' }]
  expect(takenCysts(w)).toEqual([])
  w.pickups = []
  expect(takenCysts(w)).toEqual(['c'])
  const again = createWorld(MAP, newPlayer(), 1, 'n1', ['c', 'cisto-antigo'])
  expect(again.cysts).toEqual([{ id: 'c', hits: BALANCE.cystHits, open: true }])
  expect(again.pickups).toEqual([])
  again.spawning = false
  again.player.pos = { x: -3, y: 0 }
  run(again, 2, EAST)
  expect(again.player.pos.x).toBeGreaterThan(2)
})

test('na Gota, todos os cistos se alcançam depois do primeiro, e cada peça aparece duas vezes', () => {
  const home = GOTA.nests[0]!.at
  const others = GOTA.cysts.filter((c) => c.at.x !== -40)
  expect(others).toHaveLength(8)
  // O corpo chega até encostar: mede logo abaixo do cisto, não no meio dele.
  for (const c of others)
    expect(reachable(GOTA, home, { x: c.at.x, y: c.at.y - c.radius - 1.4 }, radiusForLevel(5) * BALANCE.bodyCircleRadius), c.id).toBe(true)
  const count: Record<string, number> = {}
  for (const c of GOTA.cysts) count[c.part] = (count[c.part] ?? 0) + 1
  expect(count).toEqual({ espinho: 1, nadadeira: 2, mandibula: 2, tromba: 2, jato: 2 })
  for (const c of GOTA.cysts) {
    for (const r of GOTA.rocks) if (c.at.x !== -40) expect(dist(c.at, r.at)).toBeGreaterThan(c.radius + r.radius)
    for (const n of GOTA.nests) expect(dist(c.at, n.at)).toBeGreaterThan(c.radius + n.radius)
    expect(Math.hypot(c.at.x, c.at.y) + c.radius).toBeLessThan(GOTA.radius * 0.93)
  }
})

test('o cisto do estreito tapa mesmo a passagem', () => {
  const gate = GOTA.cysts.find((c) => c.at.x === -40)!
  expect(gate).toMatchObject({ part: 'espinho', fixed: true })
  expect(reachable(GOTA, GOTA.nests[0]!.at, GOTA.nests[1]!.at, 0.31, [gate])).toBe(false)
})

test('a peça do estreito é sempre comum e nunca vira DNA', () => {
  const fixed: MapDef = { ...EMPTY, cysts: [{ ...CYST, part: 'espinho', fixed: true }] }
  for (let seed = 1; seed < 12; seed++) {
    const w = newWorld({}, fixed, seed)
    w.spawning = false
    w.player.pos = { x: -3, y: 0 }
    run(w, 5, EAST)
    expect(w.state.items[0]).toMatchObject({ part: 'espinho', tier: 'comum', bonuses: [], keep: true })
  }
})
