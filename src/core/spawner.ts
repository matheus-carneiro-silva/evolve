import { BALANCE } from '../content/balance'
import { SPECIES } from '../content/species'
import { viewRadius } from './growth'
import { between, nextFloat } from './rng'
import type { Npc, SpeciesId, Vec2, World } from './types'
import { clamp, dist } from './vec'
import { makeCreature } from './world'

/** Quantas criaturas manter em volta do jogador. */
export const spawnTarget = (_world: World) => BALANCE.openWaterCreatures

export function makeNpc(world: World, species: SpeciesId, at: Vec2, radius: number, angle = 0): Npc {
  return {
    ...makeCreature(world.nextId++, species, at, radius, angle),
    species,
    mind: { state: 'passear', since: world.tick, heading: angle, goal: null, hunger: 0.5, tiredUntil: 0 },
  }
}

export function updateSpawns(world: World) {
  if (!world.spawning) return
  const view = viewRadius(world.state.level)
  const active = view * BALANCE.activeViews
  const { player } = world
  world.npcs = world.npcs.filter((c) => dist(c.pos, player.pos) <= active)
  world.foods = world.foods.filter((f) => dist(f.pos, player.pos) <= active)
  spawnCreature(world, view)
  spawnFood(world, view)
}

/** Ponto sorteado por área num anel em volta do jogador, dentro do mapa. */
function ringPoint(world: World, min: number, max: number): Vec2 | null {
  for (let i = 0; i < 6; i++) {
    const r = Math.sqrt(between(world.rng, min * min, max * max))
    const a = between(world.rng, 0, 2 * Math.PI)
    const p = { x: world.player.pos.x + Math.cos(a) * r, y: world.player.pos.y + Math.sin(a) * r }
    if (Math.hypot(p.x, p.y) < world.map.radius * 0.95) return p
  }
  return null
}

function spawnCreature(world: World, view: number) {
  if (world.npcs.length >= Math.min(BALANCE.maxCreatures, spawnTarget(world))) return
  const giant = !world.npcs.some((c) => SPECIES[c.species].role === 'gigante')
  const [species, radius] = giant ? (['bocarra', SPECIES.bocarra.radius[0]] as const) : pickPrey(world)
  const at = ringPoint(world, view * 1.05 + radius * 1.3, Math.max(view * BALANCE.spawnViews, view + radius * 3))
  if (!at || world.map.nests.some((n) => giant && dist(n.at, at) < n.radius + radius * 2)) return
  world.npcs.push(makeNpc(world, species, at, radius, between(world.rng, -Math.PI, Math.PI)))
}

/** Presa que caiba na boca do jogador, entre as espécies que têm esse tamanho. */
function pickPrey(world: World): readonly [SpeciesId, number] {
  const [lo, hi] = BALANCE.preyRatio
  const wanted = between(world.rng, lo, hi) * world.player.radius
  const options = Object.values(SPECIES).filter(
    (s) => s.role === 'presa' && wanted >= s.radius[0] && wanted <= s.radius[1],
  )
  const species = options[Math.floor(nextFloat(world.rng) * options.length)] ?? SPECIES.pingo
  return [species.id, clamp(wanted, ...species.radius)]
}

function spawnFood(world: World, view: number) {
  const missing = Math.min(BALANCE.maxFoods, BALANCE.openWaterFoods) - world.foods.length
  // No começo, enche também a área visível; depois, só fora da tela.
  const first = world.tick === 0
  const min = first ? world.player.radius * 3 : view * 1.05
  for (let i = 0; i < (first ? missing : Math.min(missing, 3)); i++) {
    const pos = ringPoint(world, min, view * BALANCE.spawnViews)
    if (pos)
      world.foods.push({
        id: world.nextId++,
        kind: 'alga',
        pos,
        radius: between(world.rng, ...BALANCE.algaRadius),
        source: null,
      })
  }
}
