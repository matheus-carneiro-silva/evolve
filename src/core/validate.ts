import { BALANCE } from '../content/balance'
import { PARTS } from '../content/parts'
import { STARTERS } from './items'
import { deriveStats } from './stats'
import { nearestTrait, traitsOf } from './tree'
import type { BodyPlan, Item, Needs, PartId, PlacedPart, PlayerState, Trait } from './types'

export type BuildError = 'sem-boca' | 'duas-habilidades' | 'pecas-demais' | 'item-invalido' | 'falta-requisito'

export const partLimit = (level: number) => BALANCE.basePartLimit + level

/** O que a peça pede, conforme o tipo e o tamanho. */
export function needsOf(part: PartId, item: Item | null, scale: number): Needs {
  const { needs } = PARTS[part]
  if (!needs || !item) return {}
  // Nenhuma peça pede mais do que uma região da árvore consegue dar.
  const sized = (n: number) => Math.min(BALANCE.maxNeed, Math.ceil(n * scale - 1e-9))
  const [main, amount] = needs.main
  const [wild, more] = needs.wild
  return {
    [main]: sized(amount + BALANCE.tierNeeds[item.tier]),
    ...(needs.also ? { [needs.also[0]]: sized(needs.also[1]) } : {}),
    ...(item.tier === 'aberrante' ? { [wild]: sized(more) } : {}),
  }
}

/** Quanto falta de cada característica; vazio quando dá para usar. */
export const missing = (needs: Needs, has: Record<Trait, number>): Needs =>
  Object.fromEntries(
    (Object.entries(needs) as [Trait, number][]).filter(([t, n]) => n > has[t]).map(([t, n]) => [t, n - has[t]]),
  )

/** Passivas a comprar para cumprir os requisitos, sempre pela mais perto. */
export function buyFor(tree: readonly string[], needs: Needs): string[] {
  const buy: string[] = []
  for (const trait of Object.keys(needs) as Trait[])
    while (missing(needs, traitsOf([...tree, ...buy]))[trait]) {
      const path = nearestTrait([...tree, ...buy], trait)
      if (!path.length) return []
      buy.push(...path)
    }
  return buy
}

/** A montagem com que a pessoa entrou no editor. */
export type Before = Pick<PlayerState, 'body' | 'tree'>

/** Peças em uso que pedem mais do que a árvore dá. */
export function lacking({ items, tree }: Pick<PlayerState, 'items' | 'tree'>, body: BodyPlan, before?: Before) {
  const has = traitsOf(tree)
  // Quem já usava a peça continua usando, se não a aumentou nem devolveu passivas.
  const kept = (p: PlacedPart) =>
    before?.tree.every((id) => tree.includes(id)) && before.body.parts.some((q) => q.item === p.item && q.scale >= p.scale)
  return body.parts.flatMap((part) => {
    const item = items.find((i) => i.uid === part.item) ?? null
    const needs = missing(needsOf(part.part, item, part.scale), has)
    return Object.keys(needs).length && !kept(part) ? [{ part, item, needs }] : []
  })
}

/** O que impede este corpo de sair do editor. */
export function validateBuild(player: Pick<PlayerState, 'items' | 'level' | 'tree'>, body: BodyPlan, before?: Before): BuildError[] {
  const { items, level } = player
  const { parts } = body
  const { eats } = deriveStats({ body, items, tree: player.tree })
  const used = parts.flatMap((p) => (p.item === null ? [] : [p.item]))
  const owned = parts.every((p) =>
    p.item === null ? STARTERS.includes(p.part) : items.some((i) => i.uid === p.item && i.part === p.part),
  )
  const problems: [BuildError, boolean][] = [
    ['sem-boca', eats.alga + eats.carne <= 0],
    ['duas-habilidades', parts.filter((p) => PARTS[p.part].group === 'habilidade').length > 1],
    ['pecas-demais', parts.length > partLimit(level)],
    ['item-invalido', !owned || new Set(used).size < used.length],
    ['falta-requisito', lacking(player, body, before).length > 0],
  ]
  return problems.flatMap(([name, wrong]) => (wrong ? [name] : []))
}
