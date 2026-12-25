import { expect, test } from 'vitest'
import { STARTER_BODY } from '../../src/core/body'
import { setBuild } from '../../src/core/world'
import { put } from '../helpers/creatures'
import { newWorld, run } from '../helpers/world'

/** Jogador na origem olhando para +x, longe do ninho e sem reposição. */
function arena(growth = 0, level = 1) {
  const w = newWorld({ growth, level })
  w.spawning = false
  w.player.pos = { x: 0, y: 0 }
  return w
}

test('o jogador engole com a boca uma presa pequena, que rende como carne', () => {
  const w = arena()
  const prey = put(w, 'pingo', { x: 0.8, y: 0 }, 0.2)
  const events = run(w, 1 / 60)
  expect(events).toContainEqual({ type: 'died', id: prey.id, by: 0 })
  expect(w.npcs).toEqual([])
  expect(w.state.growth).toBeCloseTo(2.1)
})

test('presa grande demais não é engolida', () => {
  const w = arena()
  put(w, 'virgula', { x: 0.9, y: 0 }, 0.3)
  run(w, 1 / 60)
  expect(w.npcs).toHaveLength(1)
  expect(w.state.growth).toBe(0)
})

test('encostar o corpo na presa só empurra os dois', () => {
  const w = arena()
  const prey = put(w, 'pingo', { x: 0, y: 0.3 }, 0.25)
  run(w, 1 / 60)
  expect(w.npcs).toHaveLength(1)
  expect(prey.pos.y).toBeGreaterThan(0.3)
  expect(w.player.pos.y).toBeLessThan(0)
  expect(prey.pos.y - 0.3).toBeGreaterThan(-w.player.pos.y)
})

test('a boca do gigante mata o jogador', () => {
  const w = arena()
  put(w, 'bocarra', { x: -4.4, y: 0 }, 3.6, 0)
  expect(run(w, 1 / 60)).toContainEqual({ type: 'playerDied', eaten: true })
  expect(w.player.alive).toBe(false)
})

test('o corpo do gigante só empurra', () => {
  const w = arena()
  put(w, 'bocarra', { x: 3.6, y: 0 }, 3.6, 0)
  const events = run(w, 1 / 60)
  expect(events).toEqual([])
  expect(w.player.alive).toBe(true)
  expect(w.player.pos.x).toBeLessThan(0)
})

test('o gigante também engole presas', () => {
  const w = arena()
  w.player.pos = { x: 60, y: 60 }
  const giant = put(w, 'bocarra', { x: -4.4, y: 0 }, 3.6, 0)
  const prey = put(w, 'pingo', { x: 0, y: 0 }, 0.3)
  expect(run(w, 1 / 60)).toContainEqual({ type: 'died', id: prey.id, by: giant.id })
})

test('quem só tem filtro não engole, e a presa nem foge', () => {
  const w = arena()
  setBuild(w, { body: STARTER_BODY })
  const prey = put(w, 'pingo', { x: 0.8, y: 0 }, 0.2)
  run(w, 0.5)
  expect(w.npcs).toContain(prey)
  expect(prey.mind.state).not.toBe('fugir')
})
