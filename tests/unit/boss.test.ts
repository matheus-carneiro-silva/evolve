import { expect, test } from 'vitest'
import { GOTA } from '../../src/content/maps/gota'
import { STARTER_BODY } from '../../src/core/body'
import { canHurt } from '../../src/core/boss'
import { killPlayer } from '../../src/core/nest'
import type { GameEvent, Intent, MapDef, PlayerState, World } from '../../src/core/types'
import { dist } from '../../src/core/vec'
import { createWorld } from '../../src/core/world'
import { newPlayer } from '../../src/core/items'
import { findNaN } from '../helpers/creatures'
import { EAST, EMPTY, IDLE, newWorld, run } from '../helpers/world'

const MAP: MapDef = { ...EMPTY, boss: { id: 'bolhao', at: { x: 0, y: 0 }, radius: 16 } }
const SPIKED = { ...STARTER_BODY, parts: [...STARTER_BODY.parts, { uid: 9, part: 'espinho' as const, at: { on: 'edge' as const, angle: 0 }, rot: 0, scale: 1, item: null }] }
function lair(over: Partial<PlayerState> = {}, x = -10): World {
  const w = newWorld({ level: 5, growth: 560, body: SPIKED, ...over }, MAP)
  w.spawning = false
  w.player.pos = { x, y: 0 }
  return w
}
const phases = (events: GameEvent[]) => events.flatMap((e) => (e.type === 'bossPhase' ? [e.phase] : []))
const chief = (w: World) => w.boss!.body

test('dorme até alguém entrar na arena; depois mira, incha, investe e cansa, sempre nessa ordem', () => {
  const w = lair({}, -30)
  expect(phases(run(w, 3))).toEqual([])
  expect(w.boss!.phase).toBe('dorme')
  w.player.pos = { x: -12, y: 0 }
  const keep = (s: World): Intent => {
    s.player.hp = 100
    return IDLE
  }
  const seen = phases(run(w, 13, keep))
  expect(seen.slice(0, 5)).toEqual(['mirar', 'inflar', 'investir', 'cansado', 'mirar'])
})

test('os tempos são os combinados', () => {
  const w = lair({}, -14)
  const at: number[] = []
  for (let i = 0; i < 480; i++) {
    w.player.hp = 100
    if (phases(run(w, 1 / 60)).length) at.push(w.tick)
  }
  const gaps = at.slice(1).map((t, i) => (t - at[i]!) / 60)
  expect(gaps[0]).toBeCloseTo(1.2, 1)
  expect(gaps[1]).toBeCloseTo(0.8, 1)
  expect(gaps[2]).toBeLessThanOrEqual(1.2)
  expect(gaps[3]).toBeCloseTo(3, 1)
})

test('a investida fere muito quem não sai da frente, e nada quem sai', () => {
  const charge = (dodge: boolean) => {
    const w = lair({}, -8)
    run(w, 2)
    const { aim } = w.boss!
    if (dodge) w.player.pos = { x: -Math.sin(aim) * 9, y: Math.cos(aim) * 9 }
    w.player.hp = 100
    run(w, 1)
    return w.player.hp
  }
  expect(charge(false)).toBeLessThan(80)
  expect(charge(true)).toBe(100)
})

/** Golpe de espinho no chefe, de frente ou por trás, numa fase. */
function poke(phase: 'mirar' | 'cansado', behind: boolean) {
  const w = lair()
  const c = chief(w)
  Object.assign(w.boss!, { phase, since: 0 })
  c.angle = c.prevAngle = 0
  const side = behind ? -1 : 1
  w.player.pos = { x: side * 5, y: 0 }
  w.player.angle = w.player.prevAngle = behind ? 0 : Math.PI
  run(w, 0.8, { ...EAST, dir: { x: -side, y: 0 } })
  return 160 - c.hp
}
test('só sofre de verdade por trás, e cansado', () => {
  const real = poke('cansado', true)
  expect(real).toBeGreaterThan(5)
  expect(poke('cansado', false)).toBeLessThan(real / 5)
  expect(poke('mirar', true)).toBeLessThan(real / 5)
})

test('vencer dá DNA, cílios aberrantes na bolsa e o nível 6; ele não volta', () => {
  const w = lair({ growth: 900 })
  Object.assign(w.boss!, { phase: 'cansado', since: 0 })
  chief(w).angle = 0
  chief(w).hp = 0.5
  w.player.pos = { x: -5, y: 0 }
  w.player.angle = 0
  const events = run(w, 0.8, EAST)
  expect(events).toContainEqual({ type: 'bossDefeated', boss: 'bolhao' })
  expect(events).toContainEqual({ type: 'levelUp', level: 6 })
  expect(w.state).toMatchObject({ level: 6, growth: 540, dnaEarned: 100 })
  expect(w.state.items).toMatchObject([{ part: 'cilios', tier: 'aberrante' }])
  expect(w.boss).toBeNull()
  expect(w.npcs).toEqual([])
  expect(w.bosses).toEqual(['bolhao'])
  expect(createWorld(MAP, newPlayer(), 1, 'n1', [], ['bolhao']).boss).toBeNull()
})

test('morrer ou fugir faz ele dormir de novo, com a vida cheia', () => {
  const w = lair()
  run(w, 3)
  chief(w).hp = 20
  killPlayer(w, [])
  run(w, 6)
  expect(w.boss!.phase).toBe('dorme')
  expect(chief(w).hp).toBe(160)
  expect(dist(chief(w).pos, MAP.boss!.at)).toBeLessThan(1)
})

test('nunca sai muito da arena, nem gera número inválido', () => {
  const w = lair()
  for (let i = 0; i < 60; i++) {
    run(w, 0.5, { ...IDLE, dir: { x: Math.cos(i), y: Math.sin(i * 1.7) } })
    w.player.hp = 100
    expect(dist(chief(w)?.pos ?? { x: 0, y: 0 }, MAP.boss!.at)).toBeLessThanOrEqual(MAP.boss!.radius + 0.01)
  }
  expect(findNaN(w)).toBeNull()
})

test('sabe quem não tem com o que ferir', () => {
  expect(canHurt(newWorld({ body: STARTER_BODY }))).toBe(false)
  expect(canHurt(newWorld({ body: SPIKED }))).toBe(true)
})

test('correnteza leva quem passa na faixa, sem nunca vencer quem nada contra', () => {
  const map: MapDef = { ...EMPTY, currents: [{ from: { x: -20, y: 0 }, to: { x: 20, y: 0 }, width: 5 }] }
  const drift = (y: number, dir = 0) => {
    const w = newWorld({}, map)
    w.spawning = false
    w.player.pos = { x: 0, y }
    run(w, 2, { dir: { x: dir, y: 0 }, ability: false })
    return w.player.pos.x
  }
  expect(drift(0)).toBeGreaterThan(3)
  expect(drift(4.5)).toBeLessThan(drift(0) / 2)
  expect(drift(7)).toBe(0)
  expect(drift(0, -1)).toBeLessThan(-0.5)
})

test('a carcaça alimenta quem come carne, e só', () => {
  const spot = { id: 'c', at: { x: 0, y: 0 }, radius: 9, kind: 'carcaca' as const, crowd: 3, regrowSeconds: 180 }
  const bites = (part: 'filtro' | 'mandibula') => {
    const w = newWorld({ level: 3, growth: 150, body: { ...STARTER_BODY, parts: [{ ...STARTER_BODY.parts[0]!, part }] } }, { ...EMPTY, abundances: [spot] })
    w.spawning = false
    w.player.pos = { x: -13, y: 0 }
    return run(w, 3, EAST).filter((e) => e.type === 'ate')
  }
  expect(bites('mandibula')).toContainEqual({ type: 'ate', food: 'carne', growth: 3, dna: expect.closeTo(1.5) })
  expect(bites('filtro')).toEqual([])
})

test('na Gota, o Bolhão, a carcaça e as correntes têm lugar próprio', () => {
  const lairAt = GOTA.boss!
  const solid = [...GOTA.rocks, ...GOTA.cysts, ...GOTA.abundances, ...GOTA.nests]
  for (const s of solid) expect(dist(s.at, lairAt.at)).toBeGreaterThan(s.radius + lairAt.radius)
  expect(Math.hypot(lairAt.at.x, lairAt.at.y) + lairAt.radius).toBeLessThan(GOTA.radius * 0.95)
  expect(GOTA.abundances.map((a) => a.kind)).toEqual(['algas', 'carcaca'])
  expect(GOTA.currents.length).toBeGreaterThan(0)
  for (const { from, to, width } of GOTA.currents)
    for (let t = 0; t <= 1; t += 0.05) {
      const p = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
      for (const s of solid) expect(dist(s.at, p)).toBeGreaterThan(s.radius + width)
    }
})

test('quem morre na investida renasce parado no ninho, sem ser jogado para fora', () => {
  const w = lair({}, -8)
  run(w, 2)
  w.player.hp = 1
  const died = run(w, 1).some((e) => e.type === 'playerDied')
  expect(died).toBe(true)
  expect(Math.hypot(w.player.vel.x, w.player.vel.y)).toBeLessThan(0.5)
  run(w, 3)
  expect(w.map.nests.some((n) => dist(w.player.pos, n.at) < n.radius)).toBe(true)
})
