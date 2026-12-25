import { BALANCE } from '../content/balance'
import type { World } from './types'
import { clamp } from './vec'

export const radiusForLevel = (level: number) =>
  BALANCE.startRadius * BALANCE.growthPerLevel ** (level - 1)

export const baseSpeed = (radius: number) =>
  BALANCE.baseSpeed * (radius / BALANCE.startRadius) ** BALANCE.speedExponent

export const viewRadius = (level: number) => BALANCE.viewRadii * radiusForLevel(level)

/** Nível para o total já comido, sem passar do teto. */
export const levelForGrowth = (growth: number, top: number) =>
  Math.min(top, 1 + BALANCE.levelThresholds.filter((t) => growth >= t).length)

/** Até onde se cresce comendo: 5 enquanto o Bolhão não for vencido, depois o que o lugar oferece. */
export const levelCap = ({ bosses, map, state }: Pick<World, 'bosses' | 'map' | 'state'>) =>
  Math.max(state.level, bosses.includes('bolhao') ? map.top : 5)

/** Quanto crescer pedras, peças e algas para quem já passou do tamanho da Gota. */
export const grown = (radius: number) => Math.max(1, radius / radiusForLevel(5))

/** Comida pequena demais quase não rende. */
export const foodYield = (foodRadius: number, eaterRadius: number) =>
  clamp(foodRadius / (BALANCE.fullYieldRatio * eaterRadius), BALANCE.minYield, 1)

export const canEngulf = (eater: number, target: number, ratio = BALANCE.engulfRatio) =>
  target <= ratio * eater + 1e-9
