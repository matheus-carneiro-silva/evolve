import { expect, test } from 'vitest'
import type { Intent } from '../../src/core/types'
import { EAST, IDLE, newWorld as anyWorld, run } from '../helpers/world'

/** Só o jogador na água, para medir o nado sem empurrões. */
const newWorld = () => Object.assign(anyWorld(), { spawning: false })

/** Velocidade sem o que as peças somam. */
const speed = (w: ReturnType<typeof newWorld>) => Math.hypot(w.player.vel.x, w.player.vel.y) / w.stats.speed
const go = (x: number, y: number): Intent => ({ dir: { x, y }, ability: false })

test('nível 1 chega a 5 unidades por segundo', () => {
  const w = newWorld()
  run(w, 2, EAST)
  expect(speed(w)).toBeCloseTo(5, 1)
  expect(w.player.pos.x).toBeGreaterThan(-70)
})

test('sem intenção, desliza e para', () => {
  const w = newWorld()
  run(w, 2, EAST)
  run(w, 2, IDLE)
  expect(speed(w)).toBeLessThan(0.1)
})

test('meia intenção nada na metade da velocidade', () => {
  const w = newWorld()
  run(w, 3, go(0.5, 0))
  expect(speed(w)).toBeCloseTo(2.5, 1)
})

test('intenção exagerada é limitada e inválida vale zero', () => {
  const fast = newWorld()
  run(fast, 3, go(30, 40))
  expect(speed(fast)).toBeLessThanOrEqual(5.01)
  const bad = newWorld()
  run(bad, 1, go(NaN, 1))
  expect(speed(bad)).toBe(0)
  expect(bad.player.pos).toEqual({ x: -70, y: 0 })
})

test('o giro é limitado: meia-volta leva mais de meio segundo', () => {
  const w = newWorld()
  run(w, 0.5, go(-1, 0.001))
  expect(Math.abs(w.player.angle)).toBeLessThan(2.6)
  run(w, 0.5, go(-1, 0.001))
  expect(Math.abs(w.player.angle)).toBeCloseTo(Math.PI, 1)
})

test('a borda segura o jogador dentro do mapa', () => {
  const w = newWorld()
  run(w, 60, go(-0.6, 0.8))
  const d = Math.hypot(w.player.pos.x, w.player.pos.y)
  expect(d).toBeLessThanOrEqual(140)
  expect(d).toBeGreaterThan(110)
})
