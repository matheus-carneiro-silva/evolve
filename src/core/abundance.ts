import { BALANCE } from '../content/balance'
import { DT } from './clock'
import { viewRadius } from './growth'
import type { AbundanceDef, Vec2, World } from './types'
import { clamp, dist } from './vec'

const stateOf = (world: World, spot: AbundanceDef) => world.abundances.find((a) => a.id === spot.id)!

export const isFull = (world: World, spot: AbundanceDef) => stateOf(world, spot).phase === 'cheio'

/** Raio em que a comida se concentra: o ponto todo, ou o que cabe perto da tela. */
export const coreRadius = (spot: AbundanceDef, view: number) =>
  Math.min(spot.radius, view * BALANCE.abundanceCoreViews)

/** De 0 a 1: quanto a fartura pesa na população, crescendo antes de ela entrar na tela. */
export function presence(world: World, spot: AbundanceDef): number {
  if (!isFull(world, spot)) return 0
  const view = viewRadius(world.state.level)
  const gap = dist(spot.at, world.player.pos) - spot.radius
  return clamp((2.2 * view - gap) / (1.2 * view), 0, 1)
}

/** Fartura cheia mais próxima cujo cheiro chega até aqui. */
export const scentOf = (world: World, from: Vec2): AbundanceDef | undefined =>
  world.map.abundances
    .filter((a) => isFull(world, a) && dist(a.at, from) <= a.radius * BALANCE.abundanceScent)
    .sort((a, b) => dist(a.at, from) - dist(b.at, from))[0]

export function updateAbundance(world: World) {
  const active = viewRadius(world.state.level) * BALANCE.activeViews
  for (const spot of world.map.abundances) {
    const state = stateOf(world, spot)
    if (state.stock < spot.capacity * BALANCE.abundanceEmpty) state.phase = 'esgotado'
    state.awayFor = dist(spot.at, world.player.pos) > spot.radius + active ? state.awayFor + DT : 0
    if (state.awayFor < spot.regrowSeconds) continue
    state.stock = spot.capacity
    state.phase = 'cheio'
  }
}
