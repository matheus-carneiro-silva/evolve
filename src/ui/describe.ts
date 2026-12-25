import { BALANCE } from '../content/balance'
import { BONUSES } from '../content/bonuses'
import { PARTS } from '../content/parts'
import { itemName } from '../core/items'
import { angleDelta } from '../core/vec'
import type { Item, Needs, PartId, Stats, Trait, TreeEffect } from '../core/types'
import { TEXT } from './strings'

/** Uma peça do começo, sem item, ou uma achada. */
export interface Offer {
  part: PartId
  item: Item | null
}

export const nameOf = ({ part, item }: Offer) => (item ? itemName(item) : PARTS[part].name)

export const percent = (value: number) => `${value > 0 ? '+' : '−'}${Math.abs(Math.round(value * 100))}%`

/** O que a peça faz além dos números. */
export const rulesOf = ({ part, item }: Offer) =>
  [
    ...(TEXT.parts[part] ? [TEXT.parts[part]] : []),
    ...(item?.bonuses ?? []).flatMap(({ id }) => {
      const effect = BONUSES[id]?.effect
      return effect && 'rule' in effect ? [TEXT.rules[effect.rule]] : []
    }),
  ].join(' ')

const list = (needs: Needs) =>
  (Object.entries(needs) as [Trait, number][]).map(([trait, n]) => `${n} de ${TEXT.traits[trait]}`).join(' e ')

export const lackText = (needs: Needs) => `${Object.values(needs)[0] === 1 ? 'falta' : 'faltam'} ${list(needs)}`
export const needText = (needs: Needs) => (Object.keys(needs).length ? `Pede ${list(needs)}.` : '')

export function effectText(e: TreeEffect): string {
  if ('trait' in e) return `+${e.add} de ${TEXT.traits[e.trait]}`
  const who = e.part ? `${TEXT.plural[e.part]}: ` : ''
  return who + ('rule' in e ? TEXT.rules[e.rule] : `${percent(e.percent)} de ${TEXT.stats[e.stat]}`)
}

/** O golpe mais forte, em parte da vida normal. */
export const attackOf = ({ spikes, mouths }: Stats) =>
  Math.max(0, ...spikes.map((s) => s.value), ...mouths.map((m) => m.bite)) / BALANCE.life
/** Quanto segura de um golpe vindo de qualquer lado, em média. */
export const guardOf = ({ guards }: Stats) => {
  const around = Array.from({ length: 36 }, (_, i) => (i / 18) * Math.PI)
  const held = (a: number) => guards.reduce((sum, s) => sum + (Math.abs(angleDelta(s.angle, a)) <= s.half ? s.value : 0), 0)
  return around.reduce((sum, a) => sum + Math.min(BALANCE.maxBlock, held(a)), 0) / around.length
}

/** O que muda nos números entre duas montagens. */
export function describeChange(before: Stats, after: Stats): string {
  const pairs: [string, number][] = [
    [TEXT.meters.speed, after.speed - before.speed],
    [TEXT.meters.turn, after.turn - before.turn],
    [TEXT.meters.vision, after.vision - before.vision],
    [TEXT.meters.alga, after.eats.alga - before.eats.alga],
    [TEXT.meters.carne, after.eats.carne - before.eats.carne],
    [TEXT.meters.attack, attackOf(after) - attackOf(before)],
    [TEXT.meters.guard, guardOf(after) - guardOf(before)],
    [TEXT.life, after.life / before.life - 1],
  ]
  return pairs
    .filter(([, by]) => Math.round(by * 100) !== 0)
    .map(([name, by]) => `${name} ${percent(by)}`)
    .join(', ')
}
