import { expect, test } from 'vitest'
import { dist } from '../../src/core/vec'
import { put } from '../helpers/creatures'
import { EAST, IDLE, newWorld, run } from '../helpers/world'

const NEST = { x: -70, y: 0 }

test('renasce no ninho em 1,2 s sem perder nada', () => {
  const w = newWorld({ growth: 70, level: 3, dnaEarned: 66 })
  w.spawning = false
  w.player.pos = { x: 0, y: 0 }
  put(w, 'bocarra', { x: -4.7, y: 0 }, 3.6, 0)
  expect(run(w, 1 / 60)).toContainEqual({ type: 'playerDied' })
  const events = run(w, 72 / 60, EAST)
  expect(events).toContainEqual({ type: 'respawned' })
  expect(w.player.alive).toBe(true)
  expect(dist(w.player.pos, NEST)).toBeLessThan(1)
  expect(w.state).toMatchObject({ growth: 70, level: 3, dnaEarned: 66 })
})

test('morto não come, não anda e não morre de novo', () => {
  const w = newWorld()
  w.spawning = false
  w.player.pos = { x: 0, y: 0 }
  put(w, 'bocarra', { x: -4.4, y: 0 }, 3.6, 0)
  run(w, 1 / 60)
  w.foods = [{ id: 9, kind: 'alga', pos: { x: 0.7, y: 0 }, radius: 0.2, source: null }]
  expect(run(w, 0.5, EAST).filter((e) => e.type !== 'died')).toEqual([])
  expect(w.player.pos).toEqual({ x: 0, y: 0 })
})

test('gigante em cima do ninho: o jogador renasce, sobrevive parado e o gigante sai', () => {
  const w = newWorld()
  w.spawning = false
  const giant = put(w, 'bocarra', { x: -74.4, y: 0 }, 3.6, 0)
  const events = run(w, 10, IDLE)
  expect(events.filter((e) => e.type === 'playerDied')).toEqual([])
  expect(w.player.alive).toBe(true)
  expect(dist(giant.pos, NEST)).toBeGreaterThan(8)
})

test('entrar no ninho avisa uma vez por visita', () => {
  const w = newWorld()
  w.spawning = false
  w.player.pos = { x: -85, y: 0 }
  const events = run(w, 6, (world) => (world.player.pos.x < -70 ? EAST : IDLE))
  expect(events.filter((e) => e.type === 'nest')).toEqual([{ type: 'nest', nest: 'n1' }])
})
