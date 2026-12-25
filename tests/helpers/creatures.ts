import type { SpeciesId, Vec2, World } from '../../src/core/types'
import { makeNpc } from '../../src/core/spawner'

/** Põe uma criatura no mundo, já parada e sem reposição automática em volta. */
export function put(world: World, species: SpeciesId, at: Vec2, radius: number, angle = 0) {
  const npc = makeNpc(world, species, at, radius, angle)
  world.npcs.push(npc)
  return npc
}

/** Primeiro número inválido encontrado em qualquer lugar do mundo. */
export function findNaN(value: unknown, path = 'world'): string | null {
  if (typeof value === 'number') return Number.isFinite(value) ? null : path
  if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) {
      const bad = findNaN(v, `${path}.${k}`)
      if (bad) return bad
    }
  return null
}
