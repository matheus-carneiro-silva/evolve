import { openMaps } from '../content/maps'
import { SPECIES } from '../content/species'
import { canHurt } from '../core/boss'
import { bag } from '../core/items'
import { dnaLeft, priceOf } from '../core/tree'
import type { World } from '../core/types'
import { dist } from '../core/vec'

export const HINTS = ['nadar', 'comer', 'cisto', 'par', 'arvore', 'jato', 'vida', 'lutar', 'desarmado', 'chefe', 'poder', 'lama', 'viajar', 'sugador'] as const
export type HintId = (typeof HINTS)[number]

/** A dica que serve para este momento, se ainda não foi vista. */
export function nextHint(world: World, seen: readonly string[]): HintId | null {
  const { player, state, stats, map, cysts, boss } = world
  if (!player.alive) return null
  const starting = state.growth < 20 && state.level === 1
  const armed = canHurt(world)
  const lair = world.boss && map.boss && dist(map.boss.at, player.pos) < map.boss.radius + player.radius * 9
  const rival = world.npcs.some((c) => SPECIES[c.species].role === 'rival' && dist(c.pos, player.pos) < player.radius * 10)
  const useful: Record<HintId, boolean> = {
    desarmado: Boolean(lair) && !armed,
    chefe: Boolean(lair) && armed && boss?.id === 'bolhao',
    sugador: Boolean(lair) && armed && boss?.id === 'sugador',
    lama: map.mud.some((m) => dist(m.at, player.pos) < m.radius + player.radius * 4),
    viajar: world.inNest !== null && openMaps(world.bosses).length > 1 && map.id === 'gota',
    vida: player.hp < stats.life / 2,
    jato: stats.ability?.part === 'jato',
    poder: Boolean(stats.ability) && stats.ability?.part !== 'jato',
    lutar: rival && armed,
    par: bag(state).length > 0,
    arvore: !state.tree.length && dnaLeft(state) >= priceOf(0, 'pequeno'),
    cisto: map.cysts.some((c, i) => !cysts[i]!.open && dist(c.at, player.pos) < c.radius + player.radius * 9),
    nadar: starting,
    comer: starting && seen.includes('nadar'),
  }
  return (Object.keys(useful) as HintId[]).find((id) => useful[id] && !seen.includes(id)) ?? null
}
