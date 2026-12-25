import { BALANCE } from '../content/balance'
import { SPECIES } from '../content/species'
import { useAbility } from './abilities'
import { biteBlocks, collideBlocks, updateAbundance } from './abundance'
import { think } from './ai/behaviors'
import { resolveContacts } from './contact'
import { updateBoss } from './boss'
import { tendWounds } from './combat'
import { drift } from './currents'
import { updateCysts } from './cysts'
import { feedEveryone, resizePlayer } from './feeding'
import { baseSpeed, radiusForLevel } from './growth'
import { updateMate } from './mate'
import { sanitizeDir, swim } from './movement'
import { updateNests } from './nest'
import { collideRocks } from './rocks'
import { updateSpawns } from './spawner'
import { statsOf } from './stats'
import type { GameEvent, Intent, World } from './types'

/** Avança a simulação em 1/60 s, alterando o mundo, e conta o que aconteceu. */
export function step(world: World, intent: Intent): GameEvent[] {
  const events: GameEvent[] = []
  const { player, map } = world
  updateAbundance(world)
  updateSpawns(world)
  for (const c of [player, ...world.npcs]) {
    c.prev = { ...c.pos }
    c.prevAngle = c.angle
  }
  const dancing = updateMate(world, intent.mate === true, events)
  if (player.alive) {
    const { speed, turn, rules } = world.stats
    const top = baseSpeed(player.radius) * speed
    if (useAbility(world, intent.ability && !dancing, events)) {
      const ahead = { x: Math.cos(player.angle), y: Math.sin(player.angle) }
      swim(player, ahead, { maxSpeed: top * BALANCE.jetSpeed, turn }, map.radius)
    } else swim(player, dancing ? { x: 0, y: 0 } : sanitizeDir(intent.dir), { maxSpeed: top, turn, glides: rules.has('planar') }, map.radius)
  }
  if (player.alive && !dancing) drift(world, player)
  const pace = baseSpeed(radiusForLevel(world.state.level))
  for (const c of world.npcs) {
    if (c === world.boss?.body) continue
    const { speed, turn } = statsOf(world, c)
    const { speedFactor, turnFactor = 1 } = SPECIES[c.species]
    swim(c, think(world, c), { maxSpeed: pace * speedFactor * speed, turn: turn * turnFactor }, map.radius)
    drift(world, c)
  }
  resolveContacts(world, events)
  updateBoss(world, events)
  collideBlocks(world)
  collideRocks(world)
  updateCysts(world, events)
  feedEveryone(world, events)
  biteBlocks(world, events)
  resizePlayer(world)
  updateNests(world, events)
  tendWounds(world, events)
  world.tick++
  return events
}
