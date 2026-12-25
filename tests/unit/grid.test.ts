import { expect, test } from 'vitest'
import { Grid } from '../../src/core/grid'
import { nextFloat } from '../../src/core/rng'

test('acha os mesmos vizinhos que comparar com todos', () => {
  const rng = { state: 3 }
  const at = () => ({ x: nextFloat(rng) * 200 - 100, y: nextFloat(rng) * 200 - 100 })
  const items = Array.from({ length: 200 }, (_, id) => ({ id, pos: at(), radius: nextFloat(rng) * 4 }))
  const grid = new Grid<(typeof items)[number]>(8)
  grid.rebuild(items)
  for (let i = 0; i < 50; i++) {
    const p = at()
    const brute = items.filter((c) => Math.hypot(c.pos.x - p.x, c.pos.y - p.y) <= 10 + c.radius)
    const near = grid.near(p, 10).map((c) => c.id)
    expect(near.sort((a, b) => a - b)).toEqual(brute.map((c) => c.id))
  }
})
