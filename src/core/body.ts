import { BALANCE, MOUTHS } from '../content/balance'
import type { BodyPlan, Creature, PartId, PlacedPart, Vec2 } from './types'

/** Corpo fixo da etapa 1: tromba para comer algas e presas, dois olhos e uma cauda. */
export const STARTER_BODY: BodyPlan = {
  length: 1,
  width: 1,
  color1: '#ff8a5c',
  color2: '#ffd98a',
  pattern: 'listras',
  parts: [
    { uid: 1, part: 'tromba', at: { on: 'edge', angle: 0 }, rot: 0, scale: 1 },
    { uid: 2, part: 'olho', at: { on: 'back', x: 0.5, y: 0.38 }, rot: 0, scale: 1 },
    { uid: 3, part: 'cauda', at: { on: 'edge', angle: Math.PI }, rot: 0, scale: 1 },
    { uid: 4, part: 'nadadeira', at: { on: 'edge', angle: 1.35 }, rot: 0, scale: 1 },
  ],
}

const isMouth = (part: PartId): part is keyof typeof MOUTHS => part in MOUTHS

export const mouthsOf = (body: BodyPlan) =>
  body.parts.flatMap((p) => (isMouth(p.part) ? [{ ...p, eats: MOUTHS[p.part] }] : []))

/** Ponto do contorno, em raios, no espaço do próprio corpo. */
export const edgePoint = (body: BodyPlan, angle: number): Vec2 => ({
  x: Math.cos(angle) * BALANCE.bodyHalfLength * body.length,
  y: Math.sin(angle) * BALANCE.bodyHalfWidth * body.width,
})

/** Onde está a primeira boca da criatura no mundo. */
export function mouthPoint(c: Creature, body: BodyPlan): Vec2 {
  const at = mouthsOf(body)[0]?.at
  const local = edgePoint(body, at?.on === 'edge' ? at.angle : 0)
  const cos = Math.cos(c.angle) * c.radius
  const sin = Math.sin(c.angle) * c.radius
  return { x: c.pos.x + local.x * cos - local.y * sin, y: c.pos.y + local.x * sin + local.y * cos }
}

/** Até onde se enxerga antes da névoa; cada par de olhos afasta um pouco mais. */
export function visionRadius(body: BodyPlan, radius: number): number {
  const eyes = body.parts.filter((p) => p.part === 'olho').length
  return BALANCE.viewRadii * radius * BALANCE.fogStart * (1 + Math.min(1, eyes * BALANCE.eyeBonus))
}

/** Peças a menos de 8° do nariz ou da traseira são únicas; as outras têm par. */
export const isPaired = ({ at }: PlacedPart) =>
  at.on === 'edge' ? Math.abs(Math.sin(at.angle)) > Math.sin((8 * Math.PI) / 180) : at.y >= 0.08
