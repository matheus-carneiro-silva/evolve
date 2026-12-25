import type { Rng } from './types'

/** Mulberry32: um número de estado, rápido e bom o bastante para o jogo. */
export function nextFloat(rng: Rng): number {
  rng.state = (rng.state + 0x6d2b79f5) | 0
  let t = rng.state
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export const between = (rng: Rng, min: number, max: number) => min + nextFloat(rng) * (max - min)
