import type { Vec2 } from './types'

export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y)

/** Diferença entre ângulos, de -π a π. */
export const angleDelta = (from: number, to: number) => {
  const d = to - from
  return Math.atan2(Math.sin(d), Math.cos(d))
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
