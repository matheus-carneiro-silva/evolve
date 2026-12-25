import { expect, test } from 'vitest'
import { STARTER_BODY } from '../../src/core/body'
import { newPlayer } from '../../src/core/items'
import type { Item, PlayerState } from '../../src/core/types'
import { buy, canMelt, draftDna, newDraft, sell, settle } from '../../src/editor/draft'
import { History } from '../../src/editor/history'

const item = (uid: number, more: Partial<Item> = {}): Item => ({ uid, part: 'jato', tier: 'mutante', bonuses: [], favorite: false, keep: false, ...more })
const worn = { ...STARTER_BODY, parts: [...STARTER_BODY.parts, { uid: 9, part: 'jato' as const, at: { on: 'edge' as const, angle: 3 }, rot: 0, scale: 1, item: 1 }] }
const player = (more: Partial<PlayerState> = {}): PlayerState => ({
  ...newPlayer(), body: worn, items: [item(1), item(2), item(3, { favorite: true }), item(4, { keep: true })], dnaEarned: 26, ...more,
})

test('settle soma o DNA, tira as peças desfeitas e não muda o jogador recebido', () => {
  const p = player()
  const before = JSON.stringify(p)
  const next = settle(p, { body: STARTER_BODY, tree: ['t-c1'], melted: [1, 2] })
  expect(next).toMatchObject({ body: STARTER_BODY, tree: ['t-c1'], dnaEarned: 42 })
  expect(next.items.map((i) => i.uid)).toEqual([3, 4])
  expect(JSON.stringify(p)).toBe(before)
})

test('em uso, favorita, guardada ou já desfeita não vira DNA', () => {
  const p = player()
  const d = newDraft(p)
  expect([1, 2, 3, 4, 99].map((uid) => canMelt(p, d, uid))).toEqual([false, true, false, false, false])
  expect(canMelt(p, { ...d, body: STARTER_BODY }, 1)).toBe(true)
  expect(canMelt(p, { ...d, melted: [2] }, 2)).toBe(false)
})

test('comprar leva o caminho junto; sem DNA, nada muda', () => {
  const p = player()
  const d = buy(p, newDraft(p), ['t-c2'])
  expect(d.tree).toEqual(['t-c1', 't-c2'])
  expect(draftDna(p, d)).toBe(1)
  expect(buy(p, d, ['t-a1'])).toBe(d)
  expect(buy(p, d, ['t-c2'])).toBe(d)
  expect(buy(p, d, ['m-mut'])).toBe(d)
})

test('o DNA de peças desfeitas paga passivas', () => {
  const p = player({ dnaEarned: 5 })
  expect(buy(p, newDraft(p), ['m-c1']).tree).toEqual([])
  expect(buy(p, { ...newDraft(p), melted: [2] }, ['m-c1']).tree).toEqual(['m-c1'])
})

test('devolver é recusado quando outros dependem', () => {
  const d = { ...newDraft(player()), tree: ['t-c1', 't-c2'] }
  expect(sell(d, 't-c1')).toBe(d)
  expect(sell(d, 't-c2').tree).toEqual(['t-c1'])
  expect(sell(d, 'm-c1')).toBe(d)
})

test('desfazer volta peça derretida e compra juntas, na ordem', () => {
  const p = player({ dnaEarned: 5 })
  const first = newDraft(p)
  const history = new History(first)
  const melted = { ...first, melted: [2] }
  history.push(melted)
  history.push(buy(p, melted, ['m-c1']))
  expect(history.undo()).toBe(melted)
  expect(history.undo()).toBe(first)
  expect(draftDna(p, first)).toBe(5)
  expect(history.redo()).toBe(melted)
})

test('proteger uma peça esquece o futuro em que ela virava DNA', () => {
  const first = newDraft(player())
  const history = new History(first)
  history.push({ ...first, melted: [2] })
  history.undo()
  history.forgetFuture()
  expect(history.canRedo).toBe(false)
  expect(history.redo()).toBeNull()
})
