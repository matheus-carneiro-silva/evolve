import { beforeEach, expect, test } from 'vitest'
import { STARTER_BODY } from '../../src/core/body'
import { migrate } from '../../src/platform/migrate'
import type { SaveV1 } from '../../src/platform/migrate'
import { createSaveStore, SaveError } from '../../src/platform/save'

const sample = (growth = 30, level = 2): SaveV1 => ({
  version: 1,
  savedAt: 1_700_000_000_000,
  player: { body: STARTER_BODY, growth, level, dnaEarned: 28 },
  unlocked: [],
  capsules: [],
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
  expect(migrate(sample(110, 2)).player.level).toBe(4)
})

test('gravar por cima de algo ilegível guarda o original à parte', async () => {
  const future = JSON.stringify({ ...sample(), version: 99 })
  data.set('evolve.save.1', future)
  await store.save(1, sample(30))
  expect(await store.load(1)).toEqual({ status: 'ok', data: sample(30) })
  expect(data.get('evolve.save.1.old')).toBe(future)
})
