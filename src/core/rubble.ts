import { BALANCE } from '../content/balance'
import { bodyCircles } from './abundance'
import { DT } from './clock'
import { pushOut } from './rocks'
import type { MapDef, World } from './types'
import { dist } from './vec'

export const newRubble = ({ loose }: MapDef): World['rubble'] => loose.map((r) => ({ ...r, at: { ...r.at }, vel: { x: 0, y: 0 } }))

/** Pedras soltas: deslizam, param, e saem da frente de quem as empurra, sem deixar a arena. */
export function updateRubble(world: World) {
  const { rubble, player, map } = world
  if (!rubble.length) return
  const slow = Math.exp(-BALANCE.rubbleDrag * DT)
  for (const rock of rubble) {
    rock.vel.x *= slow
    rock.vel.y *= slow
    rock.at.x += rock.vel.x * DT
    rock.at.y += rock.vel.y * DT
    const limit = rock.radius + player.radius * BALANCE.bodyCircleRadius
    if (player.alive)
      for (const p of bodyCircles(player)) {
        const d = dist(p, rock.at)
        if (d >= limit) continue
        const [nx, ny] = d > 1e-6 ? [(rock.at.x - p.x) / d, (rock.at.y - p.y) / d] : [1, 0]
        rock.at.x = p.x + nx * limit
        rock.at.y = p.y + ny * limit
        // Ganha o embalo de quem empurrou, para seguir um pouco sozinha.
        const push = Math.max(0, player.vel.x * nx + player.vel.y * ny)
        rock.vel = { x: nx * push, y: ny * push }
      }
    for (const other of rubble) {
      const d = dist(rock.at, other.at)
      if (other === rock || d >= rock.radius + other.radius || d < 1e-6) continue
      const by = (rock.radius + other.radius - d) / 2 / d
      const [x, y] = [(other.at.x - rock.at.x) * by, (other.at.y - rock.at.y) * by]
      rock.at.x -= x
      rock.at.y -= y
      other.at.x += x
      other.at.y += y
    }
  }
  for (const rock of rubble) {
    const home = map.boss ?? { at: { x: 0, y: 0 }, radius: map.radius }
    const d = dist(rock.at, home.at)
    if (d > home.radius) {
      rock.at.x = home.at.x + ((rock.at.x - home.at.x) / d) * home.radius
      rock.at.y = home.at.y + ((rock.at.y - home.at.y) / d) * home.radius
    }
    for (const c of [player, ...world.npcs]) if (c !== world.boss?.body) pushOut(c, rock)
  }
}
