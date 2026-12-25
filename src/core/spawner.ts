import { BALANCE } from '../content/balance'
import { SPECIES } from '../content/species'
import { coreRadius, isFull, presence } from './abundance'
import { STEPS_PER_SECOND } from './clock'
import { viewRadius } from './growth'
import { between, nextFloat } from './rng'
import type { AbundanceDef, Npc, SpeciesId, Vec2, World } from './types'
import { clamp, dist } from './vec'
import { makeCreature } from './world'

/** Quantas criaturas manter em volta do jogador: mais gente perto de uma fartura. */
export function spawnTarget(world: World): number {
  const extra = world.map.abundances.reduce(
    (sum, spot) => sum + (spot.crowd - 1) * BALANCE.openWaterCreatures * presence(world, spot),
    0,
  )
  return Math.min(BALANCE.maxCreatures, Math.round(BALANCE.openWaterCreatures + extra))
}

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

const insideMap = (world: World, p: Vec2) => Math.hypot(p.x, p.y) < world.map.radius * 0.95

/** Ponto a uma distância de min a max do centro; `spread` 0,5 espalha por igual na área. */
function pointAround(world: World, center: Vec2, min: number, max: number, spread = 0.5): Vec2 {
  const t = nextFloat(world.rng)
  const r = spread === 0.5 ? Math.sqrt(min * min + t * (max * max - min * min)) : min + t * (max - min)
  const a = between(world.rng, 0, 2 * Math.PI)
  return { x: center.x + Math.cos(a) * r, y: center.y + Math.sin(a) * r }
}

/** Ponto num anel em volta do jogador, dentro do mapa. */
function ringPoint(world: World, min: number, max: number): Vec2 | null {
  for (let i = 0; i < 6; i++) {
    const p = pointAround(world, world.player.pos, min, max)
    if (insideMap(world, p)) return p
  }
  return null
}

/** Ponto na fartura, desde que fora da tela. */
function crowdPoint(world: World, hidden: number): Vec2 | null {
  const spot = world.map.abundances.find((a) => presence(world, a) > 0)
  if (!spot || nextFloat(world.rng) > 0.6) return null
  const p = pointAround(world, spot.at, 0, spot.radius)
  return dist(p, world.player.pos) > hidden ? p : null
}

function spawnCreature(world: World, view: number) {
  const giant =
    world.tick >= BALANCE.giantGraceSeconds * STEPS_PER_SECOND &&
    !world.npcs.some((c) => SPECIES[c.species].role === 'gigante')
  // O gigante tem lugar garantido, mesmo com a água cheia de presas.
  const room = giant ? BALANCE.maxCreatures : spawnTarget(world)
  if (world.npcs.length >= room) return
  const [species, radius] = giant ? (['bocarra', SPECIES.bocarra.radius[0]] as const) : pickPrey(world)
  const hidden = view * 1.05 + radius * 1.3
  const at =
    (giant ? null : crowdPoint(world, hidden)) ??
    ringPoint(world, hidden, Math.max(view * BALANCE.spawnViews, view + radius * 3))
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

function addAlga(world: World, pos: Vec2, source: string | null) {
  if (world.foods.length >= BALANCE.maxFoods) return
  const radius = between(world.rng, ...BALANCE.algaRadius)
  world.foods.push({ id: world.nextId++, kind: 'alga', pos, radius, source })
}

function spawnFood(world: World, view: number) {
  const loose = world.foods.filter((f) => f.source === null).length
  const missing = BALANCE.openWaterFoods - loose
  // No começo, enche também a área visível; depois, só fora da tela.
  const first = world.tick === 0
  const min = first ? world.player.radius * 3 : view * 1.05
  for (let i = 0; i < (first ? missing : Math.min(missing, 3)); i++) {
    const pos = crumbPoint(world, view) ?? ringPoint(world, min, view * BALANCE.spawnViews)
    if (pos) addAlga(world, pos, null)
  }
  for (const spot of world.map.abundances) fillAbundance(world, spot, view)
}

/** Migalha perto de uma fartura, mais comum quanto mais perto dela. */
function crumbPoint(world: World, view: number): Vec2 | null {
  const spot = world.map.abundances.find((a) => isFull(world, a) && presence(world, a) > 0)
  if (!spot || nextFloat(world.rng) > BALANCE.crumbShare) return null
  const p = pointAround(world, spot.at, spot.radius, spot.radius * BALANCE.abundanceScent, 1)
  const d = dist(p, world.player.pos)
  return insideMap(world, p) && d > view * 1.05 && d < view * BALANCE.spawnViews ? p : null
}

/** Mantém o miolo da fartura cheio. À vista do jogador, brota devagar. */
function fillAbundance(world: World, spot: AbundanceDef, view: number) {
  if (!isFull(world, spot) || presence(world, spot) === 0) return
  const core = coreRadius(spot, view)
  const openDensity = BALANCE.openWaterFoods / (view * BALANCE.spawnViews) ** 2
  const stock = world.abundances.find((a) => a.id === spot.id)!.stock
  const wanted = Math.min(stock, Math.round(openDensity * BALANCE.abundanceDensity * core ** 2))
  let missing = wanted - world.foods.filter((f) => f.source === spot.id).length
  for (let i = 0; i < 6 && missing > 0; i++) {
    const p = pointAround(world, spot.at, 0, core)
    const visible = dist(p, world.player.pos) < view * 1.05
    if (visible && world.tick % 30 !== 0 && world.tick > 0) continue
    addAlga(world, p, spot.id)
    missing--
  }
}
