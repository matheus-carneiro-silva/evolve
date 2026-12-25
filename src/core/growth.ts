import { BALANCE } from '../content/balance'

export const radiusForLevel = (level: number) =>
  BALANCE.startRadius * BALANCE.growthPerLevel ** (level - 1)

export const baseSpeed = (radius: number) =>
  BALANCE.baseSpeed * (radius / BALANCE.startRadius) ** BALANCE.speedExponent
