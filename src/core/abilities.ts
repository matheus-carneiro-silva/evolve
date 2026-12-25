import { BALANCE } from '../content/balance'
import { STEPS_PER_SECOND } from './clock'
import { bossHold, wound } from './combat'
import { baseSpeed } from './growth'
import type { GameEvent, World } from './types'
import { angleDelta, dist } from './vec'

const steps = (seconds: number) => Math.round(seconds * STEPS_PER_SECOND)

/** Dispara a habilidade, se houver e estiver pronta. Devolve se o jato está empurrando neste passo. */
export function useAbility(world: World, pressed: boolean, events: GameEvent[]): boolean {
  const { player, stats, tick, ability } = world
  const power = stats.ability
  if (!power) return false
  if (pressed && tick >= ability.readyAt) {
    ability.readyAt = tick + steps(power.recharge)
    ability.until = tick + steps(power.seconds)
    events.push({ type: 'abilityUsed', part: power.part })
    if (power.part === 'jato') {
      const speed = baseSpeed(player.radius) * stats.speed * BALANCE.jetSpeed
      player.vel = { x: Math.cos(player.angle) * speed, y: Math.sin(player.angle) * speed }
      if (stats.rules.has('esguicho')) squirt(world, speed)
    }
    if (power.part === 'choque') shock(world, events)
  }
  const active = tick < ability.until
  if (active && power.part === 'veneno' && (ability.until - tick) % BALANCE.cloud.every === 0)
    world.clouds.push({ pos: { ...player.pos }, radius: player.radius * BALANCE.cloud.radius, until: tick + steps(BALANCE.cloud.seconds) })
  return active && power.part === 'jato'
}

/** Empurra quem está logo atrás; os maiores mal sentem. */
function squirt({ player, npcs }: World, speed: number) {
  for (const c of npcs) {
    if (dist(c.pos, player.pos) - c.radius > player.radius * BALANCE.squirtReach) continue
    const toward = Math.atan2(c.pos.y - player.pos.y, c.pos.x - player.pos.x)
    if (Math.abs(angleDelta(player.angle + Math.PI, toward)) > BALANCE.squirtSpread) continue
    const push = speed * Math.min(1, player.radius / c.radius)
    c.vel.x += Math.cos(toward) * push
    c.vel.y += Math.sin(toward) * push
  }
}

/** Alcance do choque a partir do centro do corpo. */
export const shockReach = ({ player, stats }: World) => player.radius * (1 + BALANCE.shock.reach * (stats.ability?.reach ?? 1))

/** Descarga em volta: fere e paralisa. Chefe não paralisa. */
function shock(world: World, events: GameEvent[]) {
  const { player, npcs, stats, tick } = world
  const { damage, stun, drain } = BALANCE.shock
  for (const c of [...npcs]) {
    if (!c.alive || dist(c.pos, player.pos) - c.radius > shockReach(world)) continue
    if (c !== world.boss?.body) {
      c.stunUntil = tick + steps(stun)
      c.vel = { x: 0, y: 0 }
    }
    wound(world, c, damage * (stats.ability!.force ?? 1) * (1 - bossHold(world, c)), player.id, events)
    if (stats.rules.has('dreno')) player.hp = Math.min(stats.life, player.hp + drain)
  }
}

/** O rastro de veneno fere quem passa nele; nuvens sobrepostas não somam. */
export function updateClouds(world: World, events: GameEvent[]) {
  const { tick, stats, player } = world
  world.clouds = world.clouds.filter((c) => tick < c.until)
  if (tick % 30 !== 0) return
  for (const c of world.npcs)
    if (c.alive && inCloud(world, c.pos, c.radius))
      wound(world, c, (BALANCE.cloud.damage / 2) * (stats.ability?.force ?? 1) * (1 - bossHold(world, c)), player.id, events)
}

export const inCloud = ({ clouds }: World, p: { x: number; y: number }, margin = 0) => clouds.some((c) => dist(c.pos, p) < c.radius + margin * 0.6)
