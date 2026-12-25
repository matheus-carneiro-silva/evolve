import { BALANCE } from '../content/balance'
import { PARTS } from '../content/parts'
import { SPECIES } from '../content/species'
import { edgePoint, isPaired } from './body'
import type { Creature, FoodKind, Mouth, PlacedPart, PlayerState, SpeciesId, Stats, Vec2, World } from './types'
import { clamp } from './vec'

export type Build = Pick<PlayerState, 'body' | 'items' | 'tree'>

/** Peças de nado rendem inteiras atrás e metade dos lados e na frente. */
const placement = (p: PlacedPart) =>
  PARTS[p.part].bestBehind && p.at.on === 'edge' && Math.cos(p.at.angle) > -0.5 ? 0.5 : 1

/** Transforma corpo, itens e passivas nos números que a simulação usa. */
export function deriveStats({ body }: Build): Stats {
  const sum = {
    velocidade: (body.length - 1) * BALANCE.lengthSpeed,
    giro: (body.length - 1) * BALANCE.lengthTurn,
    visao: 0,
  }
  const mouths: Mouth[] = []
  let jet: Stats['jet'] = null
  for (const p of body.parts) {
    const def = PARTS[p.part]
    for (const e of def.effects) sum[e.stat] += e.percent * p.scale * placement(p)
    if (p.part === 'jato') jet = { seconds: BALANCE.jetSeconds * p.scale, recharge: BALANCE.jetRecharge }
    if (!def.eats || p.at.on !== 'edge') continue
    for (const side of isPaired(p) ? [1, -1] : [1])
      mouths.push({
        at: edgePoint(body, p.at.angle * side),
        eats: def.eats,
        reach: BALANCE.mouthReach * p.scale,
      })
  }
  const best = (kind: FoodKind) => Math.max(0, ...mouths.map((m) => m.eats[kind]))
  return {
    speed: clamp(1 + sum.velocidade, 0.5, BALANCE.maxSpeedBonus),
    turn: clamp(1 + sum.giro, 0.5, BALANCE.maxTurnBonus),
    vision: clamp(1 + sum.visao, 0.5, BALANCE.maxVisionBonus),
    eats: { alga: best('alga'), carne: best('carne') },
    engulf: BALANCE.engulfRatio,
    mouths,
    jet,
  }
}

const SPECIES_STATS = Object.fromEntries(
  Object.values(SPECIES).map((s) => [s.id, deriveStats({ body: s.body, items: [], tree: [] })]),
) as Record<SpeciesId, Stats>

export const statsOf = (world: World, c: Creature): Stats =>
  c.species === 'player' ? world.stats : SPECIES_STATS[c.species]

/** Onde uma boca está no mundo. */
export function mouthPoint(c: Creature, mouth: Mouth): Vec2 {
  const cos = Math.cos(c.angle) * c.radius
  const sin = Math.sin(c.angle) * c.radius
  return { x: c.pos.x + mouth.at.x * cos - mouth.at.y * sin, y: c.pos.y + mouth.at.x * sin + mouth.at.y * cos }
}

/** Até onde se enxerga antes da névoa. */
export const visionRadius = (stats: Stats, radius: number) =>
  BALANCE.viewRadii * radius * BALANCE.fogStart * stats.vision
