import type { Intent, PlayerState, Vec2, World } from '../../src/core/types'
import { TREE } from '../../src/content/tree'
import { PARTS } from '../../src/content/parts'
import { canEngulf, viewRadius } from '../../src/core/growth'
import { bag } from '../../src/core/items'
import { inCalm } from '../../src/core/rocks'
import { dnaLeft, pathTo } from '../../src/core/tree'
import { buyFor, needsOf, validateBuild } from '../../src/core/validate'
import { dist } from '../../src/core/vec'
import { setBuild } from '../../src/core/world'
import { apply, bestSpot } from '../../src/editor/actions'

/** DNA que o robô junta antes de parar para gastar. */
const SAVINGS = 60

type Build = Pick<PlayerState, 'body' | 'tree'>

/** A boca que cada robô escolhe; as outras ele ignora. */
export type Diet = 'filtro' | 'mandibula' | 'tromba'

/** Peças guardadas de um tipo que ainda não está no corpo. */
const waiting = ({ state }: World, diet: Diet) =>
  bag(state).filter((item) => !state.body.parts.some((p) => p.part === item.part) && (PARTS[item.part].group !== 'boca' || item.part === diet))

/** Montagens com uma peça a mais, já com as passivas que ela pede, se o DNA der. */
const useful = (world: World, diet: Diet): Build[] => {
  const { state } = world
  return waiting(world, diet).flatMap((item) => {
    const tree = [...state.tree, ...buyFor(state.tree, needsOf(item.part, item, 1))]
    const body = apply(state.body, { do: 'pôr', part: item.part, item: item.uid, at: bestSpot(state.body, item.part) })
    return dnaLeft({ ...state, tree }) < 0 || validateBuild({ ...state, tree }, body).length ? [] : [{ body, tree }]
  })
}

/** Sem peça esperando, gasta o que juntou nas passivas simples ao alcance. */
const spend = ({ state }: World): Build | null => {
  const tree = [...state.tree]
  for (;;) {
    const near = Object.values(TREE).find((n) => n.kind === 'pequeno' && pathTo(tree, n.id).length === 1)
    if (!near || dnaLeft({ ...state, tree: [...tree, near.id] }) < 0) break
    tree.push(near.id)
  }
  return tree.length > state.tree.length ? { body: state.body, tree } : null
}

/** Depois do encontro, põe tudo o que achou de novo e gasta o DNA. */
export function evolveBot(world: World, diet: Diet) {
  for (let next = useful(world, diet)[0]; next; next = useful(world, diet)[0]) setBuild(world, next)
  const more = waiting(world, diet).length ? null : spend(world)
  if (more) setBuild(world, more)
}

/** Vale chamar um par: há peça para usar ou DNA guardado de sobra. */
const ready = (world: World, diet: Diet) => useful(world, diet).length > 0 || (!waiting(world, diet).length && dnaLeft(world.state) > SAVINGS)

/** Joga como alguém distraído: vai à comida mais próxima que enxerga, abre o que acha, foge do gigante e chama um par quando tem peça nova. */
export const botIntent = (world: World, diet: Diet): Intent => ({ ...steer(world), mate: world.tick % 60 === 0 && ready(world, diet) })

function steer(world: World): Intent {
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
