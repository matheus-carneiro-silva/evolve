import { STARTER_BODY } from './body'
import type { PartId, PlayerState } from './types'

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
