import { expect, test } from 'vitest'
import { STARTER_BODY } from '../../src/core/body'
import { deriveStats, visionRadius } from '../../src/core/stats'
import { setBuild } from '../../src/core/world'
import type { BodyPlan, PartId, PlacedPart } from '../../src/core/types'
import { EAST, newWorld, run } from '../helpers/world'

const put = (part: PartId, angle: number, uid = 50, scale = 1): PlacedPart => ({
  uid, part, at: { on: 'edge', angle }, rot: 0, scale, item: null,
})
const withParts = (...parts: PlacedPart[]): BodyPlan => ({ ...STARTER_BODY, parts: [STARTER_BODY.parts[0]!, ...parts] })
const of = (body: BodyPlan) => deriveStats({ body, items: [], tree: [] })
const deg = (d: number) => (d * Math.PI) / 180

test('corpo inicial', () => {
  const s = of(STARTER_BODY)
  expect(s.speed).toBeCloseTo(1.15)
  expect(s.turn).toBeCloseTo(1)
  expect(s.vision).toBeCloseTo(1.25)
  expect(s.eats).toEqual({ alga: 1, carne: 0 })
  expect(s.jet).toBeNull()
})

test.each([[180, 1.15], [121, 1.15], [119, 1.075], [60, 1.075], [-60, 1.075]])('cauda a %d° dá velocidade %f', (angle, speed) => {
  expect(of(withParts(put('cauda', deg(angle)))).speed).toBeCloseTo(speed)
})

test('repetir peças soma, até o limite', () => {
  const many = (part: PartId) => withParts(...Array.from({ length: 10 }, (_, i) => put(part, Math.PI, 50 + i)))
  expect(of(withParts(put('cauda', Math.PI), put('cauda', deg(60), 51))).speed).toBeCloseTo(1.225)
  expect(of(many('cauda')).speed).toBe(1.6)
  expect(of(many('nadadeira')).turn).toBe(1.75)
  expect(of(many('olho')).vision).toBe(2)
})

test('tamanho da peça multiplica o efeito', () => {
  expect(of(withParts(put('nadadeira', 1.3, 50, 1.4))).turn).toBeCloseTo(1.35)
})

test('corpo comprido nada mais rápido e gira pior', () => {
  const shaped = (length: number) => of({ ...withParts(), length })
  expect(shaped(1.3).speed).toBeCloseTo(1.045)
  expect(shaped(1.3).turn).toBeCloseTo(0.91)
  expect(shaped(0.8).speed).toBeCloseTo(0.97)
  expect(shaped(0.8).turn).toBeCloseTo(1.06)
})

test('duas bocas somam o cardápio e a espelhada vale dos dois lados', () => {
  const s = of(withParts(put('mandibula', deg(90))))
  expect(s.eats).toEqual({ alga: 1, carne: 1 })
  expect(s.mouths).toHaveLength(3)
  expect(s.mouths[1]!.at.y).toBeCloseTo(-s.mouths[2]!.at.y)
})

test('olhos afastam a névoa', () => {
  expect(visionRadius(of(withParts()), 1)).toBeCloseTo(11.2)
  expect(visionRadius(of(STARTER_BODY), 1)).toBeCloseTo(14)
})

test('trocar o corpo muda a velocidade de verdade', () => {
  const slow = newWorld()
  slow.spawning = false
  setBuild(slow, withParts())
  const fast = newWorld()
  fast.spawning = false
  run(slow, 3, EAST)
  run(fast, 3, EAST)
  expect(fast.player.vel.x / slow.player.vel.x).toBeCloseTo(1.15, 2)
})

test('nadadeira faz virar mais depressa', () => {
  const turned = (body: BodyPlan) => {
    const w = newWorld()
    w.spawning = false
    setBuild(w, body)
    run(w, 0.2, { dir: { x: -1, y: 0.01 }, ability: false })
    return Math.abs(w.player.angle)
  }
  expect(turned(withParts(put('nadadeira', 1.3))) / turned(withParts())).toBeCloseTo(1.25, 1)
})
