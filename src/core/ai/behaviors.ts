import { BALANCE } from '../../content/balance'
import { SPECIES } from '../../content/species'
import { scentOf } from '../abundance'
import { DT, STEPS_PER_SECOND } from '../clock'
import { byId, lifeOf } from '../combat'
import { isProtected } from '../nest'
import { between } from '../rng'
import { inCalm } from '../rocks'
import { inMud, seenWithin } from '../senses'
import type { AiState, Npc, Vec2, World } from '../types'
import { dist } from '../vec'
import { nearestAlga, nearestPrey, nearestThreat } from './perception'

const THINK_EVERY = 6
const seconds = (s: number) => s * STEPS_PER_SECOND

/** Decide de tempos em tempos e devolve a direção de nado deste passo. */
export function think(world: World, c: Npc): Vec2 {
  const { mind } = c
  if (world.tick < c.stunUntil) return { x: 0, y: 0 }
  mind.hunger = Math.min(1, mind.hunger + DT / BALANCE.hungerSeconds)
  if ((world.tick + c.id) % THINK_EVERY === 0) decide(world, c)

  const recoiling = world.tick < mind.recoilUntil && mind.state === 'lutar'
  if (recoiling && mind.goal) mind.heading = Math.atan2(c.pos.y - mind.goal.y, c.pos.x - mind.goal.x)
  else if (mind.goal) mind.heading = Math.atan2(mind.goal.y - c.pos.y, mind.goal.x - c.pos.x)
  // Quem espreita na lama quase não se mexe até ter o que caçar.
  if (SPECIES[c.species].lurks && mind.state === 'passear' && inMud(world, c.pos)) return { x: Math.cos(mind.heading) * 0.05, y: Math.sin(mind.heading) * 0.05 }
  const power = mind.state === 'passear' ? 0.45 : mind.state === 'comer' ? 0.7 : 1
  return { x: Math.cos(mind.heading) * power, y: Math.sin(mind.heading) * power }
}

function decide(world: World, c: Npc) {
  const { mind } = c
  const foe = world.tick < mind.foeUntil && mind.foe !== null ? byId(world, mind.foe) : undefined
  const weak = c.hp < lifeOf(world, c) * BALANCE.scaredShare || SPECIES[c.species].role === 'presa'
  const threat = nearestThreat(world, c) ?? (weak && foe?.alive ? foe : null)
  if (threat) {
    enter(world, c, 'fugir')
    mind.goal = null
    mind.heading = Math.atan2(c.pos.y - threat.pos.y, c.pos.x - threat.pos.x)
    avoidBorder(world, c)
    return
  }

  const [wanted, goal] = desire(world, c)
  if (wanted !== mind.state && world.tick - mind.since < seconds(BALANCE.minStateSeconds)) return
  enter(world, c, wanted)
  mind.goal = goal
  if (!goal) mind.heading += between(world.rng, -0.35, 0.35)
  avoidBorder(world, c)
}

function desire(world: World, c: Npc): [AiState, Vec2 | null] {
  const fight = rivalGoal(world, c)
  if (fight) return ['lutar', fight]
  const post = c.mind.guard && world.map.cysts.find((s) => s.id === c.mind.guard)
  if (post) return ['passear', dist(post.at, c.pos) > post.radius + c.radius * 3 ? { ...post.at } : null]
  if (SPECIES[c.species].diet === 'carne') {
    if (world.tick < c.mind.tiredUntil) return ['passear', null]
    if (c.mind.state === 'cacar' && world.tick - c.mind.since > seconds(BALANCE.chaseSeconds)) {
      c.mind.tiredUntil = world.tick + seconds(BALANCE.restSeconds)
      return ['passear', null]
    }
    const prey = nearestPrey(world, c)
    if (prey) return ['cacar', { ...prey.pos }]
    return followScent(world, c)
  }
  if (c.mind.hunger <= 0.3) return ['passear', null]
  const alga = nearestAlga(world, c)
  return alga ? ['comer', { ...alga.pos }] : followScent(world, c)
}

/** Contra quem brigar: quem o feriu, quem chega perto do que ele guarda ou, com fome, o jogador. */
function rivalGoal(world: World, c: Npc): Vec2 | null {
  const { player, tick } = world
  const { mind } = c
  const { role, diet, sight } = SPECIES[c.species]
  if (role !== 'rival') return null
  const foe = tick < mind.foeUntil && mind.foe !== null ? byId(world, mind.foe) : undefined
  if (foe?.alive && !(foe === player && isProtected(world)) && dist(foe.pos, c.pos) < sight * c.radius * 4) return { ...foe.pos }
  if (isProtected(world) || inCalm(world, player.pos)) return null
  const post = mind.guard && world.map.cysts.find((s) => s.id === mind.guard)
  if (post) return dist(post.at, player.pos) < post.radius + c.radius * 9 ? { ...player.pos } : null
  if (diet !== 'carne' || tick < mind.tiredUntil) return null
  const seen = dist(player.pos, c.pos) < seenWithin(world, player.pos, sight * c.radius * 2)
  const chasing = mind.state === 'lutar'
  if (chasing && tick - mind.since > seconds(BALANCE.chaseSeconds)) {
    mind.tiredUntil = tick + seconds(BALANCE.restSeconds)
    mind.hunger = 0
    return null
  }
  return seen && (chasing || mind.hunger >= BALANCE.rivalHunger) ? { ...player.pos } : null
}

/** Nada até o bloco de fartura mais próximo. Quem caça para em volta, onde está a multidão. */
function followScent(world: World, c: Npc): [AiState, Vec2 | null] {
  const { diet } = SPECIES[c.species]
  const spot = scentOf(world, c.pos, diet)
  const hunter = diet === 'carne' && spot?.kind !== 'carcaca'
  if (!spot || (hunter && dist(spot.at, c.pos) < spot.radius * 1.8)) return ['passear', null]
  return ['fartura', { ...spot.at }]
}

function enter(world: World, c: Npc, state: AiState) {
  if (c.mind.state === state) return
  c.mind.state = state
  c.mind.since = world.tick
}

/** Perto da borda, vira para dentro em vez de insistir contra a correnteza. */
function avoidBorder(world: World, c: Npc) {
  if (Math.hypot(c.pos.x, c.pos.y) < world.map.radius * 0.85) return
  const inward = Math.atan2(-c.pos.y, -c.pos.x)
  if (Math.cos(c.mind.heading - inward) < 0) c.mind.heading = inward
}
