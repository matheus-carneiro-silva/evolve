import type { Intent, Vec2, World } from '../../src/core/types'
import { canEngulf, viewRadius } from '../../src/core/growth'
import { dist } from '../../src/core/vec'

/** Joga como alguém distraído: vai à comida ou presa mais próxima que enxerga e foge do gigante. */
export function botIntent(world: World): Intent {
  const { player } = world
  const toward = (p: Vec2, sign = 1): Intent => {
    const d = dist(p, player.pos) || 1
    return {
      dir: { x: (sign * (p.x - player.pos.x)) / d, y: (sign * (p.y - player.pos.y)) / d },
      ability: false,
    }
  }
  const giant = world.npcs.find((c) => c.species === 'bocarra')
  if (giant && dist(giant.pos, player.pos) < giant.radius * 2.2 + player.radius * 6) return toward(giant.pos, -1)

  const sight = viewRadius(world.state.level) * 0.8
  const prey = world.npcs.filter((c) => canEngulf(player.radius, c.radius))
  const target = [...world.foods, ...prey]
    .filter((f) => dist(f.pos, player.pos) < sight)
    .sort((a, b) => dist(a.pos, player.pos) - dist(b.pos, player.pos))[0]
  // Sem nada à vista, cruza o mapa rumo à fartura.
  return toward(target?.pos ?? { x: 45, y: 35 })
}
