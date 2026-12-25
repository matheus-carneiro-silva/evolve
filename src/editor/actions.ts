import { BALANCE } from '../content/balance'
import { PARTS } from '../content/parts'
import { edgePoint } from '../core/body'
import type { BodyPlan, PartId, PlacedPart, Vec2 } from '../core/types'
import { clamp, dist } from '../core/vec'

type Place = PlacedPart['at']

export type EditAction =
  | { do: 'pôr'; part: PartId; item: number | null; at: Place }
  | { do: 'mover'; uid: number; at: Place }
  | { do: 'ajustar'; uid: number; rot?: number; scale?: number }
  | { do: 'tirar'; uid: number }
  | {
      do: 'corpo'
      length?: number
      width?: number
      color1?: string
      color2?: string
      pattern?: BodyPlan['pattern']
    }

const MAX_TURN = Math.PI / 4
const limited = (value: number | undefined, old: number, min: number, max: number) =>
  value === undefined || !Number.isFinite(value) ? old : clamp(value, min, max)

/** Peças do começo não crescem além do normal: não têm nada que segure o exagero. */
export const maxScale = (p: Pick<PlacedPart, 'item'>) => (p.item === null ? 1 : BALANCE.maxPartScale)

/** O corpo depois da ação. Nunca muda o recebido; uma ação sem sentido devolve o mesmo. */
export function apply(body: BodyPlan, action: EditAction): BodyPlan {
  const { parts } = body
  const change = (uid: number, edit: (p: PlacedPart) => PlacedPart) => ({
    ...body,
    parts: parts.map((p) => (p.uid === uid ? edit(p) : p)),
  })
  switch (action.do) {
    case 'pôr': {
      const { part, item, at } = action
      if (item !== null && parts.some((p) => p.item === item)) return body
      const uid = Math.max(0, ...parts.map((p) => p.uid)) + 1
      return { ...body, parts: [...parts, { uid, part, at, rot: 0, scale: 1, item }] }
    }
    case 'mover':
      return change(action.uid, (p) => ({ ...p, at: action.at }))
    case 'ajustar':
      return change(action.uid, (p) => ({
        ...p,
        rot: limited(action.rot, p.rot, -MAX_TURN, MAX_TURN),
        scale: limited(action.scale, p.scale, BALANCE.minPartScale, maxScale(p)),
      }))
    case 'tirar':
      return { ...body, parts: parts.filter((p) => p.uid !== action.uid) }
    case 'corpo': {
      const { do: _, length, width, ...look } = action
      return {
        ...body,
        ...look,
        length: limited(length, body.length, BALANCE.minBody, BALANCE.maxBody),
        width: limited(width, body.width, BALANCE.minBody, BALANCE.maxBody),
      }
    }
  }
}

/** Onde a peça está, em raios, do lado guardado. */
export const spotPoint = (body: BodyPlan, at: Place): Vec2 =>
  at.on === 'edge'
    ? edgePoint(body, Math.abs(at.angle))
    : { x: at.x * BALANCE.bodyHalfLength * body.length, y: Math.abs(at.y) * BALANCE.bodyHalfWidth * body.width }

const IDEAL: Record<PartId, number> = {
  filtro: 0,
  mandibula: 0,
  tromba: 0,
  olho: 40,
  cauda: 180,
  nadadeira: 80,
  jato: 180,
  espinho: 0,
  placa: 90,
  cilios: 30,
  caudadupla: 180,
  olhocomposto: 40,
  antena: 20,
  veneno: 150,
  choque: 120,
  ferrao: 0,
  casca: 130,
}
const EYE_SPOTS: Place[] = [
  { on: 'back', x: 0.5, y: 0.38 },
  { on: 'back', x: 0.1, y: 0.45 },
  { on: 'back', x: 0.3, y: 0 },
  { on: 'back', x: -0.35, y: 0.4 },
]

/** Onde pôr a peça de quem só toca nela: perto do lugar natural, sem cair em cima de outra. */
export function bestSpot(body: BodyPlan, part: PartId): Place {
  const { front = Math.PI, slots } = PARTS[part]
  const around = Array.from({ length: 18 }, (_, i) => i * 10 + (i > 8 ? 10 : 0))
    .sort((a, b) => Math.abs(a - IDEAL[part]) - Math.abs(b - IDEAL[part]))
    .map((d): Place => ({ on: 'edge', angle: d === 180 ? Math.PI : (d * Math.PI) / 180 }))
    .filter((at) => at.on === 'back' || at.angle <= front + 1e-9)
  const options = slots.includes('back') ? [...EYE_SPOTS, ...around] : around
  const room = (at: Place) =>
    Math.min(Infinity, ...body.parts.map((p) => dist(spotPoint(body, p.at), spotPoint(body, at))))
  return options.find((at) => room(at) > 0.35) ?? options.reduce((a, b) => (room(b) > room(a) ? b : a))
}
