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
  /** Fio fino: três lados bastam quando está longe. */
  thin?: boolean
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
    const dv = Math.max(look.thin ? 3 : 5, Math.round(nv * this.detail))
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

/** Entorta uma forma para o lado, sem mexer na raiz. */
const bent =
  (f: (u: number, v: number) => V3, angle: number, by: (u: number) => number) =>
  (u: number, v: number): V3 => {
    const [x, y, z] = f(u, v)
    return [x - Math.sin(angle) * by(u), y + Math.cos(angle) * by(u), z]
  }

const ball =
  (at: V3, r: number, whole = 1) =>
  (u: number, v: number): V3 => {
    const ring = Math.sin(u * whole * Math.PI) * r
    return [at[0] + Math.cos(v * TAU) * ring, at[1] + Math.sin(v * TAU) * ring, at[2] + Math.cos(u * whole * Math.PI) * r]
  }

/** Só a parte de cima da bola: a de baixo fica dentro do corpo e ninguém vê. */
const cap = (at: V3, r: number) => ball(at, r, 0.62)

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
    24,
    16,
    { color: plan.color1, accent: plan.color2, skin: SKIN[plan.pattern] },
  )
  for (const part of plan.parts) {
    s.tier = tierOf(part)
    for (const side of isPaired(part) ? [1, -1] : [1]) addPart(part, side)
  }
  return s.build()

  function addPart(p: PlacedPart, side: number) {
    const k = p.scale
    const onBack = p.at.on === 'back'
    const [x, y] = p.at.on === 'back' ? [p.at.x * a, p.at.y * side * b] : [0, 0]
    const angle = p.at.on === 'edge' ? p.at.angle * side : 0
    const edge = edgePoint(plan, angle)
    const from: V3 = onBack ? [x, y, back(x / a, y / b)] : [edge.x * 0.9, edge.y * 0.9, 0]
    // Direção que sai do contorno (nas costas, que se afasta do centro), somada ao giro escolhido.
    const out = (onBack ? Math.atan2(y, x) : edgeNormal(plan, angle)) + p.rot * side
    const pivot: [number, number] = [from[0], from[1]]
    /** Ponto a `far` da raiz para fora, `across` para o lado e `up` para cima, tudo no tamanho da peça. */
    const at = (far: number, across = 0, up = 0): V3 => [
      from[0] + (Math.cos(out) * far - Math.sin(out) * across) * k,
      from[1] + (Math.sin(out) * far + Math.cos(out) * across) * k,
      from[2] + up * k,
    ]

    const draw: Record<PartId, () => void> = {
      tromba() {
        s.add(spindle(from, out, 0.46 * k, (u) => (0.17 - 0.36 * u * (1 - u) + 0.08 * u * u) * k * Math.min(1, (1 - u) * 14)), 9, 10, {
          color: '#c8475a',
          accent: '#f39a94',
          skin: SKIN.listras,
        })
        s.add(ball(at(0.41, 0, 0.02), 0.13 * k), 4, 8, { color: '#3a0f22' })
      },
      filtro() {
        s.add(spindle([from[0] - 0.05, from[1], from[2]], out, 0.2 * k, (u) => (0.12 + 0.12 * u) * k * Math.min(1, (1 - u) * 10)), 6, 10, {
          color: '#4b3f8f',
        })
        for (const i of [-1, 0, 1]) s.add(spindle(from, out + i * 0.55, 0.36 * k, (u) => 0.035 * (1 - u) * k), 3, 5, { color: '#fff3d6' })
      },
      mandibula() {
        for (const jaw of [-1, 1]) {
          const root = at(0, 0.2 * jaw, 0.02)
          const cone = spindle(root, out, 0.5 * k, (t) => 0.12 * (1 - t) ** 0.7 * k)
          s.add(bent(cone, out, (u) => -jaw * 0.24 * u * u * k), 7, 6, {
            color: '#fff3d6',
            motion: MOTION.jaw,
            amount: jaw,
            pivot: [root[0], root[1]],
          })
        }
      },
      cauda() {
        s.add(spindle(from, out, 1.5 * k, (u) => 0.11 * (1 - 0.8 * u) * k), 16, 6, {
          color: plan.color1,
          accent: plan.color2,
          motion: MOTION.tail,
          amount: (u) => u * k,
          pivot,
        })
      },
      caudadupla() {
        // Cada cauda acaba num remo, para as duas não virarem um fio só de longe.
        const radius = (u: number) => (0.095 * (1 - 0.6 * u) + 0.11 * Math.exp(-(((u - 0.78) / 0.14) ** 2))) * Math.min(1, 2.2 * Math.sqrt(1 - u)) * k
        for (const twin of [-1, 1])
          s.add(spindle(at(0, 0.13 * twin), out + 0.2 * twin, 1.4 * k, radius, 0.6), 13, 5, {
            color: plan.color1,
            accent: plan.color2,
            motion: MOTION.tail,
            amount: (u) => u * k,
            pivot,
          })
      },
      nadadeira() {
        s.add(spindle(from, out + 0.5 * side, 0.75 * k, (u) => 0.21 * dome(u) * k, 0.35), 9, 6, {
          color: plan.color2,
          motion: MOTION.fin,
          amount: side,
          pivot,
        })
      },
      jato() {
        // Um sifão: bojo que estreita e abre de novo na saída.
        s.add(spindle(from, out, 0.62 * k, (u) => (0.2 * dome(Math.min(1, u * 1.15)) + 0.13 * u ** 3) * k * Math.min(1, (1 - u) * 16)), 12, 8, {
          color: '#3f7fd6',
          accent: '#bfe6ff',
          skin: SKIN.listras,
        })
        s.add(ball(at(0.6, 0, 0.03), 0.1 * k), 4, 7, { color: '#16284a' })
      },
      veneno() {
        s.add(ball(at(0.2, 0, 0.04), 0.27 * k), 6, 10, { color: '#7a35b0', accent: '#c4f04a', skin: SKIN.pintas })
        s.add(spindle(at(0.38, 0, 0.06), out, 0.24 * k, (u) => (0.13 - 0.06 * dome(u)) * k * Math.min(1, (1 - u) * 8)), 5, 7, { color: '#b6e83c' })
        s.add(ball(at(0.59, 0, 0.09), 0.08 * k), 3, 6, { color: '#26103a' })
      },
      choque() {
        // Dois eletrodos em V, de gomos que alternam as cores.
        for (const twin of [-1, 1])
          for (let i = 0; i < 4; i++)
            s.add(
              spindle(at(0.17 * i, (0.1 + 0.055 * i) * twin, 0.05), out + 0.3 * twin, 0.2 * k, (u) => (0.12 - 0.014 * i) * Math.sqrt(dome(u)) * k),
              3,
              5,
              { color: i % 2 ? '#ffe23f' : '#2b55d9' },
            )
      },
      espinho() {
        s.add(spindle(at(0, 0, 0.04), out, 0.62 * k, (u) => 0.16 * (1 - u) ** 0.8 * k), 6, 6, { color: '#f4e3c1', accent: '#b0793f', skin: SKIN.listras })
      },
      ferrao() {
        s.add(ball(at(0.12, 0, 0.05), 0.17 * k), 5, 7, { color: '#5c1734' })
        const needle = spindle(at(0.15, 0, 0.07), out, 1.15 * k, (u) => 0.085 * (1 - u) ** 0.75 * k)
        s.add(bent(needle, out, (u) => 0.07 * Math.sin(u * Math.PI) * side * k), 9, 5, { color: '#ffd9a8' })
        for (const barb of [-1, 1]) s.add(spindle(at(0.72, 0.07 * side + 0.02 * barb, 0.07), out + 2.5 * barb, 0.27 * k, (u) => 0.05 * (1 - u) * k), 3, 5, { color: '#d63a4a' })
      },
      placa() {
        if (onBack) addPlate([x, y, from[2] - 0.05], p.rot * side, k, 0.42)
        else addPlate([edge.x * 0.98, edge.y * 0.98, 0.08], out, k, 0.2)
      },
      casca() {
        // Três lâminas deitadas sobre o corpo, cada uma por cima da seguinte como telhas.
        for (const i of [-1, 0, 1]) {
          const lame = (u: number, v: number): V3 => {
            const ring = Math.sin(u * Math.PI)
            const far = -0.17 + Math.cos(v * TAU) * ring * (0.48 - 0.08 * Math.abs(i))
            const across = Math.sin(v * TAU) * ring * 0.26
            const [px, py] = at(far, i * 0.3 + across)
            // Um pouco acima do corpo no meio e descendo sem quina depois da beirada.
            const skin = (HEIGHT * 1.15) / (1 + ((px / a) ** 2 + (py / b) ** 2) ** 2)
            return [px, py, skin + (Math.cos(u * Math.PI) * 0.14 + across * 0.4 * side) * k]
          }
          s.add(lame, 4, 11, { color: i ? '#7a4f33' : '#966339', accent: '#c4945a', skin: SKIN.listras })
        }
      },
      cilios() {
        for (const i of [-2, -1, 0, 1, 2]) {
          const root = at(0, 0.09 * i, 0.02)
          s.add(spindle(root, out + i * 0.2, (0.5 - Math.abs(i) * 0.05) * k, (u) => 0.035 * (1 - 0.7 * u) * k), 4, 5, {
            color: '#9ff0d0',
            accent: '#ffffff',
            thin: true,
            motion: MOTION.fin,
            amount: (u) => (i % 2 ? 1 : -1) * 0.6 * u,
            pivot: [root[0], root[1]],
          })
        }
      },
      antena() {
        const lift = (u: number) => 0.3 * u * k
        const stalk = bent(spindle(at(0), out, 0.95 * k, (u) => 0.04 * (1 - 0.45 * u) * k), out, (u) => 0.16 * u * u * side * k)
        const sway = { motion: MOTION.fin, pivot }
        s.add(
          (u, v) => {
            const q = stalk(u, v)
            return [q[0], q[1], q[2] + lift(u)]
          },
          7,
          5,
          { color: '#b8577a', ...sway, amount: (u) => 0.55 * u * side },
        )
        s.add(ball(at(0.97, 0.16 * side, 0.3), 0.12 * k), 5, 7, { color: '#fff48a', ...sway, amount: 0.55 * side })
      },
      olho() {
        addEye(onBack ? from : [edge.x, edge.y, 0.12], k)
      },
      olhocomposto() {
        const [cx, cy, cz] = onBack ? from : [edge.x, edge.y, 0.12]
        s.add(cap([cx, cy, cz - 0.03 * k], 0.23 * k), 3, 9, { color: '#2a1430' })
        s.add(cap([cx, cy, cz + 0.13 * k], 0.115 * k), 3, 6, { color: '#ff5a5f' })
        for (let i = 0; i < 6; i++) {
          const turn = out + (i * TAU) / 6
          s.add(cap([cx + Math.cos(turn) * 0.17 * k, cy + Math.sin(turn) * 0.17 * k, cz + 0.04 * k], 0.09 * k), 3, 5, { color: '#e0334f' })
        }
      },
    }
    draw[p.part]()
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
    s.add(cap(at, r), 3, 10, { color: '#ffffff' })
    s.add(cap([at[0] + 0.03, at[1], at[2] + r * 0.52], r * 0.66), 3, 8, {
      color: '#1d1626',
      motion: MOTION.pupil,
      amount: r * 0.35,
    })
  }
}
