import { bag } from '../core/items'
import { dnaLeft, priceOf } from '../core/tree'
import type { World } from '../core/types'
import { dist } from '../core/vec'

export const HINTS = ['nadar', 'comer', 'cisto', 'par', 'arvore', 'jato'] as const
export type HintId = (typeof HINTS)[number]

/** A dica que serve para este momento, se ainda não foi vista. */
export function nextHint(world: World, seen: readonly string[]): HintId | null {
  const { player, state, stats, map, cysts } = world
  if (!player.alive) return null
  const starting = state.growth < 20 && state.level === 1
  const useful: Record<HintId, boolean> = {
    jato: stats.jet !== null,
    par: bag(state).length > 0,
    arvore: !state.tree.length && dnaLeft(state) >= priceOf(0, 'pequeno'),
    cisto: map.cysts.some((c, i) => !cysts[i]!.open && dist(c.at, player.pos) < c.radius + player.radius * 9),
    nadar: starting,
    comer: starting && seen.includes('nadar'),
  }
  return (Object.keys(useful) as HintId[]).find((id) => useful[id] && !seen.includes(id)) ?? null
}
