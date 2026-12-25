import { BALANCE } from '../content/balance'
import { SPECIES } from '../content/species'
import { DT, STEPS_PER_SECOND } from './clock'
import { foodYield, levelCap, levelForGrowth, radiusForLevel } from './growth'
import { clearOfRocks } from './rocks'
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
  const dna = amount * BALANCE.dnaShare
  // No teto, o que sobra não fica guardado para virar um salto de níveis em outro lugar.
  const top = levelCap(world)
  const [floor, next] = [BALANCE.levelThresholds[top - 2] ?? 0, BALANCE.levelThresholds[top - 1] ?? Infinity]
  state.growth = Math.min(state.growth + amount, Math.max(floor, next - 1e-6))
  state.dnaEarned += dna
  const { ability, tick } = world
  if (world.stats.rules.has('jato-faminto'))
    ability.readyAt = Math.max(Math.min(tick, ability.readyAt), ability.readyAt - BALANCE.hungryJetSeconds * STEPS_PER_SECOND)
  events.push({ type: 'ate', food: kind, dna, growth: amount })
  const reached = levelForGrowth(state.growth, top)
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
      f.pos = drawn(f.pos, at, player.radius)
    }
  }
}

/** Um passo na direção da boca, na velocidade da sucção. */
function drawn(from: Vec2, to: Vec2, radius: number): Vec2 {
  const d = dist(from, to)
  const pull = Math.min(1, (radius * BALANCE.siphonSpeed * DT) / (d || 1))
  return { x: from.x + (to.x - from.x) * pull, y: from.y + (to.y - from.y) * pull }
}

/** Cílios e quimiotaxia: a comida em volta vem até a boca que mais aproveita dela, sem atravessar pedra. */
function attract(world: World) {
  const { player, stats, foods } = world
  for (const f of foods) {
    // O que está debaixo do corpo vem sempre, para ninguém rodar em volta de comida que já alcançou.
    const under = dist(f.pos, player.pos) < player.radius
    if (!stats.eats[f.kind] || (!under && dist(f.pos, player.pos) > player.radius * stats.lure + f.radius)) continue
    const mouth = stats.mouths.reduce((a, b) => (b.eats[f.kind] > a.eats[f.kind] ? b : a))
    const next = drawn(f.pos, mouthPoint(player, mouth), player.radius)
    if (under || clearOfRocks(world, next, f.radius)) f.pos = next
  }
  // Com ímã, as peças soltas também vêm.
  if (!stats.rules.has('ima')) return
  for (const p of world.pickups)
    if (dist(p.pos, player.pos) < player.radius * stats.lure * 2) p.pos = drawn(p.pos, player.pos, player.radius)
}

/** Jogador e presas comem as algas que tocam com a boca. */
export function feedEveryone(world: World, events: GameEvent[]) {
  const { player } = world
  if (player.alive) {
    siphon(world)
    attract(world)
  }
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
