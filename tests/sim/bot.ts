import type { Intent, Vec2, World } from '../../src/core/types'
import { PARTS } from '../../src/content/parts'
import { canEngulf, viewRadius } from '../../src/core/growth'
import { bag } from '../../src/core/items'
import { inCalm } from '../../src/core/rocks'
import { validateBuild } from '../../src/core/validate'
import { dist } from '../../src/core/vec'
import { setBuild } from '../../src/core/world'
import { apply, bestSpot } from '../../src/editor/actions'

/** Peças guardadas que ainda cabem no corpo. */
const useful = (world: World) => {
  const { state } = world
  return bag(state).flatMap((item) => {
    if (state.body.parts.some((p) => p.part === item.part)) return []
    const body = apply(state.body, { do: 'pôr', part: item.part, item: item.uid, at: bestSpot(state.body, item.part) })
    return validateBuild(state, body).length ? [] : [body]
  })
}

/** No ninho, põe tudo o que achou de novo. */
export function evolveBot(world: World) {
  if (!world.inNest || !world.player.alive) return
  for (let next = useful(world)[0]; next; next = useful(world)[0]) setBuild(world, next)
}

/** Joga como alguém distraído: vai à comida mais próxima que enxerga, abre o que acha e foge do gigante. */
export function botIntent(world: World): Intent {
  const { player, stats, map } = world
  const toward = (p: Vec2, sign = 1): Intent => {
    const d = dist(p, player.pos) || 1
    return {
      dir: { x: (sign * (p.x - player.pos.x)) / d, y: (sign * (p.y - player.pos.y)) / d },
      ability: false,
    }
  }
  const giant = world.npcs.find((c) => c.species === 'bocarra')
  if (giant && dist(giant.pos, player.pos) < giant.radius * 2.2 + player.radius * 6) return toward(giant.pos, -1)

  const calm = inCalm(world, player.pos)
  // O que está do outro lado do muro não conta.
  const here = (p: Vec2) => inCalm(world, p) === calm
  const nearest = <T extends { at: Vec2 }>(list: T[]) =>
    list.filter((t) => here(t.at)).sort((a, b) => dist(a.at, player.pos) - dist(b.at, player.pos))[0]

  const nest = nearest(map.nests)
  if (nest && useful(world).length) return toward(nest.at)

  const sight = viewRadius(world.state.level) * 0.8
  const cyst = nearest(map.cysts.filter((c) => PARTS[c.part].group !== 'habilidade' && !world.cysts.find((s) => s.id === c.id)!.open))
  // Uma bolha com peça dentro, à vista, vence a fome.
  if (cyst && dist(cyst.at, player.pos) < sight) return toward(cyst.at)
  const loose = world.foods.filter((f) => stats.eats[f.kind]).map((f) => ({ at: f.pos }))
  const prey = stats.eats.carne
    ? world.npcs.filter((c) => canEngulf(player.radius, c.radius, stats.engulf)).map((c) => ({ at: c.pos }))
    : []
  const pieces = world.pickups.map((p) => ({ at: p.pos }))
  const food = nearest([...loose, ...prey, ...pieces].filter((f) => dist(f.at, player.pos) < sight))
  if (food) return toward(food.at)

  if (cyst && dist(cyst.at, player.pos) < 45) return toward(cyst.at)
  if (calm) return toward({ x: player.pos.x > -44 && Math.abs(player.pos.y) < 1.5 ? -30 : -44, y: 0 })
  // Sem nada à vista, vai morder o bloco; se ele acabou, sai de perto e dá uma volta pelo mapa.
  const block = { x: 45, y: 35 }
  if (world.abundances.some((a) => a.phase === 'cheio')) return toward(block)
  if (dist(block, player.pos) < 16) return toward(block, -1)
  const lap = world.tick / 3600
  return toward({ x: 70 * Math.cos(lap), y: 70 * Math.sin(lap) })
}
