import type { BufferGeometry } from 'three'
import { expect, test } from 'vitest'
import { SPECIES } from '../../src/content/species'
import { STARTER_BODY } from '../../src/core/body'
import type { BodyPlan, Item, PartId, Tier } from '../../src/core/types'
import { buildCreatureGeometry, buildPartGeometry } from '../../src/render/creature-mesh'

const read = (g: BufferGeometry, name: string) => {
  const a = g.getAttribute(name)
  return Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getY(i), a.getZ(i)] as const)
}
const bodies: [string, BodyPlan][] = [
  ['jogador', STARTER_BODY],
  ...Object.values(SPECIES).map((s): [string, BodyPlan] => [s.id, s.body]),
]

test.each(bodies)('%s: malha válida, leve e com faces viradas para fora', (_, body) => {
  const g = buildCreatureGeometry(body, 1)
  const index = g.getIndex()!
  expect(index.count / 3).toBeLessThanOrEqual(2500)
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
