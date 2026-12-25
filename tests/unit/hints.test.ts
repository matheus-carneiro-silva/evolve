import { expect, test } from 'vitest'
import { GOTA } from '../../src/content/maps/gota'
import { STARTER_BODY } from '../../src/core/body'
import { setBuild } from '../../src/core/world'
import type { Item } from '../../src/core/types'
import { nextHint } from '../../src/ui/hints'
import { put } from '../helpers/creatures'
import { newWorld } from '../helpers/world'

const jet: Item = { uid: 1, part: 'jato', tier: 'comum', bonuses: [], favorite: false, keep: false }
const world = (items: Item[] = []) => {
  const w = newWorld({ items }, GOTA)
  w.inNest = null
  return w
}

test('nadar e comer vêm primeiro, uma de cada vez e uma vez só', () => {
  const w = world()
  expect(nextHint(w, [])).toBe('nadar')
  expect(nextHint(w, ['nadar'])).toBe('comer')
  expect(nextHint(w, ['nadar', 'comer'])).toBeNull()
})

test('quem já cresceu não precisa das duas primeiras', () => {
  const w = world()
  w.state.growth = 60
  expect(nextHint(w, [])).toBeNull()
})

test('o cisto fechado explica como abrir; aberto, não', () => {
  const w = world()
  w.player.pos = { x: -45, y: 0 }
  expect(nextHint(w, [])).toBe('cisto')
  w.cysts[0]!.open = true
  expect(nextHint(w, ['nadar', 'comer'])).toBeNull()
})

test('com peça guardada, ensina a chamar um par, em qualquer lugar', () => {
  expect(nextHint(world([jet]), [])).toBe('par')
  expect(nextHint(world([jet]), ['par', 'nadar', 'comer'])).toBeNull()
  expect(nextHint(world(), ['nadar', 'comer'])).toBeNull()
})

test('com o jato no corpo, ensina a usar', () => {
  const w = world([jet])
  const parts = [...STARTER_BODY.parts, { uid: 9, part: 'jato' as const, at: { on: 'edge' as const, angle: 2 }, rot: 0, scale: 1, item: 1 }]
  setBuild(w, { body: { ...STARTER_BODY, parts } })
  expect(nextHint(w, [])).toBe('jato')
})

test('engolido, nenhuma dica', () => {
  const w = world()
  w.player.alive = false
  expect(nextHint(w, [])).toBeNull()
})

test('com DNA para a primeira passiva, ensina a abrir a árvore', () => {
  const w = world()
  w.state.dnaEarned = 10
  expect(nextHint(w, ['nadar', 'comer'])).toBeNull()
  w.state.dnaEarned = 11
  expect(nextHint(w, ['nadar', 'comer'])).toBe('arvore')
  expect(nextHint(w, ['nadar', 'comer', 'arvore'])).toBeNull()
  w.state.tree = ['m-c1']
  w.state.dnaEarned = 500
  expect(nextHint(w, ['nadar', 'comer'])).toBeNull()
})

test('ferido, explica como a vida volta', () => {
  const w = world()
  w.player.hp = 45
  expect(nextHint(w, ['nadar', 'comer'])).toBe('vida')
  expect(nextHint(w, ['nadar', 'comer', 'vida'])).toBeNull()
})

test('perto do chefe, avisa quem não tem com o que ferir e ensina a hora certa a quem tem', () => {
  const w = world()
  w.state.growth = 600
  w.player.pos = { x: 110, y: 8 }
  const seen = ['nadar', 'comer', 'cisto']
  expect(nextHint(w, seen)).toBe('desarmado')
  const parts = [...STARTER_BODY.parts, { uid: 9, part: 'espinho' as const, at: { on: 'edge' as const, angle: 0 }, rot: 0, scale: 1, item: null }]
  setBuild(w, { body: { ...STARTER_BODY, parts } })
  expect(nextHint(w, seen)).toBe('chefe')
})

test('com arma e um rival por perto, ensina a lutar', () => {
  const w = world()
  w.player.pos = { x: 20, y: -5 }
  const parts = [...STARTER_BODY.parts, { uid: 9, part: 'espinho' as const, at: { on: 'edge' as const, angle: 0 }, rot: 0, scale: 1, item: null }]
  setBuild(w, { body: { ...STARTER_BODY, parts } })
  put(w, 'espeto', { x: 24, y: -5 }, 0.5)
  expect(nextHint(w, ['nadar', 'comer'])).toBe('lutar')
})
