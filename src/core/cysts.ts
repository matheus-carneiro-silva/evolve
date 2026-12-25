import { BALANCE } from '../content/balance'
import { bodyCircles } from './abundance'
import { STEPS_PER_SECOND } from './clock'
import { baseSpeed, grown } from './growth'
import { bag, rollItem } from './items'
import { pushOut } from './rocks'
import { mouthPoint } from './stats'
import type { CystDef, CystId, GameEvent, Vec2, World } from './types'
import { dist } from './vec'

const stateOf = (world: World, def: CystDef) => world.cysts.find((c) => c.id === def.id)!

export const clearOfCysts = (world: World, p: Vec2, margin: number) =>
  world.map.cysts.every((c) => stateOf(world, c).open || dist(c.at, p) > c.radius + margin)

/** Cistos cuja peça já foi pega: os abertos com a peça ainda na água voltam fechados. */
export const takenCysts = (world: World): CystId[] =>
  world.cysts.filter((c) => c.open && !world.pickups.some((p) => p.cyst === c.id)).map((c) => c.id)

/** Fechado, o cisto é sólido e racha com mordidas e batidas do jogador. */
export function updateCysts(world: World, events: GameEvent[]) {
  for (const def of world.map.cysts) {
    const state = stateOf(world, def)
    if (state.open) continue
    if (world.player.alive && world.tick >= world.player.chewUntil && strikes(world, def)) {
      world.player.chewUntil = world.tick + BALANCE.biteSeconds * STEPS_PER_SECOND
      state.hits++
      events.push({ type: 'cystHit', cyst: def.id })
      if (state.hits >= BALANCE.cystHits) {
        state.open = true
        world.pickups.push({ item: cystItem(world, def), pos: { ...def.at }, cyst: def.id })
        events.push({ type: 'cystOpened', cyst: def.id })
        continue
      }
    }
    for (const c of [world.player, ...world.npcs]) pushOut(c, def)
  }
  collect(world, events)
}

const cystItem = ({ rng }: World, { part, fixed }: CystDef) =>
  fixed ? { ...rollItem(rng, part, { comum: 1, mutante: 0, aberrante: 0 }, 0), keep: true } : rollItem(rng, part, BALANCE.cystOdds, 0)

function strikes({ player, stats }: World, { at, radius }: CystDef): boolean {
  if (stats.mouths.some((m) => dist(mouthPoint(player, m), at) <= radius + player.radius * m.reach)) return true
  const fast = Math.hypot(player.vel.x, player.vel.y) > BALANCE.ramShare * baseSpeed(player.radius) * stats.speed
  return fast && bodyCircles(player).some((p) => dist(p, at) <= radius + player.radius * BALANCE.bodyCircleRadius)
}

function collect(world: World, events: GameEvent[]) {
  const { player, state } = world
  if (!player.alive) return
  world.pickups = world.pickups.filter(({ item, pos }) => {
    if (dist(player.pos, pos) > player.radius * 1.2 + BALANCE.pickupRadius * grown(player.radius)) return true
    if (bag(state).length >= BALANCE.bagSize) {
      if (world.tick >= world.bagWarnAt) {
        world.bagWarnAt = world.tick + BALANCE.bagWarnSeconds * STEPS_PER_SECOND
        events.push({ type: 'bagFull' })
      }
      return true
    }
    const found = { ...item, uid: Math.max(0, ...state.items.map((i) => i.uid)) + 1 }
    state.items = [...state.items, found]
    events.push({ type: 'itemFound', item: found })
    return false
  })
}
