import { SPECIES } from '../content/species'
import { biteBlocks, collideBlocks, updateAbundance } from './abundance'
import { think } from './ai/behaviors'
import { resolveContacts } from './contact'
import { feedEveryone, resizePlayer } from './feeding'
import { baseSpeed, radiusForLevel } from './growth'
import { sanitizeDir, swim } from './movement'
import { updateNests } from './nest'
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
  if (player.alive) {
    const { speed, turn, rules } = world.stats
    const fins = { maxSpeed: baseSpeed(player.radius) * speed, turn, glides: rules.has('planar') }
    swim(player, sanitizeDir(intent.dir), fins, map.radius)
  }
  const pace = baseSpeed(radiusForLevel(world.state.level))
  for (const c of world.npcs) {
    const { speed, turn } = statsOf(world, c)
    const maxSpeed = pace * SPECIES[c.species].speedFactor * speed
    swim(c, think(world, c), { maxSpeed, turn }, map.radius)
  }
  resolveContacts(world, events)
  collideBlocks(world)
  feedEveryone(world, events)
  biteBlocks(world, events)
  resizePlayer(world)
  updateNests(world, events)
  world.tick++
  return events
}
