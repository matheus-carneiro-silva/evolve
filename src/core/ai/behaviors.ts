import { BALANCE } from '../../content/balance'
import { SPECIES } from '../../content/species'
import { DT, STEPS_PER_SECOND } from '../clock'
import { between } from '../rng'
import type { AiState, Npc, Vec2, World } from '../types'
import { nearestAlga, nearestPrey, nearestThreat } from './perception'

const THINK_EVERY = 6
const seconds = (s: number) => s * STEPS_PER_SECOND

/** Decide de tempos em tempos e devolve a direção de nado deste passo. */
export function think(world: World, c: Npc): Vec2 {
  const { mind } = c
  mind.hunger = Math.min(1, mind.hunger + DT / BALANCE.hungerSeconds)
  if ((world.tick + c.id) % THINK_EVERY === 0) decide(world, c)

  if (mind.goal) mind.heading = Math.atan2(mind.goal.y - c.pos.y, mind.goal.x - c.pos.x)
  const power = mind.state === 'passear' ? 0.45 : mind.state === 'comer' ? 0.7 : 1
  return { x: Math.cos(mind.heading) * power, y: Math.sin(mind.heading) * power }
}

function decide(world: World, c: Npc) {
  const { mind } = c
  const threat = nearestThreat(world, c)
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
  if (SPECIES[c.species].diet === 'carne') {
    if (world.tick < c.mind.tiredUntil) return ['passear', null]
    if (c.mind.state === 'cacar' && world.tick - c.mind.since > seconds(BALANCE.chaseSeconds)) {
      c.mind.tiredUntil = world.tick + seconds(BALANCE.restSeconds)
      return ['passear', null]
    }
    const prey = nearestPrey(world, c)
    return prey ? ['cacar', { ...prey.pos }] : ['passear', null]
  }
  const alga = c.mind.hunger > 0.3 ? nearestAlga(world, c) : null
  return alga ? ['comer', { ...alga.pos }] : ['passear', null]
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
