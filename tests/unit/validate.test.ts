import { describe, expect, test } from 'vitest'
import { GOTA } from '../../src/content/maps/gota'
import { PARTS } from '../../src/content/parts'
import { STARTER_BODY } from '../../src/core/body'
import { newPlayer, STARTERS } from '../../src/core/items'
import { traitsOf, treeCost } from '../../src/core/tree'
import type { BodyPlan, Item, PartId, PlayerState, Tier } from '../../src/core/types'
import { buyFor, missing, needsOf, validateBuild } from '../../src/core/validate'

const item = (part: PartId, tier: Tier = 'comum', uid = 1): Item => ({ uid, part, tier, bonuses: [], favorite: false, keep: false })
const wear = (part: PartId, scale = 1): BodyPlan => ({
  ...STARTER_BODY,
  parts: [...STARTER_BODY.parts, { uid: 9, part, at: { on: 'edge', angle: 1.4 }, rot: 0, scale, item: 1 }],
})
const who = (part: PartId, tree: string[] = []): PlayerState => ({ ...newPlayer(), items: [item(part)], tree })
const GOTA_PARTS = new Set<PartId>([...GOTA.cysts.map((c) => c.part), 'placa', 'cilios'])
const FOUND = (Object.keys(PARTS) as PartId[]).filter((p) => !STARTERS.includes(p))

describe('requisitos', () => {
  test('sobem com o tipo e com o tamanho', () => {
    expect(needsOf('jato', item('jato'), 1)).toEqual({ motilidade: 4 })
    expect(needsOf('jato', item('jato', 'mutante'), 1)).toEqual({ motilidade: 6 })
    expect(needsOf('jato', item('jato', 'aberrante'), 1)).toEqual({ motilidade: 8, nucleo: 3 })
    expect(needsOf('jato', item('jato', 'aberrante'), 1.4)).toEqual({ motilidade: 12, nucleo: 5 })
    expect(needsOf('mandibula', item('mandibula'), 0.7)).toEqual({ membrana: 2 })
    expect(needsOf('jato', item('jato'), 1.5 - 0.25)).toEqual({ motilidade: 5 })
  })
  test('peça inicial não pede nada', () => {
    for (const p of STARTERS) expect(needsOf(p, null, 1)).toEqual({})
  })
  test('o que falta', () => {
    expect(missing({ motilidade: 8, nucleo: 3 }, traitsOf(['t-c1', 'n-c1', 'n-c2']))).toEqual({ motilidade: 6 })
    expect(missing({ motilidade: 2 }, traitsOf(['t-c1']))).toEqual({})
  })
  test('a compra sugerida sempre resolve, para toda peça e tipo', () => {
    expect(buyFor([], { motilidade: 4 })).toEqual(['t-c1', 't-c2'])
    expect(buyFor(['t-c1'], { motilidade: 4 })).toEqual(['t-c2'])
    expect(buyFor(['t-c1'], { motilidade: 2 })).toEqual([])
    for (const part of FOUND)
      for (const tier of ['comum', 'mutante', 'aberrante'] as const)
        for (const scale of [0.7, 1, 1.4]) {
          const needs = needsOf(part, item(part, tier), scale)
          const buy = buyFor([], needs)
          expect(missing(needs, traitsOf(buy)), `${part} ${tier}`).toEqual({})
          expect(treeCost(buy)).toBeLessThanOrEqual(GOTA_PARTS.has(part) ? 540 : 1200)
        }
  })
})

describe('corpo e requisitos', () => {
  const old = { body: wear('jato'), tree: [] as string[] }
  test('peça nova sem requisito é recusada; com ele, passa', () => {
    expect(validateBuild(who('jato'), wear('jato'))).toEqual(['falta-requisito'])
    expect(validateBuild(who('jato', ['t-c1', 't-c2']), wear('jato'))).toEqual([])
  })
  test('quem já usava a peça antes dos requisitos continua usando', () => {
    const p = who('jato')
    expect(validateBuild(p, old.body, old)).toEqual([])
    expect(validateBuild(p, { ...old.body, color1: '#112233' }, old)).toEqual([])
    expect(validateBuild(p, wear('jato', 0.8), old)).toEqual([])
    expect(validateBuild(p, wear('jato', 1.2), old)).toEqual(['falta-requisito'])
    expect(validateBuild(who('jato', ['m-c1']), old.body, old)).toEqual([])
  })
  test('devolver a passiva de uma peça em uso é apontado', () => {
    const had = { body: wear('nadadeira'), tree: ['t-c1'] }
    expect(validateBuild(who('nadadeira', ['t-c1']), had.body, had)).toEqual([])
    expect(validateBuild(who('nadadeira'), had.body, had)).toEqual(['falta-requisito'])
  })
})
