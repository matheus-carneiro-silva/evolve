import { BONUSES } from '../content/bonuses'
import { PARTS } from '../content/parts'
import { STARTER_BODY } from './body'
import { between, nextFloat } from './rng'
import type { BonusId, Item, PartId, PlayerState, Rng, Tier } from './types'

/** Peças sempre disponíveis, sem precisar achar. */
export const STARTERS: readonly PartId[] = ['filtro', 'olho', 'cauda']

export const newPlayer = (): PlayerState => ({
  body: STARTER_BODY,
  items: [],
  tree: [],
  growth: 0,
  level: 1,
  dnaEarned: 0,
  dryStreak: 0,
})

/** Peças guardadas, fora do corpo. */
export const bag = ({ body, items }: PlayerState): Item[] =>
  items.filter((i) => !body.parts.some((p) => p.item === i.uid))

/** Sorteia uma peça: a mutante traz um número a mais; a aberrante, também um comportamento. */
export function rollItem(rng: Rng, part: PartId, odds: Record<Tier, number>, uid: number): Item {
  const luck = nextFloat(rng) * (odds.comum + odds.mutante + odds.aberrante)
  const tier: Tier = luck < odds.comum ? 'comum' : luck < odds.comum + odds.mutante ? 'mutante' : 'aberrante'
  const draw = (behaviour: boolean) => {
    const ids = Object.keys(BONUSES).filter((id) => BONUSES[id]!.part === part && !BONUSES[id]!.range === behaviour)
    const id: BonusId = ids[Math.floor(nextFloat(rng) * ids.length)]!
    const { range } = BONUSES[id]!
    return { id, value: range ? Math.round(between(rng, ...range) * 100) / 100 : 1 }
  }
  const bonuses = tier === 'comum' ? [] : tier === 'mutante' ? [draw(false)] : [draw(false), draw(true)]
  return { uid, part, tier, bonuses, favorite: false, keep: false }
}

/** "Tromba comprida com sifão": primeiro o que é número, depois o comportamento. */
export function itemName({ part, bonuses }: Item): string {
  const known = bonuses.flatMap((b) => BONUSES[b.id] ?? [])
  const sorted = [...known.filter((b) => b.range), ...known.filter((b) => !b.range)]
  return [PARTS[part].name, ...sorted.map((b) => b.name)].join(' ')
}
