import { BALANCE } from '../content/balance'
import { SPECIES } from '../content/species'
import { DT, STEPS_PER_SECOND } from './clock'
import { strike } from './combat'
import { overlap } from './contact'
import { baseSpeed } from './growth'
import { rollItem } from './items'
import { isProtected } from './nest'
import { newRubble } from './rubble'
import type { Boss, BossId, GameEvent, MapDef, PartId, Vec2, World } from './types'
import { angleDelta, clamp, dist } from './vec'
import { makeCreature } from './world'

const PUFFER = BALANCE.boss
const SUCKER = BALANCE.sucker
/** Até onde vai a tromba, em raios dele. */
const TRUNK = 1.9
type Phase = Boss['phase']

/** Fase com que cada um começa a luta, até onde persegue e o que deixa. */
const KIND: Record<BossId, { first: Phase; leave: number; dna: number; part: PartId; act: (fight: Fight) => void }> = {
  bolhao: { first: 'mirar', leave: PUFFER.leave, dna: PUFFER.dna, part: 'cilios', act: puffer },
  sugador: { first: 'sugar', leave: SUCKER.leave, dna: SUCKER.dna, part: 'ferrao', act: sucker },
}

/** Quanto dura cada fase; dormindo, só acorda com alguém na arena. */
const LASTS: Record<Phase, number> = {
  dorme: Infinity, mirar: PUFFER.aim, inflar: PUFFER.puff, investir: PUFFER.charge, cansado: PUFFER.tired,
  sugar: SUCKER.suck, cuspir: SUCKER.spit, reposicionar: SUCKER.move, engasgado: SUCKER.choke,
}

interface Fight {
  world: World
  boss: Boss
  events: GameEvent[]
  /** Segundos na fase atual. */
  elapsed: number
  /** Direção do chefe para o jogador. */
  toward: number
  enter(phase: Phase): void
}

export function newBoss({ id, at }: NonNullable<MapDef['boss']>): Boss {
  const { radius, life = BALANCE.life } = SPECIES[id]
  const mind = { state: 'passear' as const, since: 0, heading: 0, goal: null, hunger: 0, tiredUntil: 0, foe: null, foeUntil: 0, recoilUntil: 0, guard: null }
  return { id, body: { ...makeCreature(-2, id, at, radius[0]), species: id, hp: life, mind }, phase: 'dorme', since: 0, aim: 0 }
}

/** O jogador tem com o que ferir alguém? */
export const canHurt = ({ stats }: World) =>
  stats.spikes.length > 0 || stats.mouths.some((m) => m.bite > 0) || ['veneno', 'choque'].includes(stats.ability?.part ?? '')

export function updateBoss(world: World, events: GameEvent[]) {
  const { boss, player, tick } = world
  const arena = world.map.boss
  if (!boss || !arena) return
  const { body } = boss
  if (!body.alive) return defeat(world, boss, events)

  const enter = (phase: Phase) => {
    boss.phase = phase
    boss.since = tick
    events.push({ type: 'bossPhase', boss: boss.id, phase })
  }
  const away = dist(player.pos, arena.at)
  const gone = !player.alive || isProtected(world)
  const { first, leave, act } = KIND[boss.id]
  if (boss.phase === 'dorme') {
    rest(world, boss)
    if (!gone && away < arena.radius) enter(first)
    return
  }
  if (gone || away > arena.radius * leave) {
    enter('dorme')
    world.rubble = newRubble(world.map)
    return
  }
  const toward = Math.atan2(player.pos.y - body.pos.y, player.pos.x - body.pos.x)
  act({ world, boss, events, enter, toward, elapsed: (tick - boss.since) / STEPS_PER_SECOND })
}

function face({ body }: Boss, angle: number, rate: number) {
  body.angle = angleDelta(0, body.angle + clamp(angleDelta(body.angle, angle), -rate * DT, rate * DT))
}

function advance({ body }: Boss, angle: number, speed: number) {
  body.vel = { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed }
  body.pos.x += body.vel.x * DT
  body.pos.y += body.vel.y * DT
}

/** Bolhão: mira, incha, investe e cansa. Só aí, por trás, dá para feri-lo de verdade. */
function puffer({ world, boss, events, elapsed, toward, enter }: Fight) {
  const { player } = world
  const { body, phase } = boss
  const next: Partial<Record<Phase, Phase>> = { mirar: 'inflar', inflar: 'investir', investir: 'cansado', cansado: 'mirar' }
  if (phase === 'mirar') {
    boss.aim = toward
    face(boss, toward, 5)
  } else if (phase === 'inflar' || phase === 'investir') body.angle = boss.aim
  const speed = phase === 'investir' ? baseSpeed(player.radius) * PUFFER.speed : 0
  const swollen = phase === 'inflar' || phase === 'investir' ? PUFFER.size : 1
  body.radius += (SPECIES[boss.id].radius[0] * swollen - body.radius) * (1 - Math.exp(-DT / 0.2))
  advance(boss, body.angle, speed)
  const hitWall = keepInArena(world, boss)

  let hit = false
  const harm = phase === 'investir' ? PUFFER.damage : phase === 'inflar' ? PUFFER.puffDamage : 0
  const touch = harm ? overlap(body, player) : null
  if (touch && touch.depth > -0.05) {
    const before = player.hp
    strike(world, body, player, harm, touch.point, events)
    hit = player.hp < before && phase === 'investir'
    // Quem leva a trombada é jogado para longe.
    if (hit && player.alive) player.vel = { x: touch.nx * speed * 1.2, y: touch.ny * speed * 1.2 }
  }
  if (elapsed >= LASTS[phase] || hit || (phase === 'investir' && hitWall && elapsed > 0.15)) enter(next[phase]!)
}

/** Está no cone à frente da boca, a esta distância? */
export function inSuction({ body }: Boss, p: Vec2, reach: number = SUCKER.reach) {
  const a = Math.atan2(p.y - body.pos.y, p.x - body.pos.x)
  return dist(p, body.pos) < body.radius * reach && Math.abs(angleDelta(body.angle, a)) < SUCKER.half
}

/** Sugador: puxa tudo o que está na frente, cospe e muda de lugar. Uma pedra na boca o engasga, e aí ele é mole. */
function sucker({ world, boss, events, elapsed, toward, enter }: Fight) {
  const { player, rubble } = world
  const { body, phase } = boss
  const pace = baseSpeed(player.radius)
  body.vel = { x: 0, y: 0 }
  const ahead = { x: Math.cos(body.angle), y: Math.sin(body.angle) }
  if (phase === 'sugar') {
    face(boss, toward, SUCKER.turn)
    const pull = (p: Vec2, speed: number) => {
      const d = dist(p, body.pos) || 1
      p.x += ((body.pos.x - p.x) / d) * speed * DT
      p.y += ((body.pos.y - p.y) / d) * speed * DT
    }
    for (const rock of rubble) {
      if (!inSuction(boss, rock.at)) continue
      pull(rock.at, pace * SUCKER.rockPull)
      if (dist(rock.at, body.pos) > body.radius * TRUNK + rock.radius * 0.5) continue
      enter('engasgado')
      return
    }
    if (inSuction(boss, player.pos)) {
      pull(player.pos, pace * SUCKER.pull)
      if (dist(player.pos, body.pos) < body.radius * TRUNK + player.radius * 0.6) {
        bite(world, boss, SUCKER.damage, pace * 3, events)
        enter('cuspir')
        return
      }
    }
  }
  // Depois de um instante de aviso, o jato alcança quem ficou perto da boca.
  if (phase === 'cuspir' && elapsed > 0.3 && elapsed < 0.48 && inSuction(boss, player.pos, 3.5)) bite(world, boss, SUCKER.spitDamage, pace * 2.5, events)
  if (phase === 'reposicionar') {
    if (elapsed < DT) boss.aim = toward + (world.tick % 2 ? 1.3 : -1.3)
    face(boss, toward, SUCKER.turn * 2)
    advance(boss, boss.aim, pace * SUCKER.speed)
  }
  if (phase === 'engasgado')
    for (const rock of rubble) if (inSuction(boss, rock.at, 2.6)) rock.vel = { x: 0, y: 0 }
  // Encostado na borda, não sobraria pedra entre ele e quem luta, e um tranco tiraria a pessoa da arena.
  keepInArena(world, boss, SUCKER.roam)
  if (elapsed < LASTS[phase]) return
  if (phase === 'engasgado')
    for (const rock of rubble) if (inSuction(boss, rock.at, 2.6)) rock.vel = { x: ahead.x * pace * 2, y: ahead.y * pace * 2 }
  enter(phase === 'sugar' ? 'cuspir' : phase === 'reposicionar' ? 'sugar' : 'reposicionar')
}

/** Fere o jogador e o joga para a frente da boca. */
function bite(world: World, { body }: Boss, damage: number, speed: number, events: GameEvent[]) {
  const { player } = world
  const before = player.hp
  strike(world, body, player, damage, body.pos, events)
  if (player.alive && player.hp < before) player.vel = { x: Math.cos(body.angle) * speed, y: Math.sin(body.angle) * speed }
}

/** Volta para o meio da arena e recupera tudo. */
function rest(world: World, { id, body }: Boss) {
  const { at } = world.map.boss!
  const d = dist(body.pos, at)
  const by = Math.min(d, 6 * world.map.scale * DT)
  if (d > 1e-6) {
    body.pos.x += ((at.x - body.pos.x) / d) * by
    body.pos.y += ((at.y - body.pos.y) / d) * by
  }
  body.vel = { x: 0, y: 0 }
  body.poison = null
  body.hp = SPECIES[id].life ?? BALANCE.life
  body.radius += (SPECIES[id].radius[0] - body.radius) * (1 - Math.exp(-DT / 0.2))
}

function keepInArena(world: World, { body }: Boss, share = 1): boolean {
  const { at } = world.map.boss!
  const radius = world.map.boss!.radius * share
  const d = dist(body.pos, at)
  if (d <= radius) return false
  body.pos.x = at.x + ((body.pos.x - at.x) / d) * radius
  body.pos.y = at.y + ((body.pos.y - at.y) / d) * radius
  return true
}

function defeat(world: World, boss: Boss, events: GameEvent[]) {
  const { state } = world
  const { dna, part } = KIND[boss.id]
  world.boss = null
  world.bosses = [...world.bosses, boss.id]
  events.push({ type: 'bossDefeated', boss: boss.id })
  state.dnaEarned += dna
  events.push({ type: 'won', dna })
  // A peça do chefe vai direto para a bolsa, mesmo cheia, para não se perder.
  const uid = Math.max(0, ...state.items.map((i) => i.uid)) + 1
  const item = rollItem(world.rng, part, BALANCE.bossOdds, uid)
  state.items = [...state.items, item]
  events.push({ type: 'itemFound', item })
  if (boss.id !== 'bolhao') return
  // O que se comeu parado no 5 não pula níveis.
  state.growth = BALANCE.levelThresholds[4]!
  while (state.level < 6) events.push({ type: 'levelUp', level: ++state.level })
}
