import type { MapDef } from '../../core/types'
import { GOTA } from './gota'

/** Água calma e pequena para experimentar o corpo antes de sair do editor. */
export const TANQUE: MapDef = {
  ...GOTA,
  radius: 40,
  nests: [{ id: 'n1', at: { x: 0, y: 0 }, radius: 4 }],
  rocks: [],
  cysts: [],
  calm: { at: { x: 0, y: 0 }, radius: 80 },
  abundances: [],
  currents: [],
  boss: null,
}
