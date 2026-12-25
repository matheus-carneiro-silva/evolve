import { BALANCE } from '../content/balance'
import { SPECIES } from '../content/species'
import { DT, STEPS_PER_SECOND } from './clock'
import { strike } from './combat'
import { overlap } from './contact'
import { baseSpeed } from './growth'
import { rollItem } from './items'
import { isProtected } from './nest'
import type { Boss, GameEvent, MapDef, World } from './types'
import { angleDelta, clamp, dist } from './vec'
import { makeCreature } from './world'

const RULES = BALANCE.boss
/** Quanto dura cada fase; dormindo, só acorda com alguém na arena. */
const LASTS = { mirar: RULES.aim, inflar: RULES.puff, investir: RULES.charge, cansado: RULES.tired }
const NEXT = { mirar: 'inflar', inflar: 'investir', investir: 'cansado', cansado: 'mirar' } as const

export function newBoss({ id, at }: NonNullable<MapDef['boss']>): Boss {
  const { radius, life = BALANCE.life } = SPECIES[id]
  const mind = { state: 'passear' as const, since: 0, heading: 0, goal: null, hunger: 0, tiredUntil: 0, foe: null, foeUntil: 0, recoilUntil: 0, guard: null }
  return { id, body: { ...makeCreature(-2, id, at, radius[0]), species: id, hp: life, mind }, phase: 'dorme', since: 0, aim: 0 }
}

/** O jogador tem com o que ferir alguém? */
export const canHurt = ({ stats }: World) => stats.spikes.length > 0 || stats.mouths.some((m) => m.bite > 0)

/** Bolhão: mira, incha, investe e cansa. Só aí, por trás, dá para feri-lo de verdade. */
export function updateBoss(world: World, events: GameEvent[]) {
  const { boss, player, tick } = world
  const arena = world.map.boss
  if (!boss || !arena) return
  const { body } = boss
  if (!body.alive) return defeat(world, boss, events)

  const enter = (phase: Boss['phase']) => {
    boss.phase = phase
    boss.since = tick
    events.push({ type: 'bossPhase', boss: boss.id, phase })
  }
  const away = dist(player.pos, arena.at)
  const gone = !player.alive || isProtected(world)
  const base = SPECIES[boss.id].radius[0]
  if (boss.phase === 'dorme') {
    rest(world, boss)
    if (!gone && away < arena.radius) enter('mirar')
    return
  }
  if (gone || away > arena.radius * RULES.leave) {
    enter('dorme')
    return
  }

  const elapsed = (tick - boss.since) / STEPS_PER_SECOND
  const toward = Math.atan2(player.pos.y - body.pos.y, player.pos.x - body.pos.x)
  let speed = 0
  if (boss.phase === 'mirar') {
    boss.aim = toward
    body.angle = angleDelta(0, body.angle + clamp(angleDelta(body.angle, toward), -5 * DT, 5 * DT))
  } else if (boss.phase === 'inflar' || boss.phase === 'investir') body.angle = boss.aim
  if (boss.phase === 'investir') speed = baseSpeed(player.radius) * RULES.speed
  const swollen = boss.phase === 'inflar' || boss.phase === 'investir' ? RULES.size : 1
  body.radius += (base * swollen - body.radius) * (1 - Math.exp(-DT / 0.2))
  body.vel = { x: Math.cos(body.angle) * speed, y: Math.sin(body.angle) * speed }
  body.pos.x += body.vel.x * DT
  body.pos.y += body.vel.y * DT
  const hitWall = keepInArena(world, boss)

  let hit = false
  const harm = boss.phase === 'investir' ? RULES.damage : boss.phase === 'inflar' ? RULES.puffDamage : 0
  const touch = harm ? overlap(body, player) : null
  if (touch && touch.depth > -0.05) {
    const before = player.hp
    strike(world, body, player, harm, touch.point, events)
    hit = player.hp < before && boss.phase === 'investir'
    // Quem leva a trombada é jogado para longe.
    if (hit) player.vel = { x: touch.nx * speed * 1.2, y: touch.ny * speed * 1.2 }
  }
  if (elapsed >= LASTS[boss.phase] || hit || (boss.phase === 'investir' && hitWall && elapsed > 0.15)) enter(NEXT[boss.phase])
}

/** Volta para o meio da arena e recupera tudo. */
function rest(world: World, { id, body }: Boss) {
  const { at } = world.map.boss!
  const d = dist(body.pos, at)
  const by = Math.min(d, 6 * DT)
  if (d > 1e-6) {
    body.pos.x += ((at.x - body.pos.x) / d) * by
    body.pos.y += ((at.y - body.pos.y) / d) * by
  }
  body.vel = { x: 0, y: 0 }
  body.poison = null
  body.hp = SPECIES[id].life ?? BALANCE.life
  body.radius += (SPECIES[id].radius[0] - body.radius) * (1 - Math.exp(-DT / 0.2))
}

function keepInArena(world: World, { body }: Boss): boolean {
  const { at, radius } = world.map.boss!
  const d = dist(body.pos, at)
  if (d <= radius) return false
  body.pos.x = at.x + ((body.pos.x - at.x) / d) * radius
  body.pos.y = at.y + ((body.pos.y - at.y) / d) * radius
  return true
}

function defeat(world: World, boss: Boss, events: GameEvent[]) {
  const { state } = world
  world.boss = null
  world.bosses = [...world.bosses, boss.id]
  events.push({ type: 'bossDefeated', boss: boss.id })
  state.dnaEarned += RULES.dna
  events.push({ type: 'won', dna: RULES.dna })
  // A peça do chefe vai direto para a bolsa, mesmo cheia, para não se perder.
  const uid = Math.max(0, ...state.items.map((i) => i.uid)) + 1
  const item = rollItem(world.rng, 'cilios', BALANCE.bossOdds, uid)
  state.items = [...state.items, item]
  events.push({ type: 'itemFound', item })
  // O que se comeu parado no 5 não pula níveis.
  state.growth = BALANCE.levelThresholds.at(-1)!
  while (state.level < 6) events.push({ type: 'levelUp', level: ++state.level })
}
