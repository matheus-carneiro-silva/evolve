import { BALANCE } from '../content/balance'
import { PARTS } from '../content/parts'
import { edgePoint } from '../core/body'
import type { BodyPlan, PartId, PlacedPart, Vec2 } from '../core/types'
import { dist } from '../core/vec'

const CENTER = (8 * Math.PI) / 180
/** Até onde do contorno, em raios, a peça ainda gruda. */
const GRAB = 0.6
/** Mais para dentro do que isto, a peça vai para as costas. */
const BACK = 0.75

/** O lugar do corpo mais perto do ponto, dado em raios no espaço do corpo; null se for longe. */
export function snap(body: BodyPlan, part: PartId, point: Vec2): PlacedPart['at'] | null {
  const x = point.x / (BALANCE.bodyHalfLength * body.length)
  const y = Math.abs(point.y) / (BALANCE.bodyHalfWidth * body.width)
  const depth = Math.hypot(x, y)
  if (!Number.isFinite(depth)) return null
  if (PARTS[part].slots.includes('back') && depth < BACK) return { on: 'back', x, y: y < 0.08 ? 0 : y }
  const angle = Math.atan2(y, x)
  if (depth > 1 && dist(edgePoint(body, angle), { x: point.x, y: Math.abs(point.y) }) > GRAB) return null
  const { front = Math.PI } = PARTS[part]
  return { on: 'edge', angle: Math.min(front, angle < CENTER ? 0 : angle > Math.PI - CENTER ? Math.PI : angle) }
}
