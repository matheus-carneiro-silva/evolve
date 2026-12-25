import type { Intent, PlayerState, Vec2, World } from '../../src/core/types'
import { TREE } from '../../src/content/tree'
import { canHurt } from '../../src/core/boss'
import { SPECIES } from '../../src/content/species'
import { PARTS } from '../../src/content/parts'
import { canEngulf, viewRadius } from '../../src/core/growth'
import { bag } from '../../src/core/items'
import { inCalm } from '../../src/core/rocks'
import { dnaLeft, pathTo } from '../../src/core/tree'
import { buyFor, needsOf, validateBuild } from '../../src/core/validate'
import { angleDelta, dist } from '../../src/core/vec'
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

/** Sai da frente enquanto ele ataca e bate por trás quando ele cansa. */
export function fightBoss(world: World): Intent {
  const { player, boss, map } = world
  const to = (x: number, y: number): Intent => {
    const d = Math.hypot(x, y) || 1
    return { dir: { x: x / d, y: y / d }, ability: false }
  }
  if (!boss) return to(0, 0)
  const { pos, angle, radius } = boss.body
  const [dx, dy] = [player.pos.x - pos.x, player.pos.y - pos.y]
  if (boss.phase === 'dorme') return to(-dx, -dy)
  if (boss.phase === 'mirar' || boss.phase === 'inflar' || boss.phase === 'investir') {
    // De lado para a linha da investida, sem deixar a arena.
    const side = Math.sin(Math.atan2(dy, dx) - boss.aim) >= 0 ? 1 : -1
    const away = dist(player.pos, map.boss!.at) > map.boss!.radius ? 1 : 0
    return to(-Math.sin(boss.aim) * side + ((map.boss!.at.x - player.pos.x) / 16) * away, Math.cos(boss.aim) * side + ((map.boss!.at.y - player.pos.y) / 16) * away)
  }
  // Dá a volta até ficar atrás, e então nada contra as costas dele.
  const behind = angleDelta(angle + Math.PI, Math.atan2(dy, dx))
  if (Math.abs(behind) < 0.7) return to(-dx, -dy)
  const next = Math.atan2(dy, dx) - Math.sign(behind) * 0.6
  const ring = radius + player.radius * 1.6
  return to(pos.x + Math.cos(next) * ring - player.pos.x, pos.y + Math.sin(next) * ring - player.pos.y)
}

/** O caminho em linha reta não passa por pedra. */
const open = ({ map, player }: World, p: Vec2) =>
  [0.2, 0.4, 0.6, 0.8].every((t) =>
    map.rocks.every((r) => dist(r.at, { x: player.pos.x + (p.x - player.pos.x) * t, y: player.pos.y + (p.y - player.pos.y) * t }) > r.radius + player.radius * 0.6),
  )

/** Rival que vale enfrentar, ou de quem fugir se a vida estiver baixa. */
function duel(world: World, toward: (p: Vec2, sign?: number) => Intent): Intent | null {
  const { player, stats, npcs } = world
  // Atrás do muro ou da pedra, não adianta ir em linha reta.
  if (inCalm(world, player.pos)) return null
  // Cansa de brigar: metade do tempo vai comer.
  if (world.tick % 3600 > 1500 && player.hp > stats.life * 0.55) return null
  const reach = player.radius * 7
  const near = npcs
    .filter((c) => SPECIES[c.species].role === 'rival' && c.mind.state !== 'fugir' && dist(c.pos, player.pos) < reach && open(world, c.pos))
    .sort((a, b) => dist(a.pos, player.pos) - dist(b.pos, player.pos))[0]
  if (!near) return null
  if (player.hp > stats.life * 0.55 && canHurt(world)) return toward(near.pos)
  return near.mind.state === 'lutar' || player.hp < stats.life * 0.55 ? toward(near.pos, -1) : null
}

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

  const fight = duel(world, toward)
  if (fight) return fight
  if (world.state.level === 5 && world.boss && canHurt(world)) {
    // De dentro da área calma, só se sai pelo vão.
    if (inCalm(world, player.pos)) return toward(Math.abs(player.pos.y) < 1.2 ? { x: -30, y: 0 } : { x: -54, y: 0 })
    const lair = map.boss!.at
    if (player.hp > stats.life * 0.9 || dist(lair, player.pos) < map.boss!.radius * 1.7)
      return dist(lair, player.pos) < map.boss!.radius * 1.3 ? fightBoss(world) : toward(lair)
  }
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
  if (world.abundances[0]!.phase === 'cheio') return toward(block)
  if (dist(block, player.pos) < 16) return toward(block, -1)
  const lap = world.tick / 3600
  return toward({ x: 70 * Math.cos(lap), y: 70 * Math.sin(lap) })
}
