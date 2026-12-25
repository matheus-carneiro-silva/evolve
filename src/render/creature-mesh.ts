import './color-setup'
import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { BALANCE } from '../content/balance'
import { edgeNormal, edgePoint, isPaired, STARTER_BODY } from '../core/body'
import type { BodyPlan, Item, PartId, PlacedPart, Tier } from '../core/types'

type V3 = [number, number, number]

/** Como cada vértice se mexe no shader. */
export const MOTION = { rigid: 0, tail: 1, fin: 2, jaw: 3, pupil: 4 } as const
const SKIN = { liso: 0, listras: 1, pintas: 2, veios: 3 } as const
const TIP = new Color('#f6ffd8')
const VEIN = '#ff5ad1'
const HEIGHT = 0.55

interface Look {
  color: string
  accent?: string
  skin?: number
  /** Tipo de movimento, intensidade (número ou função de 0 a 1 ao longo da peça) e pivô. */
  motion?: number
  amount?: number | ((u: number) => number)
  pivot?: [number, number]
}

/** Junta superfícies numa geometria só, com cor e movimento gravados nos vértices. */
class Sculptor {
  private data = {
    position: [] as number[],
    normal: [] as number[],
    color: [] as number[],
    accent: [] as number[],
    motion: [] as number[],
    skin: [] as number[],
  }
  private index: number[] = []
  /** Tipo da peça que está sendo esculpida. */
  tier: Tier = 'comum'

  constructor(private readonly detail: number) {}

  /** Superfície f(u, v), com v dando a volta. As normais saem da própria função. */
  add(f: (u: number, v: number) => V3, nu: number, nv: number, look: Look) {
    const du = Math.max(3, Math.round(nu * this.detail))
    const dv = Math.max(5, Math.round(nv * this.detail))
    const base = this.data.position.length / 3
    const color = new Color(look.color)
    const odd = this.tier === 'aberrante'
    const accent = new Color(odd ? VEIN : (look.accent ?? look.color))
    const skin = odd ? SKIN.veios : (look.skin ?? 0)
    const flip = facing(f) < 0
    for (let i = 0; i <= du; i++) {
      // A mutante clareia até a ponta.
      const light = this.tier === 'mutante' ? Math.min(1, Math.max(0, (i / du - 0.4) * 2.2)) : 0
      const tint = color.clone().lerp(TIP, light)
      const tint2 = accent.clone().lerp(TIP, light)
      for (let j = 0; j <= dv; j++) {
        const u = Math.min(0.998, Math.max(0.002, i / du))
        const n = normalAt(f, u, j / dv)
        const amount = typeof look.amount === 'function' ? look.amount(u) : (look.amount ?? 0)
        this.data.position.push(...f(u, j / dv))
        this.data.normal.push(...(flip ? n.map((x) => -x) : n))
        this.data.color.push(tint.r, tint.g, tint.b)
        this.data.accent.push(tint2.r, tint2.g, tint2.b)
        this.data.motion.push(look.motion ?? MOTION.rigid, amount, ...(look.pivot ?? [0, 0]))
        this.data.skin.push(skin)
      }
    }
    for (let i = 0; i < du; i++)
      for (let j = 0; j < dv; j++) {
        const a = base + i * (dv + 1) + j
        const b = a + dv + 1
        if (flip) this.index.push(a, a + 1, b, b, a + 1, b + 1)
        else this.index.push(a, b, a + 1, b, b + 1, a + 1)
      }
  }

  build(): BufferGeometry {
    const g = new BufferGeometry()
    const size = { position: 3, normal: 3, color: 3, accent: 3, motion: 4, skin: 1 }
    for (const [name, values] of Object.entries(this.data))
      g.setAttribute(name, new Float32BufferAttribute(values, size[name as keyof typeof size]))
    g.setIndex(this.index)
    return g
  }
}

function normalAt(f: (u: number, v: number) => V3, u: number, v: number): V3 {
  const e = 1e-3
  const [a, b, c, d] = [f(u + e, v), f(u - e, v), f(u, v + e), f(u, v - e)]
  const p = [a[0] - b[0], a[1] - b[1], a[2] - b[2]] as const
  const q = [c[0] - d[0], c[1] - d[1], c[2] - d[2]] as const
  const n: V3 = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
  const size = Math.hypot(...n) || 1
  return [n[0] / size, n[1] / size, n[2] / size]
}

/** Positivo se a normal calculada no meio da peça já aponta para fora. */
function facing(f: (u: number, v: number) => V3): number {
  const p = f(0.5, 0.1)
  const opposite = f(0.5, 0.6)
  const n = normalAt(f, 0.5, 0.1)
  return n.reduce((sum, x, i) => sum + x * (p[i]! - opposite[i]!), 0)
}

const TAU = Math.PI * 2

/** Forma torneada que sai de `from` na direção `angle`, com raio dado ao longo do comprimento. */
const spindle =
  (from: V3, angle: number, length: number, radius: (u: number) => number, flat = 1) =>
  (u: number, v: number): V3 => {
    const r = Math.max(1e-4, radius(u))
    const side = Math.cos(v * TAU) * r
    const x = u * length
    return [
      from[0] + Math.cos(angle) * x - Math.sin(angle) * side,
      from[1] + Math.sin(angle) * x + Math.cos(angle) * side,
      from[2] + Math.sin(v * TAU) * r * flat,
    ]
  }

const sphere =
  (at: V3, r: number) =>
  (u: number, v: number): V3 => {
    const ring = Math.sin(u * Math.PI) * r
    return [at[0] + Math.cos(v * TAU) * ring, at[1] + Math.sin(v * TAU) * ring, at[2] + Math.cos(u * Math.PI) * r]
  }

const dome = (u: number) => Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2))

export const buildCreatureGeometry = (plan: BodyPlan, detail: number, items: readonly Item[] = []) =>
  sculpt(plan, detail, (p) => items.find((i) => i.uid === p.item)?.tier ?? 'comum', true)

/** Uma peça avulsa, centrada na origem e apontando para +x. */
export function buildPartGeometry(part: PartId, tier: Tier, detail: number): BufferGeometry {
  const parts: PlacedPart[] = [{ uid: 1, part, at: { on: 'edge', angle: 0 }, rot: 0, scale: 1, item: null }]
  const g = sculpt({ ...STARTER_BODY, parts }, detail, () => tier, false)
  g.computeBoundingBox()
  const { min, max } = g.boundingBox!
  const [x, y] = [(min.x + max.x) / 2, (min.y + max.y) / 2]
  g.translate(-x, -y, 0)
  const motion = g.getAttribute('motion')
  for (let i = 0; i < motion.count; i++) motion.setZ(i, motion.getZ(i) - x).setW(i, motion.getW(i) - y)
  return g
}

function sculpt(plan: BodyPlan, detail: number, tierOf: (p: PlacedPart) => Tier, withBody: boolean): BufferGeometry {
  const s = new Sculptor(detail)
  const a = BALANCE.bodyHalfLength * plan.length
  const b = BALANCE.bodyHalfWidth * plan.width
  const back = (x: number, y: number) => HEIGHT * Math.sqrt(Math.max(0, 1 - x * x - y * y))

  if (withBody) s.add(
    (u, v) => {
      const x = -Math.cos(u * Math.PI)
      const r = Math.sin(u * Math.PI) * (1 + 0.16 * x)
      return [x * a, Math.cos(v * TAU) * r * b, Math.sin(v * TAU) * r * HEIGHT]
    },
    26,
    18,
    { color: plan.color1, accent: plan.color2, skin: SKIN[plan.pattern] },
  )
  for (const part of plan.parts) {
    s.tier = tierOf(part)
    for (const side of isPaired(part) ? [1, -1] : [1]) addPart(part, side)
  }
  return s.build()

  function addPart(p: PlacedPart, side: number) {
    const k = p.scale
    if (p.at.on === 'back') {
      const [x, y] = [p.at.x, p.at.y * side]
      if (p.part === 'olho') addEye([x * a, y * b, back(x, y)], k)
      if (p.part === 'placa') addPlate([x * a, y * b, back(x, y) - 0.05], 0, k, 0.42)
      return
    }
    const angle = p.at.angle * side
    const edge = edgePoint(plan, angle)
    const from: V3 = [edge.x * 0.9, edge.y * 0.9, 0]
    // Direção que sai do contorno, somada ao giro escolhido.
    const out = edgeNormal(plan, angle) + p.rot * side
    const pivot: [number, number] = [from[0], from[1]]

    if (p.part === 'tromba') {
      s.add(spindle(from, out, 0.42 * k, (u) => (0.17 - 0.2 * u * (1 - u) * 1.6 + 0.02 * u) * k * Math.min(1, (1 - u) * 14)), 10, 10, {
        color: '#c8475a',
        accent: '#f39a94',
        skin: SKIN.listras,
      })
    } else if (p.part === 'filtro') {
      s.add(spindle([from[0] - 0.05, from[1], 0], out, 0.2 * k, (u) => (0.12 + 0.12 * u) * k * Math.min(1, (1 - u) * 10)), 6, 10, {
        color: '#4b3f8f',
      })
      for (const i of [-1, 0, 1])
        s.add(spindle(from, out + i * 0.55, 0.36 * k, (u) => 0.035 * (1 - u) * k), 3, 5, { color: '#fff3d6' })
    } else if (p.part === 'mandibula') {
      for (const jaw of [-1, 1]) {
        const root: V3 = [from[0] - Math.sin(out) * 0.2 * jaw * k, from[1] + Math.cos(out) * 0.2 * jaw * k, 0.02]
        s.add(
          (u, v) => {
            const q = spindle(root, out, 0.5 * k, (t) => 0.12 * (1 - t) ** 0.7 * k)(u, v)
            const bend = -jaw * 0.24 * u * u * k
            return [q[0] - Math.sin(out) * bend, q[1] + Math.cos(out) * bend, q[2]]
          },
          8,
          8,
          { color: '#fff3d6', motion: MOTION.jaw, amount: jaw, pivot: [root[0], root[1]] },
        )
      }
    } else if (p.part === 'cauda') {
      s.add(spindle(from, out, 1.5 * k, (u) => 0.11 * (1 - 0.8 * u) * k), 20, 6, {
        color: plan.color1,
        accent: plan.color2,
        motion: MOTION.tail,
        amount: (u) => u * k,
        pivot,
      })
    } else if (p.part === 'nadadeira') {
      s.add(spindle(from, out + 0.5 * side, 0.75 * k, (u) => 0.21 * dome(u) * k, 0.35), 9, 8, {
        color: plan.color2,
        motion: MOTION.fin,
        amount: side,
        pivot,
      })
    } else if (p.part === 'jato') {
      // Um sifão: bojo que estreita e abre de novo na saída.
      s.add(spindle(from, out, 0.62 * k, (u) => (0.2 * dome(Math.min(1, u * 1.15)) + 0.13 * u ** 3) * k * Math.min(1, (1 - u) * 16)), 14, 11, {
        color: '#3f7fd6',
        accent: '#bfe6ff',
        skin: SKIN.listras,
      })
      const tip = 0.6 * k
      s.add(sphere([from[0] + Math.cos(out) * tip, from[1] + Math.sin(out) * tip, 0.03], 0.1 * k), 5, 8, { color: '#16284a' })
    } else if (p.part === 'espinho') {
      s.add(spindle([from[0], from[1], 0.04], out, 0.62 * k, (u) => 0.16 * (1 - u) ** 0.8 * k), 7, 6, { color: '#f4e3c1', accent: '#b0793f', skin: SKIN.listras })
    } else if (p.part === 'placa') {
      addPlate([edge.x * 0.98, edge.y * 0.98, 0.08], out, k, 0.2)
    } else if (p.part === 'cilios') {
      for (const i of [-2, -1, 0, 1, 2]) {
        const root: V3 = [from[0] - Math.sin(out) * 0.09 * i * k, from[1] + Math.cos(out) * 0.09 * i * k, 0.02]
        s.add(spindle(root, out + i * 0.2, (0.5 - Math.abs(i) * 0.05) * k, (u) => 0.035 * (1 - 0.7 * u) * k), 7, 5, {
          color: '#9ff0d0',
          accent: '#ffffff',
          motion: MOTION.fin,
          amount: (u) => (i % 2 ? 1 : -1) * 0.6 * u,
          pivot: [root[0], root[1]],
        })
      }
    } else if (p.part === 'olho') addEye([edge.x, edge.y, 0.12], k)
  }

  /** Escudo abaulado, comprido no sentido do contorno. */
  function addPlate(at: V3, out: number, k: number, depth: number) {
    const f = (u: number, v: number): V3 => {
      const ring = Math.sin(u * Math.PI)
      const x = Math.cos(v * TAU) * ring * depth * k
      const y = Math.sin(v * TAU) * ring * 0.36 * k
      return [at[0] + Math.cos(out) * x - Math.sin(out) * y, at[1] + Math.sin(out) * x + Math.cos(out) * y, at[2] + Math.cos(u * Math.PI) * 0.2 * k]
    }
    s.add(f, 7, 12, { color: '#8d7bb5', accent: '#d9ccf2', skin: SKIN.listras })
  }

  function addEye(at: V3, k: number) {
    const r = 0.17 * k
    s.add(sphere(at, r), 7, 10, { color: '#ffffff' })
    s.add(sphere([at[0] + 0.03, at[1], at[2] + r * 0.52], r * 0.66), 5, 8, {
      color: '#1d1626',
      motion: MOTION.pupil,
      amount: r * 0.35,
    })
  }
}
