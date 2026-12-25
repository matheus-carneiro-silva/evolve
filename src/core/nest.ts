import { BALANCE } from '../content/balance'
import { SPECIES } from '../content/species'
import { DT, STEPS_PER_SECOND } from './clock'
import type { GameEvent, NestDef, World } from './types'
import { dist } from './vec'

const nestAt = (world: World): NestDef | undefined =>
  world.map.nests.find((n) => dist(n.at, world.player.pos) <= n.radius)

/** Ninguém engole o jogador no ninho nem logo depois de renascer. */
export const isProtected = (world: World) =>
  !world.player.alive || nestAt(world) !== undefined || world.tick < world.protectedUntil

export function killPlayer(world: World, events: GameEvent[], eaten = true) {
  world.player.alive = false
  world.ability.until = 0
  world.player.vel = { x: 0, y: 0 }
  world.respawnAt = world.tick + Math.round(BALANCE.respawnSeconds * STEPS_PER_SECOND)
  events.push({ type: 'playerDied', eaten })
}

export function updateNests(world: World, events: GameEvent[]) {
  repelHunters(world)
  if (!world.player.alive) {
    if (world.tick >= world.respawnAt) respawn(world, events)
    return
  }
  const nest = nestAt(world)
  if (nest && world.inNest !== nest.id) {
    world.lastNest = nest.id
    events.push({ type: 'nest', nest: nest.id })
  }
  world.inNest = nest?.id ?? null
}

function respawn(world: World, events: GameEvent[]) {
  const nest = world.map.nests.find((n) => n.id === world.lastNest) ?? world.map.nests[0]!
  const { player } = world
  player.alive = true
  player.hp = world.stats.life
  player.poison = null
  player.stunUntil = 0
  player.pos = { ...nest.at }
  player.prev = { ...nest.at }
  player.angle = player.prevAngle = 0
  world.inNest = nest.id
  world.protectedUntil = world.tick + BALANCE.protectionSeconds * STEPS_PER_SECOND
  events.push({ type: 'respawned' })
}

function repelHunters(world: World) {
  const push = BALANCE.nestPush * world.map.scale
  for (const c of world.npcs) {
    if (SPECIES[c.species].diet !== 'carne') continue
    for (const nest of world.map.nests) {
      const d = dist(c.pos, nest.at)
      if (d > nest.radius + c.radius * 1.2) continue
      const a = d > 0.01 ? Math.atan2(c.pos.y - nest.at.y, c.pos.x - nest.at.x) : 0
      c.pos.x += Math.cos(a) * push * DT
      c.pos.y += Math.sin(a) * push * DT
    }
  }
}
