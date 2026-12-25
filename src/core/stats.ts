import { BALANCE } from '../content/balance'
import { BONUSES } from '../content/bonuses'
import { PARTS } from '../content/parts'
import { SPECIES } from '../content/species'
import { edgePoint, isPaired } from './body'
import { effectsOf } from './tree'
import type {
  Creature,
  FoodKind,
  Item,
  Mouth,
  PartId,
  PlacedPart,
  PlayerState,
  RuleId,
  Sector,
  SpeciesId,
  StatId,
  Stats,
  Vec2,
  World,
} from './types'
import { clamp } from './vec'

export type Build = Pick<PlayerState, 'body' | 'items' | 'tree'>

/** Peças de nado rendem inteiras atrás e metade dos lados e na frente. */
const placement = (p: PlacedPart, free: boolean) =>
  !free && PARTS[p.part].bestBehind && p.at.on === 'edge' && Math.cos(p.at.angle) > -0.5 ? 0.5 : 1

/** Os ângulos da peça e do espelho dela. */
const sides = (p: PlacedPart, angle: number) => (isPaired(p) ? [angle, -angle] : [angle])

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

/** Soma das passivas, para o corpo todo ou só para uma peça. */
function passivesOf(tree: string[]) {
  const effects = effectsOf(tree)
  return {
    of: (stat: StatId, part?: PartId) =>
      effects.reduce((sum, e) => sum + ('stat' in e && e.stat === stat && e.part === part ? e.percent : 0), 0),
    rules: effects.flatMap((e) => ('rule' in e ? [e] : [])),
  }
}

/** Transforma corpo, itens e passivas nos números que a simulação usa. */
export function deriveStats({ body, items, tree }: Build): Stats {
  const passives = passivesOf(tree)
  const sum = {
    velocidade: (body.length - 1) * BALANCE.lengthSpeed + passives.of('velocidade'),
    giro: (body.length - 1) * BALANCE.lengthTurn + passives.of('giro'),
    visao: passives.of('visao'),
  }
  const mouths: Mouth[] = []
  const rules = new Set<RuleId>(passives.rules.flatMap((r) => (r.part ? [] : [r.rule])))
  let ability: Stats['ability'] = null
  let lure = rules.has('quimiotaxia') ? BALANCE.chemotaxisReach : 0
  let venom = rules.has('toxinas')
  const spikes: Sector[] = []
  const guards: Sector[] = []
  let [reveals, points] = [false, false]
  for (const p of body.parts) {
    const def = PARTS[p.part]
    const bonus = bonusesOf(p, items)
    for (const rule of bonus.rules) rules.add(rule)
    for (const stat of ['velocidade', 'giro', 'visao'] as const) sum[stat] += bonus.of(stat)
    for (const e of def.effects) sum[e.stat] += e.percent * p.scale * placement(p, rules.has('cauda-livre')) * (1 + passives.of(e.stat, p.part))
    const more = (stat: StatId) => 1 + bonus.of(stat) + passives.of(stat) + passives.of(stat, p.part)
    if (def.power && !(p.part === 'jato' && rules.has('casca-viva')))
      ability = {
        part: p.part,
        seconds: def.power.seconds * p.scale * more('duracaoJato'),
        recharge: def.power.recharge * more('recargaJato') * (rules.has('frenetico') ? 0.5 : 1),
        force: p.scale * more('dano'),
        reach: p.scale * more('alcance'),
      }
    reveals ||= def.reveals === true
    points ||= def.points === true
    if (def.lure) lure = Math.max(lure, def.lure * p.scale * more('alcance'))
    if (bonus.rules.includes('venenoso')) venom = true
    if (def.guard) {
      const strength = p.scale * more('defesa') * (rules.has('casca-viva') ? 2 : 1)
      if (p.at.on === 'back') guards.push({ angle: 0, half: Math.PI, value: (def.guard.back ?? 0) * strength })
      // O que cobre o corpo todo não dobra por ter par.
      else for (const angle of def.guard.half >= Math.PI ? [p.at.angle] : sides(p, p.at.angle)) guards.push({ angle, half: def.guard.half, value: def.guard.block * strength })
    }
    if (p.at.on !== 'edge') continue
    if (def.spike) for (const angle of sides(p, p.at.angle)) spikes.push({ angle, half: def.spike.half, value: def.spike.damage * p.scale * more('dano') })
    if (!def.eats) continue
    const gain = more('rendimento')
    const pulls = bonus.rules.includes('sifao') || passives.rules.some((r) => r.rule === 'sifao' && r.part === p.part)
    for (const angle of sides(p, p.at.angle))
      mouths.push({
        at: edgePoint(body, angle),
        eats: { alga: def.eats.alga * gain, carne: rules.has('fotossintese') ? 0 : def.eats.carne * gain },
        bite: (def.bite ?? 0) * more('dano'),
        reach: BALANCE.mouthReach * p.scale * more('alcance'),
        pulls,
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
    ability,
    life: BALANCE.life * (1 + passives.of('vida')),
    spikes,
    guards,
    venom,
    lure,
    reveals,
    points,
  }
}

const SPECIES_STATS = Object.fromEntries(
  Object.values(SPECIES).map((s) => [s.id, { ...deriveStats({ body: s.body, items: [], tree: [] }), venom: s.venom === true }]),
) as Record<SpeciesId, Stats>

export const statsOf = (world: World, c: Creature): Stats =>
  c.species === 'player' ? world.stats : SPECIES_STATS[c.species]

export const bodyOf = (world: World, c: Creature) => (c.species === 'player' ? world.state.body : SPECIES[c.species].body)

/** Onde uma boca está no mundo. */
export function mouthPoint(c: Creature, mouth: Mouth): Vec2 {
  const cos = Math.cos(c.angle) * c.radius
  const sin = Math.sin(c.angle) * c.radius
  return { x: c.pos.x + mouth.at.x * cos - mouth.at.y * sin, y: c.pos.y + mouth.at.x * sin + mouth.at.y * cos }
}

/** Até onde se enxerga antes da névoa. */
export const visionRadius = (stats: Stats, radius: number) =>
  BALANCE.viewRadii * radius * BALANCE.fogStart * stats.vision
