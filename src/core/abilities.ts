import { BALANCE } from '../content/balance'
import { STEPS_PER_SECOND } from './clock'
import { baseSpeed } from './growth'
import type { GameEvent, World } from './types'
import { angleDelta, dist } from './vec'

/** Dispara a habilidade, se houver e estiver pronta. Devolve se o jato está empurrando neste passo. */
export function useAbility(world: World, pressed: boolean, events: GameEvent[]): boolean {
  const { player, stats, tick, ability } = world
  const power = stats.ability
  if (!power) return false
  if (pressed && tick >= ability.readyAt) {
    ability.readyAt = tick + Math.round(power.recharge * STEPS_PER_SECOND)
    ability.until = tick + Math.round(power.seconds * STEPS_PER_SECOND)
    const speed = baseSpeed(player.radius) * stats.speed * BALANCE.jetSpeed
    player.vel = { x: Math.cos(player.angle) * speed, y: Math.sin(player.angle) * speed }
    if (stats.rules.has('esguicho')) squirt(world, speed)
    events.push({ type: 'abilityUsed', part: power.part })
  }
  return tick < ability.until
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
