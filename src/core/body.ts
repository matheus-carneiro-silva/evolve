import { BALANCE } from '../content/balance'
import type { BodyPlan, PlacedPart, Vec2 } from './types'

/** Corpo de quem começa: come só algas. */
export const STARTER_BODY: BodyPlan = {
  length: 1,
  width: 1,
  color1: '#ff8a5c',
  color2: '#ffd98a',
  pattern: 'listras',
  parts: [
    { uid: 1, part: 'filtro', at: { on: 'edge', angle: 0 }, rot: 0, scale: 1, item: null },
    { uid: 2, part: 'olho', at: { on: 'back', x: 0.5, y: 0.38 }, rot: 0, scale: 1, item: null },
    { uid: 3, part: 'cauda', at: { on: 'edge', angle: Math.PI }, rot: 0, scale: 1, item: null },
  ],
}

/** Ponto do contorno, em raios, no espaço do próprio corpo. */
export const edgePoint = (body: BodyPlan, angle: number): Vec2 => ({
  x: Math.cos(angle) * BALANCE.bodyHalfLength * body.length,
  y: Math.sin(angle) * BALANCE.bodyHalfWidth * body.width,
})

/** Direção que sai do contorno neste ângulo. */
export const edgeNormal = (body: BodyPlan, angle: number) =>
  Math.atan2(Math.sin(angle) / (BALANCE.bodyHalfWidth * body.width), Math.cos(angle) / (BALANCE.bodyHalfLength * body.length))

/** Peças a menos de 8° do nariz ou da traseira são únicas; as outras têm par. */
export const isPaired = ({ at }: PlacedPart) =>
  at.on === 'edge' ? Math.abs(Math.sin(at.angle)) > Math.sin((8 * Math.PI) / 180) : at.y >= 0.08
