import { beforeEach, expect, test, vi } from 'vitest'
import worker from '../../server/worker'
import { newPlayer } from '../../src/core/items'
import { createCloud, newCode, readCode } from '../../src/platform/cloud'
import type { Conflict } from '../../src/platform/cloud'
import type { SaveV2 } from '../../src/platform/migrate'
import { createSaveStore } from '../../src/platform/save'
import type { KeyValue } from '../../src/platform/save'
import { memoryD1 } from '../helpers/d1'

const URL_ = 'https://evolve.exemplo.workers.dev'
const sample = (growth: number): SaveV2 => ({
  version: 2,
  savedAt: 1_700_000_000_000 + growth,
  player: { ...newPlayer(), growth },
  cysts: [],
  bosses: [],
  hints: [],
  visited: ['gota'],
  at: { map: 'gota', nest: 'n1' },
  finished: false,
})
const growth = (r: { status: string; data?: SaveV2 }) => r.data?.player.growth ?? r.status

let server: (input: string, init: RequestInit) => Promise<Response>
let online: boolean
let now: number
let calls: string[]
beforeEach(() => {
  const env = { DB: memoryD1().db, LIMIT: { limit: async () => ({ success: true }) }, ASSETS: { fetch: async () => new Response() } }
  online = true
  now = 0
  calls = []
  server = async (input, init) => {
    if (!online) throw new TypeError('Failed to fetch')
    calls.push(init.method!)
    return worker.fetch(new Request(input, init), env)
  }
})

/** Um aparelho, com o seu próprio armazenamento. */
function device(data = new Map<string, string>()) {
  const kv: KeyValue = {
    get: async (k) => data.get(k) ?? null,
    set: async (k, v) => void data.set(k, v),
    remove: async (k) => void data.delete(k),
  }
  const local = createSaveStore(kv)
  const conflicts: Conflict[] = []
  const cloud = createCloud({ kv, local, url: URL_, fetch: (i, o) => server(i, o), now: () => now, onConflict: (c) => conflicts.push(c) })
  return { cloud, local, conflicts, data }
}

test('código tem 12 caracteres sem ambíguos e se lê com ou sem traços', () => {
  for (let i = 0; i < 50; i++) expect(newCode()).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/)
  expect(newCode()).not.toBe(newCode())
  expect(readCode(' 7k2m px49-qh3t ')).toBe('7K2M-PX49-QH3T')
  for (const bad of ['', '7K2M', '7K2M-PX49-QH3', '0O1I-PX49-QH3T', '7K2M-PX49-QH3T-A']) expect(readCode(bad)).toBeNull()
})

test('sem código, só guarda no aparelho', async () => {
  const a = device()
  await a.cloud.save(1, sample(10))
  await a.cloud.flush()
  expect(calls).toEqual([])
  expect(growth(await a.cloud.load(1))).toBe(10)
})

test('criar o código envia o que já existe, e outro aparelho recebe', async () => {
  const a = device()
  await a.cloud.save(1, sample(10))
  await a.cloud.save(3, sample(30))
  const code = await a.cloud.create()
  const b = device()
  expect(await b.cloud.join(code)).toBe('ok')
  expect(growth(await b.cloud.load(1))).toBe(10)
  expect(growth(await b.cloud.load(2))).toBe('vazio')
  expect(growth(await b.cloud.load(3))).toBe(30)
  expect(b.conflicts).toEqual([])
})

test('envia no máximo uma vez a cada 30 s, e na hora ao sair', async () => {
  const a = device()
  await a.cloud.create()
  calls = []
  now = 31_000
  await a.cloud.save(1, sample(1))
  await a.cloud.tick()
  await a.cloud.save(1, sample(2))
  now = 45_000
  await a.cloud.tick()
  expect(calls).toEqual(['PUT'])
  now = 61_500
  await a.cloud.tick()
  expect(calls).toEqual(['PUT', 'PUT'])
  await a.cloud.save(1, sample(3))
  await a.cloud.flush()
  expect(calls).toHaveLength(3)
  await a.cloud.flush()
  expect(calls).toHaveLength(3)
})

test('sem internet, o jogo segue e o envio acontece depois, mesmo reabrindo', async () => {
  const a = device()
  const code = await a.cloud.create()
  online = false
  await a.cloud.save(1, sample(50))
  await a.cloud.flush()
  expect(a.cloud.state()).toBe('sem-rede')
  online = true
  const again = device(a.data)
  await again.cloud.open()
  expect(again.cloud.state()).toBe('em-dia')
  const b = device()
  await b.cloud.join(code)
  expect(growth(await b.cloud.load(1))).toBe(50)
})

test('ao abrir, traz o que outro aparelho salvou', async () => {
  const a = device()
  await a.cloud.save(1, sample(10))
  const b = device()
  await b.cloud.join(await a.cloud.create())
  await b.cloud.save(1, sample(80))
  await b.cloud.flush()
  await a.cloud.open()
  expect(growth(await a.cloud.load(1))).toBe(80)
  expect(a.conflicts).toEqual([])
})

test('dois aparelhos mudaram: pergunta, e cada escolha vale dos dois lados', async () => {
  for (const choice of ['aparelho', 'nuvem'] as const) {
    const a = device()
    await a.cloud.save(1, sample(10))
    const code = await a.cloud.create()
    const b = device()
    await b.cloud.join(code)
    await b.cloud.save(1, sample(80))
    await b.cloud.flush()
    await a.cloud.save(1, sample(20))
    await a.cloud.flush()
    expect(a.conflicts).toHaveLength(1)
    expect(a.conflicts[0]).toMatchObject({ slot: 1, local: { player: { growth: 20 } }, cloud: { player: { growth: 80 } } })
    // Enquanto ninguém escolhe, nada muda em lugar nenhum.
    expect(growth(await a.cloud.load(1))).toBe(20)
    await a.cloud.flush()
    expect(a.conflicts).toHaveLength(1)
    await a.conflicts[0]!.choose(choice)
    const expected = choice === 'aparelho' ? 20 : 80
    expect(growth(await a.cloud.load(1))).toBe(expected)
    const c = device()
    await c.cloud.join(code)
    expect(growth(await c.cloud.load(1))).toBe(expected)
  }
})

test('entrar num código com jogos dos dois lados pergunta em vez de escolher', async () => {
  const a = device()
  await a.cloud.save(1, sample(10))
  const code = await a.cloud.create()
  const b = device()
  await b.cloud.save(1, sample(99))
  await b.cloud.save(2, sample(5))
  await b.cloud.join(code)
  expect(b.conflicts.map((c) => c.slot)).toEqual([1])
  expect(growth(await b.cloud.load(1))).toBe(99)
  const c = device()
  await c.cloud.join(code)
  expect(growth(await c.cloud.load(2))).toBe(5)
})

test('conteúdo igual dos dois lados não é conflito', async () => {
  const a = device()
  await a.cloud.save(1, sample(10))
  const code = await a.cloud.create()
  const b = device()
  await b.cloud.save(1, sample(10))
  await b.cloud.join(code)
  expect(b.conflicts).toEqual([])
})

test('código que não existe, ou sem internet, não liga a nuvem', async () => {
  const a = device()
  await a.cloud.save(1, sample(10))
  expect(await a.cloud.join('7K2M-PX49-QH3T')).toBe('desconhecido')
  online = false
  expect(await a.cloud.join('7K2M-PX49-QH3T')).toBe('sem-rede')
  expect(a.cloud.code()).toBeNull()
})

test('um salvamento que este jogo não entende não substitui o local', async () => {
  const a = device()
  await a.cloud.save(1, sample(10))
  const code = await a.cloud.create()
  await server(`${URL_}/v1/saves/1`, { method: 'PUT', headers: { Authorization: `Bearer ${code.replaceAll('-', '')}` }, body: JSON.stringify({ baseRev: 1, data: { version: 99, player: {} } }) })
  await a.cloud.open()
  expect(growth(await a.cloud.load(1))).toBe(10)
  expect(a.cloud.state()).toBe('versao')
  // E o jogo antigo também não grava por cima do novo.
  await a.cloud.save(1, sample(11))
  await a.cloud.flush()
  const res = await server(`${URL_}/v1/saves`, { method: 'GET', headers: { Authorization: `Bearer ${code.replaceAll('-', '')}` } })
  expect(await res.json()).toMatchObject({ saves: [{ rev: 2, data: { version: 99 } }] })
})

test('esquecer só desliga aqui; apagar tira da nuvem e mantém o aparelho', async () => {
  const a = device()
  await a.cloud.save(1, sample(10))
  const code = await a.cloud.create()
  const b = device()
  await b.cloud.join(code)
  await b.cloud.forget()
  expect(b.cloud.code()).toBeNull()
  expect(await a.cloud.erase()).toBe(true)
  expect(a.cloud.code()).toBeNull()
  expect(growth(await a.cloud.load(1))).toBe(10)
  expect(growth(await b.cloud.load(1))).toBe(10)
  expect(await device().cloud.join(code)).toBe('desconhecido')
})

test('nuvem apagada por outro aparelho: o próximo envio recria', async () => {
  const a = device()
  await a.cloud.save(1, sample(10))
  const code = await a.cloud.create()
  const b = device()
  await b.cloud.join(code)
  await a.cloud.erase()
  await b.cloud.save(1, sample(12))
  await b.cloud.flush()
  expect(b.conflicts).toEqual([])
  expect(b.cloud.state()).toBe('em-dia')
})

test('salvar durante um envio não se perde', async () => {
  const a = device()
  const code = await a.cloud.create()
  await a.cloud.save(1, sample(1))
  const sending = a.cloud.flush()
  await a.cloud.save(1, sample(2))
  await sending
  await a.cloud.flush()
  const b = device()
  await b.cloud.join(code)
  expect(growth(await b.cloud.load(1))).toBe(2)
})

test('falha ao gravar no aparelho continua sendo erro para quem chamou', async () => {
  const a = device()
  vi.spyOn(a.local, 'save').mockRejectedValue(new Error('cheio'))
  await expect(a.cloud.save(1, sample(1))).rejects.toThrow('cheio')
})

test('versão nova que chega com o jogo já aberto vira pergunta, e não some', async () => {
  const a = device()
  await a.cloud.save(1, sample(10))
  const code = await a.cloud.create()
  const b = device()
  await b.cloud.join(code)
  await b.cloud.save(1, sample(80))
  await b.cloud.flush()
  a.cloud.playing(1)
  await a.cloud.open()
  expect(growth(await a.cloud.load(1))).toBe(10)
  expect(a.conflicts).toHaveLength(1)
  await a.cloud.save(1, sample(11))
  await a.cloud.flush()
  await a.conflicts[0]!.choose('nuvem')
  expect(growth(await a.cloud.load(1))).toBe(80)
})
