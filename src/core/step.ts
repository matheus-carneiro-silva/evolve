import { feedPlayer, resizePlayer } from './feeding'
import { baseSpeed } from './growth'
import { sanitizeDir, swim } from './movement'
import type { GameEvent, Intent, World } from './types'

/** Avança a simulação em 1/60 s, alterando o mundo, e conta o que aconteceu. */
export function step(world: World, intent: Intent): GameEvent[] {
  const events: GameEvent[] = []
  const { player } = world
  player.prev = { ...player.pos }
  player.prevAngle = player.angle
  swim(player, sanitizeDir(intent.dir), baseSpeed(player.radius), world.map.radius)
  feedPlayer(world, events)
  resizePlayer(world)
  world.tick++
  return events
}
