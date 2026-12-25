import { expect, test } from 'vitest'
import { GOTA } from '../../src/content/maps/gota'
import { between } from '../../src/core/rng'
import { step } from '../../src/core/step'
import type { Intent, World } from '../../src/core/types'
import { findNaN } from '../helpers/creatures'
import { newWorld } from '../helpers/world'

/** Dez minutos de jogo trocando de direção ao acaso. */
function play(seed: number, check?: (w: World) => void): World {
  const w = newWorld({}, GOTA, seed)
  const rng = { state: seed * 7919 }
  let intent: Intent = { dir: { x: 1, y: 0 }, ability: false }
  for (let i = 0; i < 36_000; i++) {
    if (i % 90 === 0) {
      const a = between(rng, 0, 2 * Math.PI)
      intent = { dir: { x: Math.cos(a), y: Math.sin(a) }, ability: false }
    }
    step(w, intent)
    if (i % 60 === 0) check?.(w)
  }
  return w
}

test.each([1, 2, 3])('10 min com a semente %i: tudo válido e dentro dos limites', (seed) => {
  const w = play(seed, (world) => {
    expect(world.npcs.length).toBeLessThanOrEqual(60)
    expect(world.foods.length).toBeLessThanOrEqual(250)
    expect(findNaN(world)).toBeNull()
    expect(Math.hypot(world.player.pos.x, world.player.pos.y)).toBeLessThanOrEqual(140.01)
  })
  expect(w.state.growth).toBeGreaterThan(0)
})

test('mesma semente e mesmas entradas dão o mesmo mundo', () => {
  expect(play(4)).toEqual(play(4))
})
