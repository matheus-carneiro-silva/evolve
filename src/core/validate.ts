import { BALANCE } from '../content/balance'
import { PARTS } from '../content/parts'
import { STARTERS } from './items'
import type { BodyPlan, PlayerState } from './types'

export type BuildError = 'sem-boca' | 'duas-habilidades' | 'pecas-demais' | 'item-invalido'

export const partLimit = (level: number) => BALANCE.basePartLimit + level

/** O que impede este corpo de sair do editor. */
export function validateBuild({ items, level }: PlayerState, { parts }: BodyPlan): BuildError[] {
  const used = parts.flatMap((p) => (p.item === null ? [] : [p.item]))
  const owned = parts.every((p) =>
    p.item === null ? STARTERS.includes(p.part) : items.some((i) => i.uid === p.item && i.part === p.part),
  )
  const problems: [BuildError, boolean][] = [
    ['sem-boca', !parts.some((p) => PARTS[p.part].eats)],
    ['duas-habilidades', parts.filter((p) => PARTS[p.part].group === 'habilidade').length > 1],
    ['pecas-demais', parts.length > partLimit(level)],
    ['item-invalido', !owned || new Set(used).size < used.length],
  ]
  return problems.flatMap(([name, wrong]) => (wrong ? [name] : []))
}
