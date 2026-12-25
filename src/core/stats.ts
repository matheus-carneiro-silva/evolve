import { BALANCE } from '../content/balance'
import { BONUSES } from '../content/bonuses'
import { PARTS } from '../content/parts'
import { SPECIES } from '../content/species'
import { edgePoint, isPaired } from './body'
import type {
  Creature,
  FoodKind,
  Item,
  Mouth,
  PlacedPart,
  PlayerState,
  RuleId,
  SpeciesId,
  StatId,
  Stats,
  Vec2,
  World,
} from './types'
import { clamp } from './vec'

export type Build = Pick<PlayerState, 'body' | 'items' | 'tree'>

/** Peças de nado rendem inteiras atrás e metade dos lados e na frente. */
const placement = (p: PlacedPart) =>
  PARTS[p.part].bestBehind && p.at.on === 'edge' && Math.cos(p.at.angle) > -0.5 ? 0.5 : 1

/** Bônus do item usado nesta peça. Um bônus que deixou de existir não faz nada. */
function bonusesOf(p: PlacedPart, items: Item[]) {
  const totals: Partial<Record<StatId, number>> = {}
  const rules: RuleId[] = []
  for (const { id, value } of items.find((i) => i.uid === p.item)?.bonuses ?? []) {
    const effect = BONUSES[id]?.effect
    if (!effect) continue
    if ('rule' in effect) rules.push(effect.rule)
    else totals[effect.stat] = (totals[effect.stat] ?? 0) + value
  }
  return { of: (stat: StatId) => totals[stat] ?? 0, rules }
}

/** Transforma corpo, itens e passivas nos números que a simulação usa. */
export function deriveStats({ body, items }: Build): Stats {
  const sum = {
    velocidade: (body.length - 1) * BALANCE.lengthSpeed,
    giro: (body.length - 1) * BALANCE.lengthTurn,
    visao: 0,
  }
  const mouths: Mouth[] = []
  const rules = new Set<RuleId>()
  let jet: Stats['jet'] = null
  for (const p of body.parts) {
    const def = PARTS[p.part]
    const bonus = bonusesOf(p, items)
    for (const rule of bonus.rules) rules.add(rule)
    for (const stat of ['velocidade', 'giro', 'visao'] as const) sum[stat] += bonus.of(stat)
    for (const e of def.effects) sum[e.stat] += e.percent * p.scale * placement(p)
    if (p.part === 'jato')
      jet = {
        seconds: BALANCE.jetSeconds * p.scale * (1 + bonus.of('duracaoJato')),
        recharge: BALANCE.jetRecharge * (1 + bonus.of('recargaJato')),
      }
    if (!def.eats || p.at.on !== 'edge') continue
    const gain = 1 + bonus.of('rendimento')
    for (const side of isPaired(p) ? [1, -1] : [1])
      mouths.push({
        at: edgePoint(body, p.at.angle * side),
        eats: { alga: def.eats.alga * gain, carne: def.eats.carne * gain },
        reach: BALANCE.mouthReach * p.scale * (1 + bonus.of('alcance')),
        pulls: bonus.rules.includes('sifao'),
      })
  }
  const best = (kind: FoodKind) => Math.max(0, ...mouths.map((m) => m.eats[kind]))
  return {
    speed: clamp(1 + sum.velocidade, 0.5, BALANCE.maxSpeedBonus),
    turn: clamp(1 + sum.giro, 0.5, BALANCE.maxTurnBonus),
    vision: clamp(1 + sum.visao, 0.5, BALANCE.maxVisionBonus),
    eats: { alga: best('alga'), carne: best('carne') },
    engulf: rules.has('triturar') ? BALANCE.crushRatio : BALANCE.engulfRatio,
    mouths,
    rules,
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
