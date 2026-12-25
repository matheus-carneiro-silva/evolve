import type { MapDef, Vec2 } from '../../src/core/types'

const CELL = 0.5

/** Um corpo deste raio consegue nadar de um ponto a outro? Preenche a água livre como uma inundação. */
export function reachable(
  map: MapDef,
  from: Vec2,
  to: Vec2,
  bodyRadius: number,
  blockers: { at: Vec2; radius: number }[] = [],
): boolean {
  const n = Math.ceil((2 * map.radius) / CELL)
  const free = new Uint8Array(n * n)
  const at = (v: number) => Math.round((v + map.radius) / CELL)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (Math.hypot(x * CELL - map.radius, y * CELL - map.radius) < map.radius) free[y * n + x] = 1
  for (const b of [...map.rocks, ...blockers]) {
    const r = b.radius + bodyRadius
    for (let y = Math.max(0, at(b.at.y - r)); y <= Math.min(n - 1, at(b.at.y + r)); y++)
      for (let x = Math.max(0, at(b.at.x - r)); x <= Math.min(n - 1, at(b.at.x + r)); x++)
        if (Math.hypot(x * CELL - map.radius - b.at.x, y * CELL - map.radius - b.at.y) < r) free[y * n + x] = 0
  }
  const goal = at(to.y) * n + at(to.x)
  const queue = [at(from.y) * n + at(from.x)]
  while (queue.length) {
    const i = queue.pop()!
    if (!free[i]) continue
    if (i === goal) return true
    free[i] = 0
    queue.push(i + 1, i - 1, i + n, i - n)
  }
  return false
}
