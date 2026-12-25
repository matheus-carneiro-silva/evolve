import type { BossId, MapDef, MapId } from '../../core/types'
import { GOTA } from './gota'
import { POCA } from './poca'

export const MAPS: Record<MapId, MapDef> = { gota: GOTA, poca: POCA }

/** Ambientes abertos para quem já venceu estes chefes. */
export const openMaps = (bosses: readonly BossId[]): MapId[] => (bosses.includes('bolhao') ? ['gota', 'poca'] : ['gota'])
