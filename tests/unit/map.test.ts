import { expect, test } from 'vitest'
import { BALANCE } from '../../src/content/balance'
import { GOTA } from '../../src/content/maps/gota'
import { radiusForLevel } from '../../src/core/growth'
import { killPlayer } from '../../src/core/nest'
import type { World } from '../../src/core/types'
import { dist } from '../../src/core/vec'
import { findNaN, put } from '../helpers/creatures'
import { reachable } from '../helpers/reach'
import { newWorld, run } from '../helpers/world'

const [HOME, AWAY] = GOTA.nests.map((n) => n.at) as [{ x: number; y: number }, { x: number; y: number }]
const GATE = { x: -40, y: 0 }
const body = (radius: number) => radius * BALANCE.bodyCircleRadius
/** O quanto o corpo entra na pedra mais próxima. */
const inRock = (p: { x: number; y: number }, radius: number) =>
  Math.max(...GOTA.rocks.map((r) => r.radius + radius - dist(r.at, p)))

test('a única saída do começo é o estreito', () => {
  expect(reachable(GOTA, HOME, AWAY, body(radiusForLevel(1)), [{ at: GATE, radius: 2.2 }])).toBe(false)
  expect(reachable(GOTA, HOME, AWAY, body(radiusForLevel(1)))).toBe(true)
  expect(reachable(GOTA, HOME, AWAY, body(radiusForLevel(5)))).toBe(true)
  expect(reachable(GOTA, HOME, AWAY, body(3.6))).toBe(false)
})

test('ninhos, fartura e pedras não se misturam', () => {
  const spot = GOTA.abundances[0]!
  for (const n of GOTA.nests) {
    expect(dist(n.at, spot.at)).toBeGreaterThan(50)
    for (const r of GOTA.rocks) expect(dist(n.at, r.at)).toBeGreaterThan(n.radius + r.radius)
  }
  for (const r of GOTA.rocks) expect(dist(spot.at, r.at)).toBeGreaterThan(spot.radius * 1.5 + r.radius)
})

test.each([1, 2, 3, 4, 5])('semente %d: o gigante nunca está na área calma e nada nasce em pedra', (seed) => {
  const w = newWorld({ level: 3, growth: 150 }, GOTA, seed)
  w.tick = 60 * 60
  let giants = 0
  const known = new Set<number>()
  for (let i = 0; i < 120 * 5; i++) {
    // Passeia dos dois lados do estreito para atrair o gigante.
    w.player.pos = { x: -30 - 30 * Math.sin(i / 90), y: 14 * Math.sin(i / 37) }
    w.player.alive = true
    w.protectedUntil = w.tick + 100
    run(w, 0.2)
    for (const c of w.npcs) {
      if (c.species === 'bocarra') {
        giants++
        expect(dist(c.pos, GOTA.calm!.at)).toBeGreaterThanOrEqual(GOTA.calm!.radius)
      }
      if (!known.has(c.id)) expect(inRock(c.pos, 0)).toBeLessThan(0)
      known.add(c.id)
    }
  }
  expect(giants).toBeGreaterThan(0)
  for (const f of w.foods) expect(inRock(f.pos, 0)).toBeLessThan(0)
}, 30_000)

function near(rock = GOTA.rocks[0]!): World {
  const w = newWorld({}, { ...GOTA, abundances: [] })
  w.spawning = false
  const d = Math.hypot(rock.at.x - GOTA.calm!.at.x, rock.at.y)
  const inward = { x: (GOTA.calm!.at.x - rock.at.x) / d, y: -rock.at.y / d }
  w.player.pos = { x: rock.at.x + inward.x * 8, y: rock.at.y + inward.y * 8 }
  return w
}

test('ninguém atravessa pedra, nem com jato', () => {
  const rock = GOTA.rocks[4]!
  const w = near(rock)
  w.stats = { ...w.stats, speed: 1.6, ability: { part: 'jato', seconds: 0.6, recharge: 0.5 } }
  run(w, 4, (s) => {
    const a = Math.atan2(rock.at.y - s.player.pos.y, rock.at.x - s.player.pos.x)
    expect(inRock(s.player.pos, 0)).toBeLessThan(0)
    return { dir: { x: Math.cos(a), y: Math.sin(a) }, ability: true }
  })
  expect(dist(w.player.pos, GOTA.calm!.at)).toBeLessThan(GOTA.calm!.radius)
})

test('espremido entre a pedra e outro corpo, nada vira número inválido', () => {
  const rock = GOTA.rocks[4]!
  const w = near(rock)
  put(w, 'virgula', { ...rock.at }, 0.8)
  put(w, 'virgula', { ...w.player.pos }, 0.8)
  run(w, 2, { dir: { x: 1, y: 0 }, ability: false })
  expect(findNaN(w)).toBeNull()
})

test('o segundo ninho vira o lugar de renascer', () => {
  const w = newWorld({}, GOTA)
  w.spawning = false
  w.player.pos = { ...AWAY }
  expect(run(w, 0.1)).toContainEqual({ type: 'nest', nest: 'n2' })
  w.player.pos = { x: 20, y: -60 }
  killPlayer(w, [])
  run(w, 2)
  expect(dist(w.player.pos, AWAY)).toBeLessThan(1)
})
