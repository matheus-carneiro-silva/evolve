import { BALANCE } from '../content/balance'
import { SPECIES } from '../content/species'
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

/** Jogador e presas comem as algas que tocam com a boca. */
export function feedEveryone(world: World, events: GameEvent[]) {
  const { player, state } = world
  world.foodGrid.rebuild(world.foods)
  const eaten = new Set<Food>()
  const bite = (c: Creature, body: BodyPlan) =>
    world.foodGrid
      .near(mouthPoint(c, body), c.radius * BALANCE.mouthReach)
      .filter((f) => !eaten.has(f) && efficiency(body, f.kind) > 0)

  if (player.alive)
    for (const food of bite(player, state.body)) {
      eaten.add(food)
      gain(world, food.kind, food.radius, events)
    }
  for (const c of world.npcs) {
    if (SPECIES[c.species].diet !== 'algas' || c.mind.hunger < 0.3) continue
    const food = bite(c, SPECIES[c.species].body)[0]
    if (!food) continue
    eaten.add(food)
    c.mind.hunger = 0
  }
  if (!eaten.size) return
  world.foods = world.foods.filter((f) => !eaten.has(f))
  for (const food of eaten) {
    const source = world.abundances.find((a) => a.id === food.source)
    if (source) source.stock = Math.max(0, source.stock - 1)
  }
}

export function resizePlayer(world: World) {
  const target = radiusForLevel(world.state.level)
  world.player.radius += (target - world.player.radius) * (1 - Math.exp(-DT / BALANCE.resizeTime))
}
