import { BALANCE } from '../../src/content/balance'
import { isFull } from '../../src/core/abundance'
import { inMud } from '../../src/core/senses'
import type { Circle, Vec2, World } from '../../src/core/types'
import { dist } from '../../src/core/vec'

const CELL = 12

/** Tudo o que é sólido agora, menos o próprio destino. */
const solids = (world: World, goal: Vec2): Circle[] => [
  ...world.map.rocks,
  ...world.map.cysts.filter((c) => dist(c.at, goal) > 1 && !world.cysts.find((s) => s.id === c.id)!.open),
  ...world.map.abundances.filter((a) => dist(a.at, goal) > 1).map((a) => ({ at: a.at, radius: a.radius * (isFull(world, a) ? 1.15 : BALANCE.blockCore) })),
]

/** Dá para ir em linha reta sem raspar em nada? */
export function clearPath(world: World, to: Vec2): boolean {
  const { pos, radius } = world.player
  const [dx, dy] = [to.x - pos.x, to.y - pos.y]
  const size = dx * dx + dy * dy || 1
  return solids(world, to).every(({ at, radius: r }) => {
    const t = Math.max(0, Math.min(1, ((at.x - pos.x) * dx + (at.y - pos.y) * dy) / size))
    return dist(at, { x: pos.x + dx * t, y: pos.y + dy * t }) > r + radius * 0.65
  })
}

/** Passos de cada casa do mapa até o destino, contornando pedras, lama e a arena do chefe. */
function flood(world: World, goal: Vec2): Float64Array {
  const { map, player, boss } = world
  const n = Math.ceil((2 * map.radius) / CELL)
  const at = (x: number, y: number): Vec2 => ({ x: x * CELL - map.radius, y: y * CELL - map.radius })
  const avoid = [
    ...solids(world, goal).map((s) => ({ at: s.at, radius: s.radius + player.radius * 0.7 })),
    ...(inMud(world, goal) ? [] : map.mud),
    ...(boss && dist(map.boss!.at, goal) > map.boss!.radius ? [map.boss!] : []),
  ]
  const cost = Array.from({ length: n * n }, (_, i) => {
    const p = at(i % n, Math.floor(i / n))
    if (Math.hypot(p.x, p.y) > map.radius * 0.93) return Infinity
    return avoid.some((s) => dist(s.at, p) < s.radius) ? 40 : 1
  })
  const steps = new Float64Array(n * n).fill(Infinity)
  const start = Math.round((goal.y + map.radius) / CELL) * n + Math.round((goal.x + map.radius) / CELL)
  steps[start] = 0
  // Filas por custo: a água livre primeiro, o que é ruim só se não houver outro jeito.
  const queue: number[][] = [[start]]
  for (let d = 0; d < queue.length; d++)
    for (const i of queue[d] ?? []) {
      if (steps[i]! < d) continue
      for (const j of [i + 1, i - 1, i + n, i - n]) {
        const next = d + (cost[j] ?? Infinity)
        if (!(next < steps[j]!)) continue
        steps[j] = next
        ;(queue[next] ??= []).push(j)
      }
    }
  return steps
}

const known = new WeakMap<World, Map<string, Float64Array>>()

/** O próximo ponto a mirar para chegar a um lugar longe. */
export function wayTo(world: World, goal: Vec2): Vec2 {
  const { map, player } = world
  if (clearPath(world, goal) && dist(goal, player.pos) < player.radius * 20) return goal
  if (!known.has(world)) known.set(world, new Map())
  const fields = known.get(world)!
  const key = [goal.x, goal.y, world.state.level, world.cysts.filter((c) => c.open).length, !world.boss].join()
  if (!fields.has(key)) fields.set(key, flood(world, goal))
  const steps = fields.get(key)!
  const n = Math.ceil((2 * map.radius) / CELL)
  let [x, y] = [Math.round((player.pos.x + map.radius) / CELL), Math.round((player.pos.y + map.radius) / CELL)]
  let aim = goal
  // Desce algumas casas e mira na mais distante que ainda está à vista.
  for (let i = 0; i < 6; i++) {
    let best = [x, y]
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) if (steps[(y + b) * n + x + a]! < steps[best[1]! * n + best[0]!]!) best = [x + a, y + b]
    ;[x, y] = best as [number, number]
    const p = { x: x * CELL - map.radius, y: y * CELL - map.radius }
    if (i > 0 && !clearPath(world, p)) break
    aim = p
  }
  return aim
}
