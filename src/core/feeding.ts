import { BALANCE } from '../content/balance'
import { SPECIES } from '../content/species'
import { DT } from './clock'
import { foodYield, levelForGrowth, radiusForLevel } from './growth'
import { mouthPoint, statsOf } from './stats'
import type { Creature, Food, FoodKind, GameEvent, Mouth, Stats, Vec2, World } from './types'
import { dist } from './vec'

type Target = { pos: Vec2; radius: number }

/** A boca que toca o alvo e mais aproveita dele, se houver. */
export function touchingMouth(c: Creature, stats: Stats, kind: FoodKind, target: Target): Mouth | null {
  let best: Mouth | null = null
  for (const m of stats.mouths)
    if (m.eats[kind] > (best?.eats[kind] ?? 0) && dist(mouthPoint(c, m), target.pos) <= c.radius * m.reach + target.radius)
      best = m
  return best
}

/** Soma crescimento e DNA ao jogador e avisa cada nível alcançado. */
export function gain(world: World, kind: FoodKind, foodRadius: number, mouth: Mouth, events: GameEvent[]) {
  const { state, player } = world
  const amount = BALANCE.foodValue[kind] * mouth.eats[kind] * foodYield(foodRadius, player.radius)
  state.growth += amount
  state.dnaEarned += amount
  events.push({ type: 'ate', food: kind, dna: amount, growth: amount })
  const reached = levelForGrowth(state.growth)
  while (state.level < reached) events.push({ type: 'levelUp', level: ++state.level })
}

/** O sifão puxa a comida solta que serve para a boca. */
function siphon(world: World) {
  const { player, stats, foods } = world
  for (const m of stats.mouths) {
    if (!m.pulls) continue
    const at = mouthPoint(player, m)
    for (const f of foods) {
      const d = dist(f.pos, at)
      if (d < 1e-6 || d > player.radius * BALANCE.siphonReach + f.radius || !m.eats[f.kind]) continue
      const pull = Math.min(d, player.radius * BALANCE.siphonSpeed * DT)
      f.pos = { x: f.pos.x + ((at.x - f.pos.x) / d) * pull, y: f.pos.y + ((at.y - f.pos.y) / d) * pull }
    }
  }
}

/** Jogador e presas comem as algas que tocam com a boca. */
export function feedEveryone(world: World, events: GameEvent[]) {
  const { player } = world
  if (player.alive) siphon(world)
  world.foodGrid.rebuild(world.foods)
  const eaten = new Set<Food>()
  const bites = (c: Creature) => {
    const stats = statsOf(world, c)
    return stats.mouths.flatMap((m) => world.foodGrid.near(mouthPoint(c, m), c.radius * m.reach)).flatMap((food) => {
      const mouth = eaten.has(food) ? null : touchingMouth(c, stats, food.kind, food)
      return mouth ? [{ food, mouth }] : []
    })
  }

  if (player.alive)
    for (const { food, mouth } of bites(player)) {
      // Duas bocas podem tocar a mesma comida.
      if (eaten.has(food)) continue
      eaten.add(food)
      gain(world, food.kind, food.radius, mouth, events)
    }
  for (const c of world.npcs) {
    if (SPECIES[c.species].diet !== 'algas' || c.mind.hunger < 0.3) continue
    const first = bites(c)[0]
    if (!first) continue
    eaten.add(first.food)
    c.mind.hunger = 0
  }
  if (!eaten.size) return
  world.foods = world.foods.filter((f) => !eaten.has(f))
}

export function resizePlayer(world: World) {
  const target = radiusForLevel(world.state.level)
  world.player.radius += (target - world.player.radius) * (1 - Math.exp(-DT / BALANCE.resizeTime))
}
