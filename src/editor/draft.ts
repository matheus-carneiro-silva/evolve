import { BALANCE } from '../content/balance'
import { cleanTree, dependents, dnaLeft, pathTo } from '../core/tree'
import type { BodyPlan, PlayerState } from '../core/types'

/** Tudo o que se mexe no editor. Só vale quando a pessoa sai. */
export interface Draft {
  body: BodyPlan
  tree: string[]
  /** Peças que viram DNA ao sair. */
  melted: number[]
}

export const newDraft = ({ body, tree }: PlayerState): Draft => ({ body, tree, melted: [] })

/** O jogador como ele fica se sair agora. O recebido não muda. */
export function settle(player: PlayerState, { body, tree, melted }: Draft): PlayerState {
  const gone = player.items.filter((i) => melted.includes(i.uid))
  return {
    ...player,
    body,
    tree,
    items: player.items.filter((i) => !gone.includes(i)),
    dnaEarned: player.dnaEarned + gone.reduce((sum, i) => sum + BALANCE.meltDna[i.tier], 0),
  }
}

export const draftDna = (player: PlayerState, draft: Draft) => dnaLeft(settle(player, draft))

export function canMelt(player: PlayerState, { body, melted }: Draft, uid: number): boolean {
  const item = player.items.find((i) => i.uid === uid)
  return !!item && !item.favorite && !item.keep && !melted.includes(uid) && !body.parts.some((p) => p.item === uid)
}

/** Compra os nós e os caminhos até eles. Sem DNA para tudo, nada muda. */
export function buy(player: PlayerState, draft: Draft, ids: readonly string[]): Draft {
  const tree = [...draft.tree]
  for (const id of ids) tree.push(...pathTo(tree, id))
  const next = { ...draft, tree }
  return tree.length === draft.tree.length || draftDna(player, next) < 0 ? draft : next
}

/** Devolve um nó, se nenhum outro depender dele. */
export function sell(draft: Draft, id: string): Draft {
  if (!draft.tree.includes(id) || dependents(draft.tree, id).length) return draft
  return { ...draft, tree: cleanTree(draft.tree.filter((n) => n !== id), Infinity) }
}
