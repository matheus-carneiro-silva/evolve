import { BALANCE } from '../content/balance'
import { TREE } from '../content/tree'
import type { PlayerState, Trait, TreeEffect, TreeNode } from './types'

export const CENTER = 'centro'

const extra = (kind: TreeNode['kind']) => (kind === 'pequeno' ? 0 : BALANCE.treeExtra[kind])

/** Preço da próxima passiva para quem já tem `owned`. */
export const priceOf = (owned: number, kind: TreeNode['kind']) =>
  BALANCE.treeBase + BALANCE.treeStep * (owned + 1) + extra(kind)

export const treeCost = (tree: readonly string[]) =>
  tree.reduce((sum, id, i) => sum + priceOf(i, TREE[id]?.kind ?? 'pequeno'), 0)

/** Sem a sobra de arredondamento de muitas somas pequenas. */
export const dnaLeft = ({ dnaEarned, tree }: Pick<PlayerState, 'dnaEarned' | 'tree'>) =>
  Math.round((dnaEarned - treeCost(tree)) * 1e6) / 1e6 + 0

/** Do que já se tem até o primeiro nó que serve, sem passar pelos que ainda não chegaram. */
function search(tree: readonly string[], good: (n: TreeNode) => boolean): string[] {
  const from = new Map<string, string | null>([CENTER, ...tree].map((id) => [id, null]))
  // Notáveis e mutações são sempre pontas, então o caminho mais curto é o mais barato.
  const queue = [...from.keys()]
  for (const id of queue) {
    const links = id === CENTER ? Object.values(TREE).filter((n) => n.links.includes(CENTER)) : (TREE[id]?.links ?? []).flatMap((l) => TREE[l] ?? [])
    for (const n of links) {
      if (from.has(n.id) || n.later) continue
      from.set(n.id, id)
      queue.push(n.id)
      if (!good(n)) continue
      const path: string[] = []
      for (let at: string | null = n.id; at && from.get(at) !== null; at = from.get(at)!) path.unshift(at)
      return path
    }
  }
  return []
}

/** Nós a comprar para chegar ao destino, em ordem. */
export const pathTo = (tree: readonly string[], goal: string) => search(tree, (n) => n.id === goal)

/** O nó mais perto que dá esta característica, com o caminho. */
export const nearestTrait = (tree: readonly string[], trait: Trait) =>
  search(tree, (n) => n.effects.some((e) => 'trait' in e && e.trait === trait))

/** Os que estão ligados ao centro, na ordem em que dá para comprá-los. */
function connected(tree: readonly string[]): string[] {
  const left = new Set(tree)
  const kept: string[] = []
  for (let more = true; more; ) {
    more = false
    for (const id of left) {
      if (!TREE[id]!.links.some((l) => l === CENTER || kept.includes(l))) continue
      kept.push(id)
      left.delete(id)
      more = true
    }
  }
  return kept
}

/** Os que ficariam soltos sem este nó. */
export function dependents(tree: readonly string[], id: string): string[] {
  const rest = tree.filter((n) => n !== id)
  const kept = new Set(connected(rest))
  return rest.filter((n) => !kept.has(n))
}

/** Só o que existe, está ligado e o DNA paga. O DNA do que sair volta sozinho. */
export function cleanTree(tree: readonly string[], dna: number): string[] {
  const kept = connected([...new Set(tree)].filter((id) => Object.hasOwn(TREE, id) && !TREE[id]!.later))
  while (treeCost(kept) > dna + 1e-6) kept.pop()
  return kept
}

export const effectsOf = (tree: readonly string[]): TreeEffect[] => tree.flatMap((id) => TREE[id]?.effects ?? [])

export function traitsOf(tree: readonly string[]): Record<Trait, number> {
  const sum = { membrana: 0, motilidade: 0, nucleo: 0 }
  for (const e of effectsOf(tree)) if ('trait' in e) sum[e.trait] += e.add
  return sum
}
