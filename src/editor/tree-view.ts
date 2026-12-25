import type { Vec2 } from '../core/types'
import { clamp, dist } from '../core/vec'

/** Onde está o centro da árvore, em pixels, e quantos pixels vale uma unidade. */
export interface View extends Vec2 {
  zoom: number
}
export interface Size {
  w: number
  h: number
}

/** Metade do lado do quadrado que contém a árvore toda. */
export const REACH = 10.6
/** Com esta distância entre vizinhos, cada nó tem 44 px só dele. */
const COMFY = 46
const CLOSEST = 72

/** Mantém a escala nos limites, e o meio da tela dentro da árvore. */
function hold({ x, y, zoom }: View, { w, h }: Size): View {
  const z = clamp(zoom, Math.min(COMFY, Math.min(w, h) / (2 * REACH)), CLOSEST)
  const far = REACH * z
  return { x: clamp(x, w / 2 - far, w / 2 + far), y: clamp(y, h / 2 - far, h / 2 + far), zoom: z }
}

export const openingView = ({ w, h }: Size): View => ({ x: w / 2, y: h / 2, zoom: COMFY })

export const pan = (view: View, by: Vec2, size: Size): View => hold({ ...view, x: view.x + by.x, y: view.y + by.y }, size)

/** Muda a escala sem tirar do lugar o ponto `at` da tela. */
export function zoomAt(view: View, at: Vec2, factor: number, size: Size): View {
  const { zoom } = hold({ ...view, zoom: view.zoom * factor }, size)
  const k = zoom / view.zoom
  return hold({ x: at.x + (view.x - at.x) * k, y: at.y + (view.y - at.y) * k, zoom }, size)
}

/** Dois dedos: o ponto entre eles acompanha os dois. */
export function pinch(view: View, from: [Vec2, Vec2], to: [Vec2, Vec2], size: Size): View {
  const middle = ([a, b]: [Vec2, Vec2]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  const [m, n] = [middle(from), middle(to)]
  const spread = dist(...from)
  const scaled = zoomAt(view, m, spread < 1 ? 1 : dist(...to) / spread, size)
  return pan(scaled, { x: n.x - m.x, y: n.y - m.y }, size)
}

export const toScreen = (view: View, p: Vec2): Vec2 => ({ x: view.x + p.x * view.zoom, y: view.y + p.y * view.zoom })

/** Traz o nó para dentro da tela, com folga, mexendo só o necessário. */
export function reveal(view: View, node: Vec2, size: Size): View {
  const p = toScreen(view, node)
  const edge = Math.min(48, size.w / 3, size.h / 3)
  return pan(view, { x: clamp(p.x, edge, size.w - edge) - p.x, y: clamp(p.y, edge, size.h - edge) - p.y }, size)
}
