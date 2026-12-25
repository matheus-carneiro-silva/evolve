import type { BonusDef, BonusId } from '../core/types'

/** Variações que cada peça encontrada pode trazer. Sem `range`, muda o comportamento. */
export const BONUSES: Record<BonusId, BonusDef> = {
  agil: { part: 'nadadeira', name: 'ágil', range: [0.1, 0.25], effect: { stat: 'giro' } },
  veloz: { part: 'nadadeira', name: 'veloz', range: [0.04, 0.08], effect: { stat: 'velocidade' } },
  planar: { part: 'nadadeira', name: 'planadora', effect: { rule: 'planar' } },
  voraz: { part: 'mandibula', name: 'voraz', range: [0.1, 0.25], effect: { stat: 'rendimento' } },
  larga: { part: 'mandibula', name: 'larga', range: [0.15, 0.3], effect: { stat: 'alcance' } },
  triturar: { part: 'mandibula', name: 'trituradora', effect: { rule: 'triturar' } },
  eficiente: { part: 'tromba', name: 'eficiente', range: [0.1, 0.2], effect: { stat: 'rendimento' } },
  comprida: { part: 'tromba', name: 'comprida', range: [0.2, 0.4], effect: { stat: 'alcance' } },
  sifao: { part: 'tromba', name: 'com sifão', effect: { rule: 'sifao' } },
  longo: { part: 'jato', name: 'longo', range: [0.15, 0.3], effect: { stat: 'duracaoJato' } },
  ligeiro: { part: 'jato', name: 'ligeiro', range: [-0.25, -0.1], effect: { stat: 'recargaJato' } },
  esguicho: { part: 'jato', name: 'com esguicho', effect: { rule: 'esguicho' } },
}
