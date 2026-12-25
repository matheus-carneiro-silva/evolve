import { BALANCE } from '../content/balance'
import { PARTS } from '../content/parts'
import { SPECIES } from '../content/species'
import { bodyCircles } from './abundance'
import { DT, STEPS_PER_SECOND } from './clock'
import { grown } from './growth'
import { rollItem, STARTERS } from './items'
import { isProtected, killPlayer } from './nest'
import { between, nextFloat } from './rng'
import { outOfRocks } from './rocks'
import { inMud } from './senses'
import { bodyOf, mouthPoint, statsOf } from './stats'
import type { Creature, GameEvent, Id, Npc, Sector, Vec2, World } from './types'
import { angleDelta, clamp, dist } from './vec'

const seconds = (n: number) => Math.round(n * STEPS_PER_SECOND)

export const lifeOf = (world: World, c: Creature) =>
  c.species === 'player' ? world.stats.life : (SPECIES[c.species].life ?? BALANCE.life)

/** Ângulo do contorno que aponta para um lugar do mundo, na mesma medida das peças. */
function edgeAngle(world: World, c: Creature, p: Vec2): number {
  const { length, width } = bodyOf(world, c)
  const a = Math.atan2(p.y - c.pos.y, p.x - c.pos.x) - c.angle
  return Math.atan2(Math.sin(a) / (BALANCE.bodyHalfWidth * width), Math.cos(a) / (BALANCE.bodyHalfLength * length))
}

const covering = (sectors: readonly Sector[], angle: number) =>
  sectors.filter((s) => Math.abs(angleDelta(s.angle, angle)) <= s.half)

/** Parte do que segura um chefe quando não está no momento fraco dele. */
export function bossHold({ boss }: World, target: Creature): number {
  if (boss?.body !== target) return 0
  return boss.id === 'bolhao' ? (boss.phase === 'cansado' ? 0 : BALANCE.boss.block) : boss.phase === 'engasgado' ? 0 : BALANCE.sucker.block
}

/** Parte do golpe que o alvo segura naquele ponto. */
function blocked(world: World, target: Creature, from: Vec2): number {
  const angle = edgeAngle(world, target, from)
  const { boss } = world
  const hold = bossHold(world, target)
  if (hold) return hold
  // Cansado, o Bolhão só é mole por trás.
  if (boss?.id === 'bolhao' && boss.body === target && Math.cos(angle) >= -0.2) return BALANCE.boss.block
  return Math.min(BALANCE.maxBlock, covering(statsOf(world, target).guards, angle).reduce((sum, s) => sum + s.value, 0))
}

export const byId = (world: World, id: Id): Creature | undefined =>
  id === world.player.id ? world.player : world.npcs.find((c) => c.id === id)

/** Tira vida, sem conferir defesa nem intervalo. */
export function wound(world: World, target: Creature, amount: number, by: Id, events: GameEvent[]) {
  if (!target.alive || (target === world.player && isProtected(world))) return
  target.hp -= amount
  target.hurtAt = world.tick
  events.push({ type: 'hit', id: target.id, by, amount })
  if (target !== world.player) {
    const { mind } = target as Npc
    mind.foe = by
    mind.foeUntil = world.tick + seconds(8)
  }
  if (target.hp <= 0) die(world, target, by, events)
}

/** Um golpe: tamanho, defesa, veneno e intervalo entre golpes do mesmo par. */
export function strike(world: World, attacker: Creature, target: Creature, base: number, from: Vec2, events: GameEvent[]) {
  if (!attacker.alive || !target.alive || world.tick < attacker.stunUntil || (target === world.player && isProtected(world))) return
  const pair = `${attacker.id}>${target.id}`
  const last = world.strikes.get(pair)
  if (last !== undefined && world.tick - last < seconds(BALANCE.strikeSeconds)) return
  world.strikes.set(pair, world.tick)
  const sly = attacker === world.player && world.stats.rules.has('mira') && Math.cos(edgeAngle(world, target, from)) < -0.5
  const full = base * clamp(attacker.radius / target.radius, ...BALANCE.sizeDamage) * (sly ? BALANCE.aimBonus : 1)
  const held = blocked(world, target, from)
  wound(world, target, full * (1 - held), attacker.id, events)
  if (attacker !== world.player && attacker !== world.boss?.body)
    (attacker as Npc).mind.recoilUntil = world.tick + seconds(BALANCE.recoilSeconds)
  if (target.alive && statsOf(world, attacker).venom)
    target.poison = { until: world.tick + seconds(BALANCE.poisonSeconds), by: attacker.id }
  if (held > 0 && target === world.player && world.stats.rules.has('ricochete')) wound(world, attacker, full * held, target.id, events)
}

/** O melhor golpe que `a` acerta em `b` neste passo: mordida ou espinho virado para ele. */
export function attack(world: World, a: Creature, b: Creature, contact: { near: boolean; point: Vec2 }, events: GameEvent[]) {
  const { mouths, spikes } = statsOf(world, a)
  let best = 0
  let from = contact.point
  for (const m of mouths) {
    if (m.bite <= best) continue
    const tip = mouthPoint(a, m)
    if (!bodyCircles(b).some((p) => dist(p, tip) <= a.radius * m.reach + b.radius * BALANCE.bodyCircleRadius)) continue
    best = m.bite
    from = tip
  }
  if (contact.near)
    for (const s of covering(spikes, edgeAngle(world, a, contact.point)))
      if (s.value > best) [best, from] = [s.value, contact.point]
  if (best) strike(world, a, b, best, from, events)
}

function die(world: World, c: Creature, by: Id, events: GameEvent[]) {
  if (c === world.player) return killPlayer(world, events, false)
  c.alive = false
  events.push({ type: 'died', id: c.id, by })
  if (c === world.boss?.body) return
  leaveMeat(world, c)
  const def = SPECIES[(c as Npc).species]
  if (by !== world.player.id || def.role === 'presa') return
  const { state } = world
  state.dnaEarned += world.map.winDna
  events.push({ type: 'won', dna: world.map.winDna })
  if (nextFloat(world.rng) >= BALANCE.dropChance + BALANCE.dropStreak * state.dryStreak) {
    state.dryStreak++
    return
  }
  const worn = def.body.parts.map((p) => p.part).filter((p) => !STARTERS.includes(p) && PARTS[p].needs)
  const part = worn[Math.floor(nextFloat(world.rng) * worn.length)]
  if (!part) return
  state.dryStreak = 0
  world.pickups.push({ item: rollItem(world.rng, part, BALANCE.dropOdds, 0), pos: outOfRocks(world, c.pos, Math.max(BALANCE.pickupRadius * grown(world.player.radius), world.player.radius * 0.7)), cyst: null })
}

function leaveMeat(world: World, c: Creature) {
  const [few, many] = BALANCE.meatPieces
  const pieces = few + Math.floor(nextFloat(world.rng) * (many - few + 1))
  // Folga para o jogador caber: numa fresta entre pedras, ninguém alcançaria.
  const reach = Math.max(c.radius * 0.24, world.player.radius * 0.7)
  for (let i = 0; i < pieces && world.foods.length < BALANCE.maxFoods; i++) {
    const a = between(world.rng, 0, 2 * Math.PI)
    const far = c.radius * between(world.rng, 0.2, 0.8)
    const radius = c.radius * 0.24
    const pos = { x: c.pos.x + Math.cos(a) * far, y: c.pos.y + Math.sin(a) * far }
    world.foods.push({ id: world.nextId++, kind: 'carne', pos: outOfRocks(world, pos, reach), radius })
  }
}

/** Veneno, recuperação e limpeza de golpes antigos. */
export function tendWounds(world: World, events: GameEvent[]) {
  const { player, tick, stats } = world
  for (const c of [player, ...world.npcs]) {
    if (!c.alive) continue
    if (c.poison && tick >= c.poison.until) c.poison = null
    else if (c.poison && tick % 30 === 0) wound(world, c, BALANCE.poisonDamage / 2, c.poison.by, events)
    if (!c.alive || c === world.boss?.body) continue
    const top = lifeOf(world, c)
    let heal = tick - c.hurtAt > seconds(BALANCE.healDelay) ? top * BALANCE.healShare : 0
    if (c === player && world.inNest) heal += top * BALANCE.nestHealShare
    if (c === player && stats.rules.has('fotossintese') && !inMud(world, player.pos)) heal += BALANCE.photosynthesis
    c.hp = Math.min(top, c.hp + heal * DT)
  }
  world.npcs = world.npcs.filter((c) => c.alive)
  if (world.strikes.size > 200)
    for (const [pair, at] of world.strikes) if (tick - at > seconds(BALANCE.strikeSeconds)) world.strikes.delete(pair)
}
