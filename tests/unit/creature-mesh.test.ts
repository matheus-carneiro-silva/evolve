import type { BufferGeometry } from 'three'
import { expect, test } from 'vitest'
import { PARTS } from '../../src/content/parts'
import { SPECIES } from '../../src/content/species'
import { isPaired, STARTER_BODY } from '../../src/core/body'
import type { BodyPlan, Item, PartId, PlacedPart, Tier } from '../../src/core/types'
import { buildCreatureGeometry, buildPartGeometry, MOTION } from '../../src/render/creature-mesh'

const read = (g: BufferGeometry, name: string) => {
  const a = g.getAttribute(name)
  return Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getY(i), a.getZ(i)] as const)
}
const bodies: [string, BodyPlan][] = [
  ['jogador', STARTER_BODY],
  ...Object.values(SPECIES).map((s): [string, BodyPlan] => [s.id, s.body]),
]

const TIERS: Tier[] = ['comum', 'mutante', 'aberrante']
const triangles = (g: BufferGeometry) => g.getIndex()!.count / 3

/** Números válidos e cada face virada para o mesmo lado das suas normais. */
function expectSound(g: BufferGeometry) {
  const index = g.getIndex()!
  for (const name of ['position', 'normal', 'color', 'accent', 'motion'])
    expect(Array.from(g.getAttribute(name).array).every(Number.isFinite)).toBe(true)

  const p = read(g, 'position')
  const n = read(g, 'normal')
  let wrong = 0
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
    const [A, B, C] = [p[a]!, p[b]!, p[c]!]
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]] as const
    const v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]] as const
    const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const
    const mean = [0, 1, 2].map((k) => n[a]![k]! + n[b]![k]! + n[c]![k]!)
    const area = Math.hypot(...face)
    if (area > 1e-5 && face[0] * mean[0]! + face[1] * mean[1]! + face[2] * mean[2]! <= 0) wrong++
  }
  expect(wrong).toBe(0)
}

/** Volume de cada superfície solta, medido do próprio centro: negativo se ela estiver do avesso. */
function volumes(g: BufferGeometry) {
  const p = read(g, 'position')
  const index = Array.from(g.getIndex()!.array)
  const pieces: number[][] = []
  let top = -1
  for (let i = 0; i < index.length; i += 3) {
    const tri = index.slice(i, i + 3)
    if (Math.min(...tri) > top) pieces.push([])
    pieces.at(-1)!.push(...tri)
    top = Math.max(top, ...tri)
  }
  return pieces.map((piece) => {
    const mid = [0, 1, 2].map((k) => piece.reduce((sum, i) => sum + p[i]![k]!, 0) / piece.length)
    let sum = 0
    for (let i = 0; i < piece.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((j) => p[piece[i + j]!]!.map((x, k) => x - mid[k]!)) as [number[], number[], number[]]
      sum += a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) + a[1]! * (b[2]! * c[0]! - b[0]! * c[2]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)
    }
    return sum
  })
}

test.each(bodies)('%s: malha válida, leve e com faces viradas para fora', (_, body) => {
  const g = buildCreatureGeometry(body, 1)
  expect(triangles(g)).toBeLessThanOrEqual(2500)
  expectSound(g)
})

const everySlot = (Object.keys(PARTS) as PartId[]).flatMap((part) => PARTS[part].slots.map((slot) => [part, slot] as const))

test.each(everySlot)('%s em %s: aparece, é leve e tem faces para fora', (part, slot) => {
  const bare = triangles(buildCreatureGeometry({ ...STARTER_BODY, parts: [] }, 1))
  const spots: PlacedPart['at'][] =
    slot === 'edge'
      ? [0, 1.2, 2.4, Math.PI].map((angle) => ({ on: 'edge', angle }))
      : [{ on: 'back', x: 0.4, y: 0.5 }, { on: 'back', x: 0, y: 0 }]
  for (const at of spots)
    for (const scale of [0.7, 1.4]) {
      const worn: PlacedPart = { uid: 1, part, at, rot: 0.4, scale, item: null }
      const g = buildCreatureGeometry({ ...STARTER_BODY, parts: [worn] }, 1)
      const each = (triangles(g) - bare) / (isPaired(worn) ? 2 : 1)
      expect(each).toBeGreaterThanOrEqual(30)
      expect(each).toBeLessThanOrEqual(270)
      expectSound(g)
      expect(Math.min(...volumes(g))).toBeGreaterThan(0)
    }
})

test.each(Object.keys(PARTS) as PartId[])('%s avulsa: válida em todos os tipos e detalhes', (part) => {
  for (const tier of TIERS)
    for (const detail of [0.35, 1]) {
      const g = buildPartGeometry(part, tier, detail)
      expect(triangles(g)).toBeGreaterThanOrEqual(30)
      expectSound(g)
      expect(Math.min(...volumes(g))).toBeGreaterThan(0)
    }
})

test('as caudas duplas batem como cauda e a antena balança inteira', () => {
  const motion = (part: PartId) => {
    const a = buildPartGeometry(part, 'comum', 1).getAttribute('motion')
    return Array.from({ length: a.count }, (_, i) => ({ kind: a.getX(i), amount: a.getY(i) }))
  }
  const tails = motion('caudadupla')
  expect(tails.every((m) => m.kind === MOTION.tail)).toBe(true)
  expect(Math.min(...tails.map((m) => m.amount))).toBeLessThan(0.01)
  expect(Math.max(...tails.map((m) => m.amount))).toBeGreaterThan(0.9)
  expect(motion('antena').every((m) => m.kind === MOTION.fin)).toBe(true)
})

test('o ferrão é mais comprido e mais fino que o espinho', () => {
  const size = (part: PartId) => {
    const p = read(buildPartGeometry(part, 'comum', 1), 'position')
    return [0, 1].map((k) => Math.max(...p.map((v) => v[k]!)) * 2) as [number, number]
  }
  const [long, wide] = size('ferrao')
  const [short, thick] = size('espinho')
  expect(long).toBeGreaterThan(short * 1.5)
  expect(wide / long).toBeLessThan((thick / short) * 0.7)
})

test('o corpo tem volume e as normais apontam para fora dele', () => {
  const g = buildCreatureGeometry({ ...STARTER_BODY, parts: [] }, 1)
  const p = read(g, 'position')
  const n = read(g, 'normal')
  expect(Math.max(...p.map((v) => v[2]))).toBeGreaterThan(0.4)
  expect(Math.max(...p.map((v) => v[0]))).toBeCloseTo(1.15, 1)
  expect(p.every((v, i) => v[0] * n[i]![0] + v[1] * n[i]![1] + v[2] * n[i]![2] > 0)).toBe(true)
})

test('uma peça de lado aparece espelhada; no nariz, uma só vez', () => {
  const only = (part: 'nadadeira' | 'cauda', angle: number) => {
    const parts = [{ uid: 1, part, at: { on: 'edge', angle }, rot: 0, scale: 1, item: null } as const]
    const bare = buildCreatureGeometry({ ...STARTER_BODY, parts: [] }, 1).getAttribute('position').count
    return read(buildCreatureGeometry({ ...STARTER_BODY, parts }, 1), 'position').slice(bare)
  }
  const fins = only('nadadeira', 1.3)
  const top = Math.max(...fins.map((v) => v[1]))
  const bottom = Math.min(...fins.map((v) => v[1]))
  expect(top).toBeGreaterThan(0.8)
  expect(bottom).toBeCloseTo(-top, 2)
  expect(only('cauda', Math.PI).length * 2).toBe(only('cauda', 2.5).length)
})

test('menos detalhe pesa bem menos', () => {
  const tris = (d: number) => buildCreatureGeometry(STARTER_BODY, d).getIndex()!.count / 3
  expect(tris(0.5)).toBeLessThan(tris(1) * 0.4)
})

test('nove peças com jato: malha válida e dentro do limite', () => {
  const kinds: PartId[] = ['tromba', 'mandibula', 'olho', 'olho', 'cauda', 'cauda', 'nadadeira', 'nadadeira', 'jato']
  const parts = kinds.map((part, uid) => ({ uid, part, at: { on: 'edge', angle: 0.3 * (uid + 1) }, rot: 0, scale: 1.4, item: null }) as const)
  const g = buildCreatureGeometry({ ...STARTER_BODY, parts }, 1)
  expect(Array.from(g.getAttribute('position').array).every(Number.isFinite)).toBe(true)
  expect(g.getIndex()!.count / 3).toBeLessThanOrEqual(9000)
})

test('cada tipo de peça tem aparência própria', () => {
  const look = (tier: Tier) => {
    const item: Item = { uid: 1, part: 'nadadeira', tier, bonuses: [], favorite: false, keep: false }
    const g = buildPartGeometry('nadadeira', item.tier, 1)
    return JSON.stringify([Array.from(g.getAttribute('color').array), Array.from(g.getAttribute('skin').array)])
  }
  expect(new Set(['comum', 'mutante', 'aberrante'].map((t) => look(t as Tier))).size).toBe(3)
})

test('peça avulsa fica centrada, para girar no lugar', () => {
  for (const part of ['nadadeira', 'mandibula', 'tromba', 'jato'] as const) {
    const p = read(buildPartGeometry(part, 'comum', 1), 'position')
    for (const axis of [0, 1]) {
      const values = p.map((v) => v[axis]!)
      expect(Math.max(...values) + Math.min(...values)).toBeCloseTo(0, 3)
    }
  }
})
