import type { PartDef, PartId } from '../core/types'

const deg = (n: number) => (n * Math.PI) / 180

/** O que cada peça faz. O tamanho escolhido multiplica o efeito. */
export const PARTS: Record<PartId, PartDef> = {
  filtro: { name: 'Filtro', group: 'boca', slots: ['edge'], effects: [], eats: { alga: 1, carne: 0 } },
  mandibula: { name: 'Mandíbula', group: 'boca', slots: ['edge'], effects: [], eats: { alga: 0, carne: 1 }, bite: 12, needs: { main: ['membrana', 2], wild: ['nucleo', 3] } },
  tromba: { name: 'Tromba', group: 'boca', slots: ['edge'], effects: [], eats: { alga: 0.7, carne: 0.7 }, needs: { main: ['nucleo', 2], wild: ['membrana', 3] } },
  olho: { name: 'Olho', group: 'sentido', slots: ['edge', 'back'], effects: [{ stat: 'visao', percent: 0.25 }] },
  cauda: { name: 'Cauda', group: 'nado', slots: ['edge'], effects: [{ stat: 'velocidade', percent: 0.15 }], bestBehind: true },
  nadadeira: { name: 'Nadadeira', group: 'nado', slots: ['edge'], effects: [{ stat: 'giro', percent: 0.25 }], needs: { main: ['motilidade', 2], wild: ['nucleo', 3] } },
  jato: { name: 'Jato', group: 'habilidade', slots: ['edge'], effects: [], power: { seconds: 0.4, recharge: 4 }, needs: { main: ['motilidade', 4], wild: ['nucleo', 3] } },
  espinho: { name: 'Espinho', group: 'defesa', slots: ['edge'], effects: [], spike: { damage: 10, half: deg(25) }, needs: { main: ['membrana', 0], wild: ['motilidade', 3] } },
  placa: { name: 'Placa', group: 'defesa', slots: ['edge', 'back'], effects: [], guard: { block: 0.5, half: deg(35), back: 0.15 }, needs: { main: ['membrana', 4], wild: ['motilidade', 3] } },
  caudadupla: { name: 'Cauda dupla', group: 'nado', slots: ['edge'], effects: [{ stat: 'velocidade', percent: 0.28 }], bestBehind: true, needs: { main: ['motilidade', 8], wild: ['nucleo', 3] } },
  olhocomposto: { name: 'Olho composto', group: 'sentido', slots: ['edge', 'back'], effects: [{ stat: 'visao', percent: 0.5 }], reveals: true, needs: { main: ['nucleo', 6], wild: ['membrana', 3] } },
  antena: { name: 'Antena', group: 'sentido', slots: ['edge', 'back'], effects: [], points: true, needs: { main: ['nucleo', 6], wild: ['motilidade', 3] } },
  veneno: { name: 'Veneno', group: 'habilidade', slots: ['edge'], effects: [], power: { seconds: 3, recharge: 8 }, needs: { main: ['nucleo', 8], wild: ['membrana', 3] } },
  choque: { name: 'Choque', group: 'habilidade', slots: ['edge'], effects: [], power: { seconds: 0.3, recharge: 9 }, needs: { main: ['nucleo', 8], also: ['membrana', 6], wild: ['motilidade', 3] } },
  ferrao: { name: 'Ferrão', group: 'defesa', slots: ['edge'], effects: [], spike: { damage: 22, half: deg(12.5) }, front: deg(60), needs: { main: ['membrana', 8], also: ['motilidade', 6], wild: ['nucleo', 3] } },
  casca: { name: 'Casca', group: 'defesa', slots: ['edge'], effects: [{ stat: 'velocidade', percent: -0.15 }], guard: { block: 0.35, half: Math.PI }, needs: { main: ['membrana', 12], wild: ['nucleo', 3] } },
  cilios: { name: 'Cílios', group: 'boca', slots: ['edge'], effects: [], lure: 2, needs: { main: ['nucleo', 4], wild: ['membrana', 3] } },
}
