import type { PartDef, PartId } from '../core/types'

/** O que cada peça faz. O tamanho escolhido multiplica o efeito. */
export const PARTS: Record<PartId, PartDef> = {
  filtro: { group: 'boca', slots: ['edge'], effects: [], eats: { alga: 1, carne: 0 } },
  mandibula: { group: 'boca', slots: ['edge'], effects: [], eats: { alga: 0, carne: 1 } },
  tromba: { group: 'boca', slots: ['edge'], effects: [], eats: { alga: 0.7, carne: 0.7 } },
  olho: { group: 'sentido', slots: ['edge', 'back'], effects: [{ stat: 'visao', percent: 0.25 }] },
  cauda: { group: 'nado', slots: ['edge'], effects: [{ stat: 'velocidade', percent: 0.15 }], bestBehind: true },
  nadadeira: { group: 'nado', slots: ['edge'], effects: [{ stat: 'giro', percent: 0.25 }] },
  jato: { group: 'habilidade', slots: ['edge'], effects: [] },
}
