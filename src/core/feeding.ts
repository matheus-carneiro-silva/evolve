import { BALANCE } from '../content/balance'
import { mouthPoint, mouthsOf } from './body'
import { DT } from './clock'
import { foodYield, levelForGrowth, radiusForLevel } from './growth'
import type { BodyPlan, Creature, Food, FoodKind, GameEvent, World } from './types'
import { dist } from './vec'

/** Quanto do alimento este corpo aproveita; zero se não come. */
export const efficiency = (body: BodyPlan, kind: FoodKind) =>
  Math.max(0, ...mouthsOf(body).map((m) => m.eats[kind]))

export const mouthTouches = (c: Creature, body: BodyPlan, target: { pos: Food['pos']; radius: number }) =>
  dist(mouthPoint(c, body), target.pos) <= c.radius * BALANCE.mouthReach + target.radius

/** Soma crescimento e DNA ao jogador e avisa cada nível alcançado. */
export function gain(world: World, kind: FoodKind, foodRadius: number, events: GameEvent[]) {
  const { state, player } = world
  const amount =
    BALANCE.foodValue[kind] * efficiency(state.body, kind) * foodYield(foodRadius, player.radius)
  state.growth += amount
  state.dnaEarned += amount
  events.push({ type: 'ate', food: kind, dna: amount, growth: amount })
  const reached = levelForGrowth(state.growth)
  while (state.level < reached) events.push({ type: 'levelUp', level: ++state.level })
}

export function feedPlayer(world: World, events: GameEvent[]) {
  const { player, state } = world
  world.foods = world.foods.filter((food) => {
    if (!efficiency(state.body, food.kind) || !mouthTouches(player, state.body, food)) return true
    gain(world, food.kind, food.radius, events)
    return false
  })
}

export function resizePlayer(world: World) {
  const target = radiusForLevel(world.state.level)
  world.player.radius += (target - world.player.radius) * (1 - Math.exp(-DT / BALANCE.resizeTime))
}
