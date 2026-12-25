import { beforeEach, expect, test, vi } from 'vitest'
import worker from '../../server/worker'
import type { Env } from '../../server/worker'
import { memoryD1 } from '../helpers/d1'

const SITE = 'https://evolve.exemplo.workers.dev'
const CODE = '7K2MPX49QH3T'
const save = (level: number) => ({ version: 2, player: { level } })

let d1: ReturnType<typeof memoryD1>
let env: Env
beforeEach(() => {
  // A primeira revisão é a hora do servidor.
  vi.spyOn(Date, 'now').mockReturnValue(1)
  d1 = memoryD1()
  env = { DB: d1.db, LIMIT: { limit: async () => ({ success: true }) }, ASSETS: { fetch: async () => new Response('site') } }
})

const call = (method: string, path: string, { body, code = CODE, headers = {} }: { body?: unknown; code?: string | null; headers?: Record<string, string> } = {}) =>
  worker.fetch(
    new Request(SITE + path, {
      method,
      headers: { ...(code ? { Authorization: `Bearer ${code}` } : {}), ...headers },
      ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    }),
    env,
  )
const put = (slot: number, baseRev: number, level: number, extra = {}) => call('PUT', `/v1/saves/${slot}`, { body: { baseRev, data: save(level) }, ...extra })
const list = async (code = CODE) => ((await (await call('GET', '/v1/saves', { code })).json()) as { saves: unknown[] }).saves

test('grava, devolve e sobe a revisão', async () => {
  expect(await (await put(1, 0, 3)).json()).toEqual({ rev: 1 })
  expect(await (await put(1, 1, 4)).json()).toEqual({ rev: 2 })
  expect(await list()).toEqual([{ slot: 1, rev: 2, data: save(4), updatedAt: expect.any(Number) }])
})

test('revisão antiga responde 409 com o que está guardado, sem gravar por cima', async () => {
  await put(1, 0, 3)
  await put(1, 1, 4)
  for (const base of [0, 1, 9]) {
    const late = await put(1, base, 9)
    expect(late.status).toBe(409)
    expect(await late.json()).toEqual({ slot: 1, rev: 2, data: save(4), updatedAt: expect.any(Number) })
  }
  expect(await list()).toMatchObject([{ rev: 2, data: save(4) }])
})

test('revisão maior que zero num espaço vazio recomeça do zero', async () => {
  // A pessoa apagou a nuvem em outro aparelho.
  const res = await put(2, 5, 3)
  expect(res.status).toBe(409)
  expect(await res.json()).toEqual({ slot: 2, rev: 0, data: null, updatedAt: 0 })
})

test('um código não vê nem apaga o de outro, e o banco não guarda o código', async () => {
  await put(1, 0, 3)
  expect(await list('AAAABBBBCCCC')).toEqual([])
  expect((await call('DELETE', '/v1/saves', { code: 'AAAABBBBCCCC' })).status).toBe(204)
  expect(await list()).toHaveLength(1)
  expect(JSON.stringify(d1.rows())).not.toContain(CODE)
})

test('apagar tira os três espaços', async () => {
  for (const slot of [1, 2, 3]) await put(slot, 0, slot)
  expect((await call('DELETE', '/v1/saves')).status).toBe(204)
  expect(await list()).toEqual([])
})

test('sem código, ou com código malformado, responde 401', async () => {
  for (const code of [null, 'curto', '7K2M-PX49-QH3T', '0O1IL0O1IL0O', `${CODE}A`]) expect((await call('GET', '/v1/saves', { code })).status).toBe(401)
})

test('recusa espaço que não existe, texto que não é salvamento e o que passa de 32 KB', async () => {
  expect((await put(4, 0, 1)).status).toBe(404)
  expect((await call('PUT', '/v1/saves/1', { body: '{lixo' })).status).toBe(400)
  for (const body of [null, [], { baseRev: 0 }, { baseRev: -1, data: save(1) }, { baseRev: 0.5, data: save(1) }, { baseRev: 0, data: 'x' }, { baseRev: 0, data: { version: 2 } }])
    expect((await call('PUT', '/v1/saves/1', { body })).status).toBe(400)
  const huge = { baseRev: 0, data: { ...save(1), lixo: 'é'.repeat(17_000) } }
  expect((await call('PUT', '/v1/saves/1', { body: huge })).status).toBe(413)
  expect(d1.rows()).toEqual([])
})

test('só o site e o app têm acesso', async () => {
  const from = (Origin: string, method = 'GET') => call(method, '/v1/saves', { headers: { Origin } })
  for (const origin of [SITE, 'https://localhost']) {
    const res = await from(origin)
    expect(res.status).toBe(200)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(origin)
  }
  expect((await from('https://outro.exemplo')).status).toBe(403)
  const ask = await call('OPTIONS', '/v1/saves/1', { code: null, headers: { Origin: 'https://localhost' } })
  expect(ask.status).toBe(204)
  expect(ask.headers.get('Access-Control-Allow-Methods')).toContain('PUT')
  expect(ask.headers.get('Access-Control-Allow-Headers')).toContain('Authorization')
})

test('tentativas demais da mesma origem respondem 429, sem tocar no banco', async () => {
  const limit = vi.fn(async (_: { key: string }) => ({ success: false }))
  env.LIMIT = { limit }
  const res = await put(1, 0, 3, { headers: { 'CF-Connecting-IP': '203.0.113.9', Origin: 'https://localhost' } })
  expect(res.status).toBe(429)
  // Sem este cabeçalho, o app veria "sem internet" em vez do motivo.
  expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://localhost')
  expect(limit).toHaveBeenCalledWith({ key: '203.0.113.9' })
  expect(d1.rows()).toEqual([])
})

test('fora de /v1, entrega o site', async () => {
  expect(await (await call('GET', '/')).text()).toBe('site')
  expect((await call('GET', '/v1/outra')).status).toBe(404)
  expect((await call('POST', '/v1/saves')).status).toBe(405)
})
