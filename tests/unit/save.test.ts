import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, test } from 'vitest'
import { BALANCE } from '../../src/content/balance'
import { GOTA } from '../../src/content/maps/gota'
import { STARTER_BODY } from '../../src/core/body'
import { newPlayer } from '../../src/core/items'
import type { Item, PlacedPart } from '../../src/core/types'
import { createWorld } from '../../src/core/world'
import { migrate } from '../../src/platform/migrate'
import type { SaveV2 } from '../../src/platform/migrate'
import { createSaveStore, SaveError } from '../../src/platform/save'

const sample = (growth = 30, level = 2): SaveV2 => ({
  version: 2,
  savedAt: 1_700_000_000_000,
  player: { ...newPlayer(), growth, level, dnaEarned: 28 },
  cysts: [],
  bosses: [],
  hints: [],
  visited: ['gota'],
  at: { map: 'gota', nest: 'n1' },
  finished: false,
})

let data: Map<string, string>
let broken: boolean
const kv = {
  get: async (k: string) => data.get(k) ?? null,
  set: async (k: string, v: string) => {
    if (broken) throw new Error('QuotaExceededError')
    data.set(k, v)
  },
  remove: async (k: string) => void data.delete(k),
}
const store = createSaveStore(kv)
beforeEach(() => {
  data = new Map()
  broken = false
})

test('devolve o que foi salvo, sem misturar espaços', async () => {
  await store.save(1, sample())
  expect(await store.load(1)).toEqual({ status: 'ok', data: sample() })
  expect(await store.load(2)).toEqual({ status: 'vazio' })
})

test('principal cortado no meio recupera a cópia anterior', async () => {
  await store.save(1, sample(30))
  await store.save(1, sample(40))
  data.set('evolve.save.1', data.get('evolve.save.1')!.slice(0, 50))
  expect(await store.load(1)).toEqual({ status: 'recuperado', data: sample(30) })
})

test('principal sumiu mas a cópia existe: recupera', async () => {
  await store.save(1, sample(30))
  await store.save(1, sample(40))
  data.delete('evolve.save.1')
  expect(await store.load(1)).toEqual({ status: 'recuperado', data: sample(30) })
})

test('os dois ilegíveis: avisa e não apaga nada', async () => {
  data.set('evolve.save.1', '{lixo')
  data.set('evolve.save.1.bak', 'mais lixo')
  expect(await store.load(1)).toEqual({ status: 'ilegivel' })
  expect([...data.values()]).toEqual(['{lixo', 'mais lixo'])
})

test('salvamento de versão mais nova não é entendido nem apagado', async () => {
  const future = JSON.stringify({ ...sample(), version: 99 })
  data.set('evolve.save.1', future)
  expect(await store.load(1)).toEqual({ status: 'ilegivel' })
  expect(data.get('evolve.save.1')).toBe(future)
})

test('um principal ilegível nunca substitui a cópia boa', async () => {
  await store.save(1, sample(30))
  await store.save(1, sample(40))
  data.set('evolve.save.1', '{lixo')
  await store.save(1, sample(50))
  data.set('evolve.save.1', '{lixo')
  expect(await store.load(1)).toEqual({ status: 'recuperado', data: sample(30) })
})

test('falha ao gravar vira SaveError e preserva o anterior', async () => {
  await store.save(1, sample(30))
  broken = true
  await expect(store.save(1, sample(40))).rejects.toBeInstanceOf(SaveError)
  expect(await store.load(1)).toEqual({ status: 'ok', data: sample(30) })
})

test('dois salvamentos seguidos terminam na ordem pedida', async () => {
  await Promise.all([store.save(1, sample(30)), store.save(1, sample(40)), store.save(1, sample(50))])
  expect(await store.load(1)).toEqual({ status: 'ok', data: sample(50) })
})

test('apagar remove o jogo e a cópia', async () => {
  await store.save(1, sample(30))
  await store.save(1, sample(40))
  await store.remove(1)
  expect(await store.load(1)).toEqual({ status: 'vazio' })
})

test.each([
  ['crescimento negativo', { ...sample(-1, 1) }],
  ['crescimento inválido', { ...sample(NaN, 1) }],
  ['nível quebrado', { ...sample(30, 2.5) }],
  ['nível fora da faixa', { ...sample(30, 11) }],
  ['sem jogador', { version: 1 }],
  ['nulo', null],
  ['ninho faltando', { ...sample(), at: { map: 'gota' } }],
  ['corpo sem peças', { ...sample(), player: { ...sample().player, body: {} } }],
])('recusa: %s', (_, raw) => {
  expect(() => migrate(raw)).toThrow()
})

test('mudança de equilíbrio não invalida o jogo nem tira nível de ninguém', () => {
  expect(migrate(sample(30, 5)).player.level).toBe(5)
  expect(migrate(sample(320, 2)).player.level).toBe(4)
})

test('gravar por cima de algo ilegível guarda o original à parte', async () => {
  const future = JSON.stringify({ ...sample(), version: 99 })
  data.set('evolve.save.1', future)
  await store.save(1, sample(30))
  expect(await store.load(1)).toEqual({ status: 'ok', data: sample(30) })
  expect(data.get('evolve.save.1.old')).toBe(future)
})

describe('jogo da etapa 1', () => {
  const text = readFileSync('tests/fixtures/save-v1.json', 'utf8')
  const old = JSON.parse(text)

  test('abre igual, com as peças que agora se encontram já como itens da pessoa', () => {
    const now = migrate(old)
    expect(now.version).toBe(2)
    expect(now.player).toMatchObject({ level: 5, growth: old.player.growth, dnaEarned: old.player.dnaEarned })
    expect(now.player.items.map((i) => [i.part, i.tier])).toEqual([['tromba', 'comum'], ['nadadeira', 'comum']])
    const byPart = Object.fromEntries(now.player.body.parts.map((p) => [p.part, p.item]))
    expect(byPart).toEqual({
      tromba: now.player.items[0]!.uid,
      nadadeira: now.player.items[1]!.uid,
      olho: null,
      cauda: null,
    })
    const shape = now.player.body.parts.map(({ item: _, ...rest }) => rest)
    expect({ ...now.player.body, parts: shape }).toEqual(old.player.body)
    expect(now.hints).toEqual(['fim-etapa-1'])
  })

  test('converter de novo não muda nada', () => {
    const now = migrate(old)
    expect(migrate(JSON.parse(JSON.stringify(now)))).toEqual(now)
  })

  test('abre e grava pelo armazenamento, sem marcar como ilegível', async () => {
    data.set('evolve.save.1', text)
    const loaded = await store.load(1)
    expect(loaded.status).toBe('ok')
    if ('data' in loaded) await store.save(1, loaded.data)
    expect(data.get('evolve.save.1.old')).toBeUndefined()
    expect(data.get('evolve.save.1.bak')).toBe(text)
  })
})

describe('corpo ou itens malformados', () => {
  const item = (uid: number): Item => ({ uid, part: 'nadadeira', tier: 'comum', bonuses: [], favorite: false, keep: false })
  const fin = (uid: number, at: number | null): PlacedPart => ({
    uid, part: 'nadadeira', at: { on: 'edge', angle: 1 }, rot: 0, scale: 1, item: at,
  })
  const body = (change: object) => ({ ...sample().player, body: { ...STARTER_BODY, ...change } })
  const mouth = STARTER_BODY.parts[0]!
  const cases: [string, object][] = [
    ['peça vazia', body({ parts: [{}] })],
    ['peça desconhecida', body({ parts: [mouth, { ...mouth, uid: 9, part: 'asa' }] })],
    ['escala inválida', body({ parts: [{ ...mouth, scale: NaN }] })],
    ['giro enorme', body({ parts: [{ ...mouth, rot: 9 }] })],
    ['lugar sem ângulo', body({ parts: [{ ...mouth, at: { on: 'edge' } }] })],
    ['comprimento fora da faixa', body({ length: 9 })],
    ['cor que não é cor', body({ color1: 'vermelho' })],
    ['padrão desconhecido', body({ pattern: 'xadrez' })],
    ['uid repetido', body({ parts: [mouth, mouth] })],
    ['nenhuma boca', body({ parts: STARTER_BODY.parts.slice(1) })],
    ['item que não existe', body({ parts: [mouth, fin(8, 77)] })],
    ['item de outra peça', { ...body({ parts: [{ ...mouth, item: 5 }] }), items: [item(5)] }],
    ['mesmo item em duas peças', { ...body({ parts: [mouth, fin(8, 5), fin(9, 5)] }), items: [item(5)] }],
    ['peça encontrada sem item', body({ parts: [mouth, fin(8, null)] })],
    ['dois itens com o mesmo uid', { ...sample().player, items: [item(5), item(5)] }],
    ['tipo de item desconhecido', { ...sample().player, items: [{ ...item(5), tier: 'divino' }] }],
    ['árvore que não é lista', { ...sample().player, tree: 'x' }],
  ]
  test.each(cases)('recusa: %s', (_, player) => {
    expect(() => migrate({ ...sample(), player })).toThrow()
  })

  test('usa a cópia anterior quando o principal tem corpo quebrado', async () => {
    data.set('evolve.save.1', JSON.stringify({ ...sample(), player: body({ parts: [{}] }) }))
    data.set('evolve.save.1.bak', JSON.stringify(sample(40)))
    expect(await store.load(1)).toEqual({ status: 'recuperado', data: sample(40) })
  })
})

test('jogo novo começa com filtro, olhos e cauda, sem itens', () => {
  const p = newPlayer()
  expect(p.body.parts.map((x) => x.part)).toEqual(['filtro', 'olho', 'cauda'])
  expect(p).toMatchObject({ items: [], tree: [], growth: 0, level: 1, dnaEarned: 0, dryStreak: 0 })
})

test('árvore com nós estranhos abre com o que vale, sem perder DNA', () => {
  const save = sample(300, 3)
  const opened = migrate({ ...save, player: { ...save.player, dnaEarned: 300, tree: ['nao-existe', 't-c1', 't-a3', 'm-x2'] } })
  expect(opened.player).toMatchObject({ tree: ['t-c1'], dnaEarned: 300, growth: 300 })
})

test('jogo da etapa 3 abre com tudo, e as bolhas e o chefe novos esperam por ele', () => {
  const old = { ...sample(600, 5), cysts: ['estreito', 'fartura-1'] }
  const now = migrate(JSON.parse(JSON.stringify({ ...old, player: { ...old.player, dnaEarned: 600 } })))
  expect(now.player).toMatchObject({ dnaEarned: 600, level: 5, growth: 600 })
  const w = createWorld(GOTA, now.player, 1, now.at.nest, now.cysts, now.bosses)
  expect(w.boss?.id).toBe('bolhao')
  expect(w.cysts.filter((c) => c.open).map((c) => c.id)).toEqual(['estreito', 'fartura-1'])
  expect(createWorld(GOTA, now.player, 1, 'n1', [], ['bolhao']).boss).toBeNull()
})

test('quem venceu o Bolhão antes de a Poça existir recebe os níveis do que já comeu depois dele', () => {
  const veteran = (growth: number) => migrate({ ...sample(growth, 6), bosses: ['bolhao'] }).player.level
  expect(veteran(540)).toBe(6)
  expect(veteran(BALANCE.levelThresholds[5]!)).toBe(7)
  // Sem o Bolhão, o que passou do limite da Gota não vira salto.
  expect(migrate(sample(800, 5)).player.level).toBe(5)
})
