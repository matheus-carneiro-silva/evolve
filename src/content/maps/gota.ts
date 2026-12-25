import type { MapDef } from '../../core/types'

export const GOTA: MapDef = {
  id: 'gota',
  radius: 140,
  nests: [{ id: 'n1', at: { x: -70, y: 0 }, radius: 8 }],
  abundances: [
    { id: 'a1', at: { x: 45, y: 35 }, radius: 9, kind: 'algas', crowd: 1.8, regrowSeconds: 180 },
  ],
}
