import { BALANCE } from '../../src/content/balance'
import { POCA } from '../../src/content/maps/poca'
import { PARTS } from '../../src/content/parts'
import { SPECIES } from '../../src/content/species'
import { TREE } from '../../src/content/tree'
import { isFull } from '../../src/core/abundance'
import { edgePoint, STARTER_BODY } from '../../src/core/body'
import { canHurt } from '../../src/core/boss'
import { lifeOf } from '../../src/core/combat'
import { canEngulf, viewRadius } from '../../src/core/growth'
import { bag, newPlayer } from '../../src/core/items'
import { inMud, isHidden } from '../../src/core/senses'
import { dnaLeft, pathTo } from '../../src/core/tree'
import type { BodyPlan, Creature, Intent, Item, PartId, PlayerState, Vec2, World } from '../../src/core/types'
import { buyFor, needsOf, validateBuild } from '../../src/core/validate'
import { angleDelta, dist } from '../../src/core/vec'
import { createWorld, setBuild } from '../../src/core/world'
import { apply, bestSpot } from '../../src/editor/actions'
import type { Diet } from './bot'
import { clearPath, wayTo } from './routes'

const RANK = { comum: 0, mutante: 1, aberrante: 2 }
/** Peças do começo que dão lugar a uma melhor. */
const BETTER: Partial<Record<PartId, PartId>> = { caudadupla: 'cauda', olhocomposto: 'olho' }
/** DNA que se junta por uma peça cara antes de desistir e gastar em outra coisa. */
const PATIENCE = 200

type Build = Pick<PlayerState, 'body' | 'tree'>

/** O corpo com a peça, no lugar da que ela substitui; nulo se não for melhora. */
function wear({ body, level }: PlayerState, item: Item, items: Item[], diet: Diet): BodyPlan | null {
  const { part } = item
  const { group } = PARTS[part]
  if (group === 'boca' && part !== diet && part !== 'cilios') return null
  const same = body.parts.find((p) => p.part === part)
  if (same) {
    const old = items.find((i) => i.uid === same.item)
    return !old || RANK[item.tier] > RANK[old.tier] ? { ...body, parts: body.parts.map((p) => (p === same ? { ...p, item: item.uid } : p)) } : null
  }
  if (group === 'habilidade' && body.parts.some((p) => PARTS[p.part].group === 'habilidade')) return null
  const old = body.parts.find((p) => p.part === BETTER[part])
  const base = old ? apply(body, { do: 'tirar', uid: old.uid }) : body
  return base.parts.length < BALANCE.basePartLimit + level ? apply(base, { do: 'pôr', part, item: item.uid, at: bestSpot(base, part) }) : null
}

/** Melhorias ao alcance, as que ferem primeiro, com as passivas que pedem. */
function upgrades({ state }: World, diet: Diet): (Build & { left: number })[] {
  return bag(state)
    .sort((a, b) => Number(!!PARTS[b.part].spike) - Number(!!PARTS[a.part].spike))
    .flatMap((item) => {
      const body = wear(state, item, state.items, diet)
      const tree = [...state.tree, ...buyFor(state.tree, needsOf(item.part, item, 1))]
      return body && !validateBuild({ ...state, tree }, body).length ? [{ body, tree, left: dnaLeft({ ...state, tree }) }] : []
    })
}

function spend({ state }: World): Build {
  const tree = [...state.tree]
  for (;;) {
    const near = Object.values(TREE).find((n) => n.kind === 'pequeno' && pathTo(tree, n.id).length === 1)
    if (!near || dnaLeft({ ...state, tree: [...tree, near.id] }) < 0) break
    tree.push(near.id)
  }
  return { body: state.body, tree }
}

export function evolvePoca(world: World, diet: Diet) {
  const next = () => upgrades(world, diet).find((u) => u.left >= 0)
  for (let u = next(); u; u = next()) setBuild(world, { body: u.body, tree: u.tree })
  if (!upgrades(world, diet).length || dnaLeft(world.state) > PATIENCE) setBuild(world, spend(world))
}

const ready = (world: World, diet: Diet) => {
  const list = upgrades(world, diet)
  return list.some((u) => u.left >= 0) || dnaLeft(world.state) > (list.length ? PATIENCE : 90)
}

/** Quem acaba de vencer o Bolhão: nível 6, com o que se acha na Gota. */
export function arrivedAt(diet: Diet, seed: number, over: Partial<PlayerState> = {}): World {
  const parts: PartId[] = ['espinho', ...(diet === 'filtro' ? [] : [diet]), 'nadadeira', 'cilios']
  const items: Item[] = parts.map((part, i) => ({ uid: i + 1, part, tier: 'comum', bonuses: [], favorite: false, keep: part === 'espinho' }))
  let state: PlayerState = { ...newPlayer(), level: 6, growth: 540, dnaEarned: 400, items, ...over }
  if (diet !== 'filtro') {
    // Só a boca da dieta: assim se vê que cada uma basta.
    const body = { ...STARTER_BODY, parts: [...STARTER_BODY.parts.slice(1), { ...STARTER_BODY.parts[0]!, uid: 9, part: diet, item: 2 }] }
    state = { ...state, body, tree: buyFor([], needsOf(diet, items[1]!, 1)) }
  }
  const world = createWorld(POCA, state, seed, 'p1', [], ['bolhao'])
  evolvePoca(world, diet)
  return world
}

const REST: Intent = { dir: { x: 0, y: 0 }, ability: false }
const go = (x: number, y: number, ability = false): Intent => {
  const d = Math.hypot(x, y) || 1
  return { dir: { x: x / d, y: y / d }, ability }
}
const toward = ({ player }: World, p: Vec2, sign = 1, ability = false) => go(sign * (p.x - player.pos.x), sign * (p.y - player.pos.y), ability)

/** Nada contra o alvo de modo que a melhor arma, que pode não estar no nariz, encoste nele. */
function charge(world: World, p: Vec2, ability: boolean): Intent {
  const { player, stats, state } = world
  const spots = [...stats.spikes.map((s) => ({ at: edgePoint(state.body, s.angle), force: s.value })), ...stats.mouths.map((m) => ({ at: m.at, force: m.bite }))]
  const to = Math.atan2(p.y - player.pos.y, p.x - player.pos.x)
  const best = Math.max(...spots.map((s) => s.force))
  const [a = to] = spots
    .filter((s) => s.force === best)
    .map((s) => to - Math.atan2(s.at.y, s.at.x))
    .sort((x, y) => Math.abs(angleDelta(player.angle, x)) - Math.abs(angleDelta(player.angle, y)))
  // De longe, vai reto.
  const near = dist(p, player.pos) < player.radius * 4
  return go(Math.cos(near ? a : to), Math.sin(near ? a : to), ability)
}

/** A saída mais folgada: longe do perigo, sem pedra, lama nem borda no caminho. */
function escape(world: World, from: Vec2): Intent {
  const { player, map } = world
  const far = player.radius * 8
  const score = (a: number) => {
    const p = { x: player.pos.x + Math.cos(a) * far, y: player.pos.y + Math.sin(a) * far }
    const bad = Number(!clearPath(world, p)) + Number(inMud(world, p)) + Number(Math.hypot(p.x, p.y) > map.radius * 0.92)
    return dist(p, from) - bad * far
  }
  const [a] = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8).sort((x, y) => score(y) - score(x))
  return go(Math.cos(a!), Math.sin(a!), true)
}

/** Põe uma pedra solta entre si e a boca, espera o engasgo e então ataca. */
export function fightSucker(world: World): Intent {
  const { player, boss, rubble, map } = world
  if (!boss) return REST
  const { body, phase } = boss
  if (phase === 'dorme') return toward(world, map.boss!.at)
  const gap = dist(player.pos, body.pos)
  const wedged = rubble.some((r) => dist(r.at, player.pos) < r.radius + player.radius && dist(r.at, body.pos) < gap && gap > (body.radius + player.radius) * 0.95)
  if (phase === 'engasgado' && wedged && gap < (body.radius + player.radius) * 1.4) {
    // A pedra ficou entre os dois: contorna em vez de empurrar.
    const a = Math.atan2(body.pos.y - player.pos.y, body.pos.x - player.pos.x) + 1.2
    return go(Math.cos(a), Math.sin(a))
  }
  if (phase === 'engasgado') return charge(world, body.pos, dist(player.pos, body.pos) < body.radius + player.radius)
  const behind = (r: Vec2 & { radius: number }) => {
    const d = dist(r, body.pos) || 1
    const far = d + r.radius + player.radius * 1.3
    return { x: body.pos.x + ((r.x - body.pos.x) / d) * far, y: body.pos.y + ((r.y - body.pos.y) / d) * far }
  }
  const inside = (p: Vec2) => dist(p, map.boss!.at) < map.boss!.radius * 1.3
  const spots = rubble
    .filter((r) => dist(r.at, body.pos) < body.radius * BALANCE.sucker.reach)
    .map((r) => behind({ ...r.at, radius: r.radius }))
    .filter(inside)
    .sort((a, b) => dist(a, player.pos) - dist(b, player.pos))
  const spot = spots[0]
  if (!spot) return go(body.pos.y - player.pos.y, player.pos.x - body.pos.x)
  // Dá a volta no chefe em vez de passar pela boca dele.
  const [here, there] = [player.pos, spot].map((p) => Math.atan2(p.y - body.pos.y, p.x - body.pos.x)) as [number, number]
  const turn = angleDelta(here, there)
  if (Math.abs(turn) < 0.5) return dist(spot, player.pos) < player.radius * 0.4 ? REST : toward(world, spot)
  const ring = Math.max(body.radius * 2.6, dist(player.pos, body.pos))
  const next = here + Math.sign(turn) * 0.5
  return toward(world, { x: body.pos.x + Math.cos(next) * ring, y: body.pos.y + Math.sin(next) * ring })
}

/** Enfrenta o rival por perto, ou foge se a vida estiver baixa. */
function duel(world: World): Intent | null {
  const { player, stats, npcs } = world
  const gap = (c: Creature) => dist(c.pos, player.pos) / player.radius
  // Quem já apanhou e foge não escapa: a vitória vale DNA.
  const hurt = (c: Creature) => c.hp < lifeOf(world, c) * 0.6
  const near = npcs
    .filter((c) => SPECIES[c.species].role === 'rival' && !isHidden(world, c) && gap(c) < (hurt(c) ? 16 : 9))
    .sort((a, b) => Number(hurt(b)) - Number(hurt(a)) || gap(a) - gap(b))[0]
  if (!near) return null
  const close = gap(near) < 3
  // Quem encosta ou vem brigar não dá para ignorar.
  const angry = close || near.mind.state === 'lutar'
  if (player.hp < stats.life * 0.5) return angry ? escape(world, near.pos) : null
  const tired = world.tick % 3600 > 2400
  const worth = (near.mind.state !== 'fugir' || hurt(near)) && clearPath(world, near.pos) && !inMud(world, near.pos)
  return canHurt(world) && worth && (close || !tired) ? charge(world, near.pos, close) : null
}

/** Vai morder o bloco; se a boca não alcança, balança até achar outro jeito de chegar. */
function graze(world: World, at: Vec2): Intent {
  const { player } = world
  const idle = world.tick - player.chewUntil > 90 && dist(at, player.pos) < 45
  const a = Math.atan2(at.y - player.pos.y, at.x - player.pos.x) + (idle ? Math.sin(world.tick / 60) * 1.6 : 0)
  return go(Math.cos(a), Math.sin(a))
}

/** Cistos e blocos que valem a viagem, o mais perto primeiro. */
function errand(world: World, diet: Diet): Vec2 | null {
  const { player, map, stats, state } = world
  const cysts = map.cysts.filter((c) => {
    const { group } = PARTS[c.part]
    const wanted = !(group === 'boca' && c.part !== diet && c.part !== 'cilios')
    return wanted && !world.cysts.find((s) => s.id === c.id)!.open && (!c.guard || state.level > 6)
  })
  const blocks = map.abundances.filter((a) => isFull(world, a) && stats.eats[a.kind === 'algas' ? 'alga' : 'carne'] > 0)
  return [...cysts, ...blocks].map((c) => c.at).sort((a, b) => dist(a, player.pos) - dist(b, player.pos))[0] ?? null
}

/** Joga a Poça como alguém distraído: come, passeia atrás de cistos e fartura, briga quando dá e enfrenta o chefe a partir do 9. */
export function pocaIntent(world: World, diet: Diet): Intent {
  return { ...steer(world, diet), mate: world.tick % 60 === 0 && ready(world, diet) }
}

function steer(world: World, diet: Diet): Intent {
  const { player, stats, map, npcs, state, boss } = world
  const giant = npcs.find((c) => c.species === map.giant)
  if (giant && dist(giant.pos, player.pos) < giant.radius * 1.7 + player.radius * 7) return escape(world, giant.pos)
  if (boss && state.level >= 9 && canHurt(world)) {
    const lair = map.boss!
    const d = dist(lair.at, player.pos)
    if (d < lair.radius * 1.5 && player.hp > 0 && boss.phase !== 'dorme') return fightSucker(world)
    if (player.hp > stats.life * 0.9) return toward(world, wayTo(world, lair.at))
  }
  const fight = duel(world)
  if (fight) return fight

  const sight = viewRadius(state.level)
  const roaming = world.tick % 7200 > 3600
  const goal = errand(world, diet)
  const visit = (at: Vec2) => (clearPath(world, at) && map.abundances.some((a) => a.at === at) ? graze(world, at) : toward(world, wayTo(world, at)))
  if (goal && dist(goal, player.pos) < sight * 0.8 + 40) return visit(goal)
  const reach = roaming ? sight * 0.3 : sight * 0.8
  const loose = world.foods.filter((f) => stats.eats[f.kind])
  const prey = stats.eats.carne ? npcs.filter((c) => canEngulf(player.radius, c.radius, stats.engulf) && !isHidden(world, c)) : []
  const food = [...loose, ...prey, ...world.pickups]
    .map((f) => f.pos)
    .filter((p) => dist(p, player.pos) < reach && !inMud(world, p) && !(giant && dist(giant.pos, p) < giant.radius * 3.5))
    .sort((a, b) => dist(a, player.pos) - dist(b, player.pos))
    .find((p) => clearPath(world, p))
  if (food) return toward(world, food)
  if (goal) return visit(goal)
  const lap = world.tick / 3600
  return toward(world, wayTo(world, { x: Math.round(3 * Math.cos(lap)) * 110, y: Math.round(3 * Math.sin(lap)) * 110 }))
}
