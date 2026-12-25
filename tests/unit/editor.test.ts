import { describe, expect, test } from 'vitest'
import { PARTS } from '../../src/content/parts'
import { edgePoint, isPaired, STARTER_BODY } from '../../src/core/body'
import { newPlayer, STARTERS } from '../../src/core/items'
import { between, nextFloat } from '../../src/core/rng'
import type { BodyPlan, Item, PartId, PlacedPart, PlayerState } from '../../src/core/types'
import { validateBuild } from '../../src/core/validate'
import { apply, bestSpot } from '../../src/editor/actions'
import type { EditAction } from '../../src/editor/actions'
import { History } from '../../src/editor/history'
import { snap } from '../../src/editor/snap'
import { migrate } from '../../src/platform/migrate'

const deg = (d: number) => (d * Math.PI) / 180
const at = (d: number, far = 1) => {
  const p = edgePoint(STARTER_BODY, deg(d))
  return { x: p.x * far, y: p.y * far }
}
const item = (uid: number, part: PartId): Item => ({ uid, part, tier: 'comum', bonuses: [], favorite: false, keep: false })
const place = (part: PartId, uid: number, more: Partial<PlacedPart> = {}): PlacedPart => ({
  uid, part, at: { on: 'edge', angle: 1 }, rot: 0, scale: 1, item: null, ...more,
})

describe('encaixe', () => {
  test('perto do nariz ou da traseira vai para o centro e fica única', () => {
    for (const [d, want] of [[5, 0], [-7, 0], [175, Math.PI], [-174, Math.PI]] as const) {
      const spot = snap(STARTER_BODY, 'cauda', at(d))!
      expect(spot).toEqual({ on: 'edge', angle: want })
      expect(isPaired(place('cauda', 1, { at: spot }))).toBe(false)
    }
    const side = snap(STARTER_BODY, 'cauda', at(20))!
    expect(isPaired(place('cauda', 1, { at: side }))).toBe(true)
  })

  test('o lado de baixo guarda o mesmo que o de cima', () => {
    expect(snap(STARTER_BODY, 'nadadeira', at(-60))).toEqual(snap(STARTER_BODY, 'nadadeira', at(60)))
  })

  test('olho vai nas costas ou no contorno; cauda, só no contorno', () => {
    expect(snap(STARTER_BODY, 'olho', { x: 0.4, y: -0.2 })).toMatchObject({ on: 'back', y: expect.closeTo(0.2 / 0.68) })
    expect(snap(STARTER_BODY, 'olho', { x: 0.4, y: 0.02 })).toMatchObject({ on: 'back', y: 0 })
    expect(snap(STARTER_BODY, 'olho', at(70))).toMatchObject({ on: 'edge' })
    expect(snap(STARTER_BODY, 'cauda', { x: -0.5, y: 0.1 })).toMatchObject({ on: 'edge' })
  })

  test('longe do corpo não encaixa', () => {
    expect(snap(STARTER_BODY, 'olho', { x: 1.15 + 0.7, y: 0 })).toBeNull()
    expect(snap(STARTER_BODY, 'olho', { x: 1.15 + 0.5, y: 0 })).not.toBeNull()
    expect(snap(STARTER_BODY, 'olho', { x: NaN, y: 0 })).toBeNull()
  })
})

describe('ações', () => {
  test('nunca mudam o corpo recebido', () => {
    const before = JSON.stringify(STARTER_BODY)
    const next = apply(STARTER_BODY, { do: 'pôr', part: 'cauda', item: null, at: { on: 'edge', angle: 2 } })
    apply(STARTER_BODY, { do: 'corpo', length: 1.2, color1: '#112233' })
    apply(STARTER_BODY, { do: 'ajustar', uid: 1, scale: 0.8 })
    expect(JSON.stringify(STARTER_BODY)).toBe(before)
    expect(next.parts).toHaveLength(4)
    expect(new Set(next.parts.map((p) => p.uid)).size).toBe(4)
  })

  test('tamanho, giro e forma param nos limites', () => {
    const own: BodyPlan = { ...STARTER_BODY, parts: [...STARTER_BODY.parts, place('nadadeira', 8, { item: 1 })] }
    const edit = (uid: number, change: object) =>
      apply(own, { do: 'ajustar', uid, ...change }).parts.find((p) => p.uid === uid)!
    expect(edit(8, { scale: 9 }).scale).toBe(1.4)
    expect(edit(8, { scale: 0 }).scale).toBe(0.7)
    expect(edit(1, { scale: 9 }).scale).toBe(1)
    expect(edit(8, { rot: 9 }).rot).toBeCloseTo(Math.PI / 4)
    expect(edit(8, { rot: NaN }).rot).toBe(0)
    expect(apply(own, { do: 'corpo', length: 9, width: 0 })).toMatchObject({ length: 1.3, width: 0.8 })
  })

  test('o mesmo item não entra duas vezes', () => {
    const once = apply(STARTER_BODY, { do: 'pôr', part: 'jato', item: 4, at: { on: 'edge', angle: 2 } })
    expect(apply(once, { do: 'pôr', part: 'jato', item: 4, at: { on: 'edge', angle: 1 } })).toBe(once)
  })

  test('quinhentas ações sorteadas dão sempre um corpo que o salvamento aceita', () => {
    const rng = { state: 11 }
    const items = (['nadadeira', 'mandibula', 'tromba', 'jato'] as const).map((p, i) => item(i + 1, p))
    const pick = <T>(list: readonly T[]) => list[Math.floor(nextFloat(rng) * list.length)]!
    let body = STARTER_BODY
    for (let i = 0; i < 500; i++) {
      const uid = pick(body.parts).uid
      const own = nextFloat(rng) < 0.5 ? null : pick(items)
      const part = own?.part ?? pick(STARTERS)
      const action = pick<EditAction>([
        { do: 'pôr', part, item: own?.uid ?? null, at: bestSpot(body, part) },
        { do: 'mover', uid, at: { on: 'edge', angle: between(rng, 0, Math.PI) } },
        { do: 'ajustar', uid, rot: between(rng, -2, 2), scale: between(rng, 0, 3) },
        { do: 'tirar', uid },
        { do: 'corpo', length: between(rng, 0, 2), width: between(rng, 0, 2) },
      ])
      const next = apply(body, action)
      if (!next.parts.some((p) => PARTS[p.part].eats)) continue
      body = next.parts.length > 12 ? { ...next, parts: next.parts.slice(-12) } : next
      if (!body.parts.some((p) => PARTS[p.part].eats)) body = STARTER_BODY
      const save = {
        version: 2, savedAt: 1, player: { ...newPlayer(), items, body }, cysts: [], bosses: [], hints: [],
        visited: ['gota'], at: { map: 'gota', nest: 'n1' }, finished: false,
      }
      expect(() => migrate(JSON.parse(JSON.stringify(save)))).not.toThrow()
    }
  })

  test('o melhor lugar: boca na frente, cauda atrás, e sem empilhar', () => {
    const bare = { ...STARTER_BODY, parts: [] }
    expect(bestSpot(bare, 'filtro')).toEqual({ on: 'edge', angle: 0 })
    expect(bestSpot(bare, 'cauda')).toEqual({ on: 'edge', angle: Math.PI })
    let body: BodyPlan = STARTER_BODY
    const used = new Set(body.parts.map((p) => JSON.stringify(p.at)))
    for (const part of ['cauda', 'cauda', 'nadadeira', 'mandibula', 'jato', 'olho'] as const) {
      const spot = bestSpot(body, part)
      expect(used.has(JSON.stringify(spot))).toBe(false)
      used.add(JSON.stringify(spot))
      body = apply(body, { do: 'pôr', part, item: null, at: spot })
    }
  })
})

describe('histórico', () => {
  const plan = (n: number) => ({ ...STARTER_BODY, length: 0.8 + n / 1000 })
  test('guarda 50, desfaz, refaz e esquece o futuro numa ação nova', () => {
    const h = new History(plan(0))
    for (let i = 1; i <= 60; i++) h.push(plan(i))
    let last: BodyPlan | null = null
    let count = 0
    for (let b = h.undo(); b; b = h.undo()) [last, count] = [b, count + 1]
    expect(count).toBe(49)
    expect(last).toEqual(plan(11))
    expect(h.redo()).toEqual(plan(12))
    h.push(plan(99))
    expect(h.redo()).toBeNull()
    expect(h.undo()).toEqual(plan(12))
  })
})

describe('corpo válido', () => {
  const who = (over: Partial<PlayerState> = {}): PlayerState => ({ ...newPlayer(), ...over })
  const withParts = (...parts: PlacedPart[]) => ({ ...STARTER_BODY, parts: [...STARTER_BODY.parts, ...parts] })
  test('cada problema, sozinho e juntos', () => {
    expect(validateBuild(who(), STARTER_BODY)).toEqual([])
    expect(validateBuild(who(), { ...STARTER_BODY, parts: STARTER_BODY.parts.slice(1) })).toEqual(['sem-boca'])
    const jets = [place('jato', 8, { item: 1 }), place('jato', 9, { item: 2 })]
    const items = [item(1, 'jato'), item(2, 'jato')]
    const tree = ['t-c1', 't-c2']
    expect(validateBuild(who({ items, tree }), withParts(...jets))).toEqual(['duas-habilidades'])
    expect(validateBuild(who(), withParts(jets[0]!))).toEqual(['item-invalido'])
    const tails = Array.from({ length: 3 }, (_, i) => place('cauda', 20 + i))
    expect(validateBuild(who(), withParts(...tails))).toEqual(['pecas-demais'])
    expect(validateBuild(who({ level: 2 }), withParts(...tails))).toEqual([])
    expect(validateBuild(who({ items, tree }), { ...STARTER_BODY, parts: jets })).toEqual(['sem-boca', 'duas-habilidades'])
  })
})
