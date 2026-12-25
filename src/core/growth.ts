import { BALANCE } from '../content/balance'
import { clamp } from './vec'

export const radiusForLevel = (level: number) =>
  BALANCE.startRadius * BALANCE.growthPerLevel ** (level - 1)

export const baseSpeed = (radius: number) =>
  BALANCE.baseSpeed * (radius / BALANCE.startRadius) ** BALANCE.speedExponent

export const viewRadius = (level: number) => BALANCE.viewRadii * radiusForLevel(level)

/** Nível para o total já comido. Na Gota, para no 5: o 6 só vem ao vencer o chefe. */
export const levelForGrowth = (growth: number) =>
  1 + BALANCE.levelThresholds.filter((t) => growth >= t).length

/** Comida pequena demais quase não rende. */
export const foodYield = (foodRadius: number, eaterRadius: number) =>
  clamp(foodRadius / (BALANCE.fullYieldRatio * eaterRadius), BALANCE.minYield, 1)

export const canEngulf = (eater: number, target: number, ratio = BALANCE.engulfRatio) =>
  target <= ratio * eater + 1e-9
