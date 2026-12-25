import { BALANCE } from '../content/balance'
import { DT } from './clock'
import type { Creature, Vec2 } from './types'
import { angleDelta, clamp } from './vec'

/** Limita a intenção a tamanho 1; valores inválidos viram parado. */
export function sanitizeDir(dir: Vec2): Vec2 {
  const size = Math.hypot(dir.x, dir.y)
  if (!Number.isFinite(size)) return { x: 0, y: 0 }
  return size > 1 ? { x: dir.x / size, y: dir.y / size } : dir
}

export interface Fins {
  maxSpeed: number
  turn: number
  /** Perde velocidade devagar ao soltar. */
  glides?: boolean
}

/** Gira na direção pedida e nada para a frente. */
export function swim(c: Creature, dir: Vec2, { maxSpeed, turn, glides }: Fins, mapRadius: number) {
  const power = Math.hypot(dir.x, dir.y)
  if (power > 0.01) {
    const away = angleDelta(c.angle, Math.atan2(dir.y, dir.x))
    const limit = BALANCE.turnRate * turn * DT
    c.angle = angleDelta(0, c.angle + clamp(away, -limit, limit))
  }
  const follow = 1 - Math.exp(-DT / (BALANCE.acceleration * (glides && power <= 0.01 ? BALANCE.glide : 1)))
  c.vel.x += (Math.cos(c.angle) * maxSpeed * power - c.vel.x) * follow
  c.vel.y += (Math.sin(c.angle) * maxSpeed * power - c.vel.y) * follow
  c.pos.x += c.vel.x * DT
  c.pos.y += c.vel.y * DT
  holdInside(c, maxSpeed, mapRadius)
}

/** Correnteza que cresce até a borda e nunca deixa sair do mapa. */
function holdInside(c: Creature, maxSpeed: number, mapRadius: number) {
  const d = Math.hypot(c.pos.x, c.pos.y)
  const band = mapRadius * BALANCE.borderBand
  const depth = (d - (mapRadius - band)) / band
  if (depth <= 0) return
  const pull = Math.min(d, maxSpeed * 1.2 * depth * DT)
  const scale = Math.min(d - pull, mapRadius) / d
  c.pos.x *= scale
  c.pos.y *= scale
}
