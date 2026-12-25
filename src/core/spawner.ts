import { BALANCE } from '../content/balance'
import { SPECIES } from '../content/species'
import { clearOfBlocks, isFull, presence } from './abundance'
import { STEPS_PER_SECOND } from './clock'
import { clearOfCysts } from './cysts'
import { grown, radiusForLevel, viewRadius } from './growth'
import { between, nextFloat } from './rng'
import { clearOfRocks, inCalm } from './rocks'
import type { Npc, SpeciesId, Vec2, World } from './types'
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
    hp: SPECIES[species].life ?? BALANCE.life,
    species,
    mind: { state: 'passear', since: world.tick, heading: angle, goal: null, hunger: 0.5, tiredUntil: 0, foe: null, foeUntil: 0, recoilUntil: 0, guard: null },
  }
}

export function updateSpawns(world: World) {
  if (!world.spawning) return
  const view = viewRadius(world.state.level)
  const active = view * BALANCE.activeViews
  const { player } = world
  world.npcs = world.npcs.filter((c) => c === world.boss?.body || dist(c.pos, player.pos) <= active)
  world.foods = world.foods.filter((f) => dist(f.pos, player.pos) <= active)
  spawnCreature(world, view)
  spawnFood(world, view)
}

/** Dentro do mapa e fora de qualquer bloco ou pedra. */
const isOpenWater = (world: World, p: Vec2, margin = 0.4 * grown(world.player.radius)) =>
  Math.hypot(p.x, p.y) < world.map.radius * 0.95 && clearOfBlocks(world, p, margin) && clearOfRocks(world, p, margin) &&
  clearOfCysts(world, p, margin)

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
    if (isOpenWater(world, p)) return p
  }
  return null
}

/** Distância em que algo pode surgir. Quem ficou maior que o mapa vê tudo; aí vale a beirada. */
const outOfSight = (world: World, view: number) => Math.min(view * 1.05, world.map.radius * 0.7)

/** Um ponto dentro da lama, para quem espreita. */
function mudPoint(world: World, hidden: number, view: number): Vec2 | null {
  const near = world.map.mud.filter((m) => dist(m.at, world.player.pos) - m.radius < view * BALANCE.spawnViews)
  const mud = near[Math.floor(nextFloat(world.rng) * near.length)]
  if (!mud) return null
  const p = pointAround(world, mud.at, 0, mud.radius * 0.8)
  const d = dist(p, world.player.pos)
  return d > hidden && d < view * BALANCE.activeViews ? p : null
}

/** Ponto em volta do bloco, desde que fora da tela. */
function crowdPoint(world: World, hidden: number): Vec2 | null {
  const spot = world.map.abundances.find((a) => presence(world, a) > 0)
  if (!spot || nextFloat(world.rng) > 0.6) return null
  const p = pointAround(world, spot.at, spot.radius * 1.2, spot.radius * 2.4)
  return dist(p, world.player.pos) > hidden ? p : null
}

function spawnCreature(world: World, view: number) {
  const { map } = world
  const giant =
    world.tick >= BALANCE.giantGraceSeconds * STEPS_PER_SECOND &&
    !world.npcs.some((c) => SPECIES[c.species].role === 'gigante')
  // O gigante tem lugar garantido, mesmo com a água cheia de presas. Onde ele não cabe, vem uma presa.
  if (giant && world.npcs.length < BALANCE.maxCreatures && place(world, view, map.giant, SPECIES[map.giant].radius[0])) return
  if (spawnGuard(world, view)) return
  if (world.npcs.length - (world.boss ? 1 : 0) >= spawnTarget(world)) return
  const rival = wantsRival(world) && place(world, view, ...pickRival(world))
  if (!rival) place(world, view, ...pickPrey(world))
}

const isRival = (c: Npc) => SPECIES[c.species].role === 'rival'

/** Rivais são poucos na água aberta e mais comuns perto de uma fartura, sobretudo de carne. */
function wantsRival(world: World): boolean {
  if (inCalm(world, world.player.pos)) return false
  const crowd = world.map.abundances.reduce((sum, a) => sum + BALANCE.crowdRivals[a.kind] * presence(world, a), 0)
  const free = world.npcs.filter((c) => isRival(c) && !c.mind.guard).length
  return free < BALANCE.maxRivals + Math.floor(crowd) && nextFloat(world.rng) < BALANCE.rivalShare
}

function pickRival(world: World): readonly [SpeciesId, number] {
  const { rivals, top } = world.map
  const species = rivals[Math.floor(nextFloat(world.rng) * rivals.length)]!
  // Quem volta já grande a um lugar menor encontra os rivais do tamanho de lá.
  return [species, between(world.rng, ...BALANCE.rivalRatio) * Math.min(world.player.radius, radiusForLevel(top))]
}

/** Quem protege um cisto fechado aparece junto dele, sem ninguém ver. */
function spawnGuard(world: World, view: number): boolean {
  const { player, map, cysts, npcs } = world
  if (npcs.length >= BALANCE.maxCreatures) return false
  for (const [i, { id, at, radius, guard }] of map.cysts.entries()) {
    const d = dist(at, player.pos)
    if (!guard || cysts[i]!.open || d < view * 1.1 || d > view * BALANCE.spawnViews || npcs.some((c) => c.mind.guard === id)) continue
    const npc = makeNpc(world, guard, at, player.radius * 1.1)
    npc.pos.x += radius + npc.radius * 1.5
    npc.prev = { ...npc.pos }
    npc.mind.guard = id
    npcs.push(npc)
    return true
  }
  return false
}

/** Põe a criatura fora da tela, se o lugar sorteado servir. */
function place(world: World, view: number, species: SpeciesId, radius: number): boolean {
  const { role } = SPECIES[species]
  const giant = role === 'gigante'
  const hidden = outOfSight(world, view) + radius * 1.3
  const at =
    (SPECIES[species].lurks ? mudPoint(world, hidden, view) : null) ??
    (giant ? null : crowdPoint(world, hidden)) ??
    ringPoint(world, hidden, Math.max(view * BALANCE.spawnViews, view + radius * 3))
  if (!at || !isOpenWater(world, at, radius * 1.3)) return false
  const { boss } = world.map
  if (role !== 'presa' && (inCalm(world, at, radius) || (boss && world.boss && dist(boss.at, at) < boss.radius + radius))) return false
  if (giant && (world.map.nests.some((n) => dist(n.at, at) < n.radius + radius * 2))) return false
  world.npcs.push(makeNpc(world, species, at, radius, between(world.rng, -Math.PI, Math.PI)))
  return true
}

/** Presa que caiba na boca do jogador, entre as espécies que têm esse tamanho. */
function pickPrey(world: World): readonly [SpeciesId, number] {
  const [lo, hi] = BALANCE.preyRatio
  const wanted = between(world.rng, lo, hi) * world.player.radius
  const kinds = world.map.prey.map((id) => SPECIES[id])
  const options = kinds.filter((s) => wanted >= s.radius[0] && wanted <= s.radius[1])
  const species = options[Math.floor(nextFloat(world.rng) * options.length)] ?? kinds[0]!
  return [species.id, clamp(wanted, ...species.radius)]
}

function addAlga(world: World, pos: Vec2) {
  if (world.foods.length >= BALANCE.maxFoods) return
  const radius = between(world.rng, ...BALANCE.algaRadius) * grown(world.player.radius)
  world.foods.push({ id: world.nextId++, kind: 'alga', pos, radius })
}

function spawnFood(world: World, view: number) {
  const share = inCalm(world, world.player.pos) ? BALANCE.calmFoodShare : 1
  const missing = Math.round(BALANCE.openWaterFoods * share) - world.foods.length
  // No começo, enche também a área visível; depois, só fora da tela.
  const first = world.tick === 0
  const min = first ? world.player.radius * 3 : outOfSight(world, view)
  for (let i = 0; i < (first ? missing : Math.min(missing, 3)); i++) {
    const pos = crumbPoint(world, view) ?? ringPoint(world, min, view * BALANCE.spawnViews)
    if (pos) addAlga(world, pos)
  }
}

/** Migalha perto de uma fartura, mais comum quanto mais perto dela. */
function crumbPoint(world: World, view: number): Vec2 | null {
  const spot = world.map.abundances.find((a) => isFull(world, a) && presence(world, a) > 0)
  if (!spot || nextFloat(world.rng) > BALANCE.crumbShare) return null
  const p = pointAround(world, spot.at, spot.radius, spot.radius * BALANCE.abundanceScent, 1)
  const d = dist(p, world.player.pos)
  return isOpenWater(world, p) && d > outOfSight(world, view) && d < view * BALANCE.spawnViews ? p : null
}
