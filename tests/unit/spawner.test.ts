import { SPECIES } from '../../src/content/species'
import { GOTA } from '../../src/content/maps/gota'
import type { Intent, World } from '../../src/core/types'
import { expect, test } from 'vitest'
import { viewRadius } from '../../src/core/growth'
import { canEngulf } from '../../src/core/growth'
import { step } from '../../src/core/step'
import { dist } from '../../src/core/vec'
import { put } from '../helpers/creatures'
import { EAST, IDLE, newWorld, run } from '../helpers/world'

test('criaturas nascem fora da tela e somem longe do jogador', () => {
  const w = newWorld()
  const seen = new Set<number>()
  for (let i = 0; i < 1800; i++) {
    step(w, EAST)
    for (const c of w.npcs) {
      const d = dist(c.pos, w.player.pos)
      if (!seen.has(c.id)) expect(d).toBeGreaterThan(viewRadius(1))
      expect(d).toBeLessThanOrEqual(3 * viewRadius(1) + 1)
      seen.add(c.id)
    }
  }
  expect(seen.size).toBeGreaterThan(10)
})

test('água aberta fica com cerca de 10 criaturas', () => {
  const w = newWorld()
  run(w, 10)
  expect(w.npcs.length).toBeGreaterThanOrEqual(8)
  expect(w.npcs.length).toBeLessThanOrEqual(10)
})

test('o gigante só aparece depois de 40 s, e é um só', () => {
  const w = newWorld()
  const giants = () => w.npcs.filter((c) => c.species === 'bocarra').length
  run(w, 39)
  expect(giants()).toBe(0)
  run(w, 5)
  expect(giants()).toBe(1)
})

test.each([1, 2, 3, 4, 5])('no nível %i as presas novas cabem na boca do jogador', (level) => {
  const w = newWorld({ level })
  run(w, 5)
  const prey = w.npcs.filter((c) => SPECIES[c.species].role === 'presa')
  expect(prey.length).toBeGreaterThan(4)
  for (const c of prey) expect(canEngulf(w.player.radius, c.radius)).toBe(true)
})

test('presa foge de quem pode engoli-la, afastando-se', () => {
  const w = newWorld()
  w.spawning = false
  w.player.pos = { x: 0, y: 0 }
  const prey = put(w, 'pingo', { x: 2.5, y: 0 }, 0.2, Math.PI)
  run(w, 0.2)
  expect(prey.mind.state).toBe('fugir')
  run(w, 1.5)
  expect(prey.pos.x).toBeGreaterThan(3)
})

test('fora da fuga, um estado dura pelo menos 0,6 s', () => {
  const w = newWorld()
  const last = new Map<number, { state: string; tick: number }>()
  for (let i = 0; i < 3600; i++) {
    step(w, IDLE)
    for (const c of w.npcs) {
      const before = last.get(c.id)
      if (before?.state === c.mind.state) continue
      if (before && before.state !== 'fugir' && c.mind.state !== 'fugir')
        expect(i - before.tick).toBeGreaterThanOrEqual(36)
      last.set(c.id, { state: c.mind.state, tick: i })
    }
  }
})

test('o gigante desiste: fugir em linha reta sempre salva', () => {
  const w = newWorld()
  w.spawning = false
  w.player.pos = { x: -50, y: 0 }
  put(w, 'bocarra', { x: -58, y: 0 }, 3.6, 0)
  expect(run(w, 20, EAST).filter((e) => e.type === 'playerDied')).toEqual([])
})

test.each([1, 2, 3])('na área calma, no nível %i, as presas continuam aparecendo depois de minutos', (level) => {
  const w = newWorld({ level, growth: [0, 60, 160][level - 1]! }, GOTA)
  const around = (s: World): Intent => {
    const a = s.tick / 200
    const goal = { x: -92 + 9 * Math.cos(a), y: 9 * Math.sin(a) }
    const [dx, dy] = [goal.x - s.player.pos.x, goal.y - s.player.pos.y]
    const d = Math.hypot(dx, dy) || 1
    return { dir: { x: dx / d, y: dy / d }, ability: false }
  }
  run(w, 90, around)
  for (let i = 0; i < 6; i++) {
    run(w, 10, around)
    expect(w.npcs.filter((c) => c.species !== 'bocarra').length).toBeGreaterThanOrEqual(5)
  }
})

const rivals = (w: World) => w.npcs.filter((c) => c.species === 'espeto' || c.species === 'mordisco')
test('fora da área calma aparecem rivais do tamanho do jogador, poucos; dentro, nenhum', () => {
  const out = newWorld({ level: 3, growth: 160 })
  const sizes: number[] = []
  for (let i = 0; i < 60; i++) {
    run(out, 1, { dir: { x: Math.cos(i / 9), y: Math.sin(i / 9) }, ability: false })
    out.player.hp = 100
    expect(rivals(out).length).toBeLessThanOrEqual(3)
    sizes.push(...rivals(out).map((c) => c.radius / out.player.radius))
  }
  expect(sizes.length).toBeGreaterThan(40)
  expect(Math.min(...sizes)).toBeGreaterThan(0.84)
  expect(Math.max(...sizes)).toBeLessThan(1.16)
  const calm = newWorld({}, GOTA)
  for (let i = 0; i < 30; i++) {
    run(calm, 1)
    for (const c of rivals(calm)) expect(dist(c.pos, GOTA.calm!.at)).toBeGreaterThanOrEqual(GOTA.calm!.radius)
  }
})

test('cisto com guardião: ele nasce ali, fica perto e ataca quem chega', () => {
  const guarded = { id: 'g', at: { x: 0, y: 0 }, radius: 1.4, part: 'jato' as const, guard: 'mordisco' as const }
  const w = newWorld({ level: 2 }, { ...GOTA, abundances: [], rocks: [], calm: null, boss: null, currents: [], cysts: [guarded] })
  w.player.pos = { x: 20, y: 0 }
  w.tick = 1
  run(w, 5)
  const guard = w.npcs.filter((c) => c.mind.guard === 'g')
  expect(guard).toHaveLength(1)
  run(w, 10)
  expect(dist(guard[0]!.pos, guarded.at)).toBeLessThan(9)
  w.protectedUntil = 0
  run(w, 3, (s) => ({ dir: { x: s.player.pos.x > 4 ? -1 : 0, y: 0 }, ability: false }))
  expect(guard[0]!.mind.state).toBe('lutar')
})
