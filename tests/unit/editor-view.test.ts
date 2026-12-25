import { expect, test } from 'vitest'
import { STARTER_BODY } from '../../src/core/body'
import type { BodyPlan, PartId, PlacedPart } from '../../src/core/types'
import { buildCreatureGeometry } from '../../src/render/creature-mesh'
import { editorCamera } from '../../src/render/editor-view'

const LAYOUTS = [
  { x: 0, y: 60, w: 390, h: 360 },
  { x: 0, y: 0, w: 400, h: 390 },
  { x: 0, y: 60, w: 700, h: 640 },
]
const put = (part: PartId, uid: number, angle: number): PlacedPart => ({ uid, part, at: { on: 'edge', angle }, rot: 0, scale: 1.4, item: null })

test.each(LAYOUTS)('ida e volta entre tela e corpo em %o', (area) => {
  const { toBody, toScreen } = editorCamera(area)
  for (const p of [{ x: 0, y: 0 }, { x: 1.2, y: -0.4 }, { x: -2, y: 1 }]) {
    const back = toBody(toScreen(p))
    expect(back.x).toBeCloseTo(p.x)
    expect(back.y).toBeCloseTo(p.y)
  }
  // O nariz fica para cima e o lado guardado, à esquerda.
  expect(toScreen({ x: 1, y: 0 }).y).toBeLessThan(toScreen({ x: 0, y: 0 }).y)
  expect(toScreen({ x: 0, y: 1 }).x).toBeLessThan(toScreen({ x: 0, y: 0 }).x)
})

test.each(LAYOUTS)('a maior criatura possível cabe em %o', (area) => {
  const body: BodyPlan = { ...STARTER_BODY, length: 1.3, width: 1.3, parts: [
    put('mandibula', 1, 0), put('cauda', 2, Math.PI), put('cauda', 3, Math.PI / 2), put('nadadeira', 4, 1), put('jato', 5, 2.6),
  ] }
  const p = buildCreatureGeometry(body, 1).getAttribute('position')
  const { toScreen } = editorCamera(area)
  for (let i = 0; i < p.count; i++) {
    const s = toScreen({ x: p.getX(i), y: p.getY(i) })
    expect(s.x).toBeGreaterThanOrEqual(area.x)
    expect(s.x).toBeLessThanOrEqual(area.x + area.w)
    expect(s.y).toBeGreaterThanOrEqual(area.y)
    expect(s.y).toBeLessThanOrEqual(area.y + area.h)
  }
})
