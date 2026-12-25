import type { Intent, Vec2, World } from '../../src/core/types'
import { canEngulf, viewRadius } from '../../src/core/growth'
import { inCalm } from '../../src/core/rocks'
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
  const calm = inCalm(world, player.pos)
  const prey = world.stats.eats.carne ? world.npcs.filter((c) => canEngulf(player.radius, c.radius)) : []
  const target = [...world.foods, ...prey]
    // O que está do outro lado do muro não conta.
    .filter((f) => dist(f.pos, player.pos) < sight && inCalm(world, f.pos) === calm)
    .sort((a, b) => dist(a.pos, player.pos) - dist(b.pos, player.pos))[0]
  if (target) return toward(target.pos)
  if (calm) return toward({ x: player.pos.x > -44 && Math.abs(player.pos.y) < 1.5 ? -30 : -44, y: 0 })
  // Sem nada à vista, vai morder o bloco; se ele acabou, sai de perto e dá uma volta pelo mapa.
  const block = { x: 45, y: 35 }
  if (world.abundances.some((a) => a.phase === 'cheio')) return toward(block)
  if (dist(block, player.pos) < 16) return toward(block, -1)
  const lap = world.tick / 3600
  return toward({ x: 70 * Math.cos(lap), y: 70 * Math.sin(lap) })
}
