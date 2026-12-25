import { migrate } from './migrate'
import type { SaveV2 } from './migrate'
import { SLOTS } from './save'
import type { KeyValue, SaveStore, Slot } from './save'

/** Sem 0, O, 1, I e L, que se confundem ao copiar à mão. */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const KEY = 'evolve.nuvem'
const EVERY = 30_000
const PATIENCE = 10_000

export type CloudState = 'desligada' | 'em-dia' | 'enviando' | 'sem-rede' | 'versao'
export interface Conflict {
  slot: Slot
  local: SaveV2
  cloud: SaveV2
  choose(side: 'aparelho' | 'nuvem'): Promise<void>
}
interface Remote {
  slot: Slot
  rev: number
  data: unknown
}
/** O que o aparelho lembra da nuvem: a revisão que conhece de cada espaço, o que falta enviar e as datas do que já tentou. */
interface Memory {
  code: string
  revs: Partial<Record<Slot, number>>
  dirty: Slot[]
  sent: Partial<Record<Slot, number[]>>
}

const grouped = (code: string) => code.replace(/(.{4})(?=.)/g, '$1-')

export function newCode(): string {
  let code = ''
  // Descarta o fim da faixa para todas as letras terem a mesma chance.
  while (code.length < 12)
    for (const byte of crypto.getRandomValues(new Uint8Array(24)))
      if (byte < 248 && code.length < 12) code += ALPHABET[byte % ALPHABET.length]
  return grouped(code)
}

/** Aceita o código digitado de qualquer jeito, ou devolve null. */
export function readCode(text: string): string | null {
  const code = text.toUpperCase().replace(/[\s-]/g, '')
  return code.length === 12 && [...code].every((c) => ALPHABET.includes(c)) ? grouped(code) : null
}

const same = (a: SaveV2, b: SaveV2) => JSON.stringify(a) === JSON.stringify(b)

interface Options {
  kv: KeyValue
  local: SaveStore
  url: string
  fetch: (url: string, init: RequestInit) => Promise<Response>
  now: () => number
}

/** Envolve o salvamento do aparelho, que continua sendo a fonte principal. */
export function createCloud({ kv, local, url, fetch, now }: Options) {
  let memory: Memory | null = null
  let state: CloudState = 'desligada'
  let lastSent = -Infinity
  /** Espaços à espera de uma escolha, ou escritos por um jogo mais novo: não se mexe neles. */
  const held = new Map<Slot, { rev: number; cloud: SaveV2 | null }>()
  /** Espaço aberto agora: trocar por baixo faria o próximo salvamento apagar o que chegou. */
  let open: Slot | null = null
  let queue: Promise<unknown> = Promise.resolve()
  const inOrder = <T>(job: () => Promise<T>): Promise<T> => {
    const result = queue.then(job)
    queue = result.catch(() => {})
    return result
  }

  const remember = () => (memory ? kv.set(KEY, JSON.stringify(memory)) : kv.remove(KEY)).catch(() => {})
  const ask = (code: string, method: string, path = '', body?: unknown) =>
    fetch(`${url}/v1/saves${path}`, {
      method,
      headers: { Authorization: `Bearer ${code.replaceAll('-', '')}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      // Termina o envio mesmo que a página feche.
      keepalive: method === 'PUT',
      signal: AbortSignal.timeout(PATIENCE),
    })
  async function list(code: string): Promise<Remote[]> {
    const res = await ask(code, 'GET')
    if (!res.ok) throw new Error(`nuvem: ${res.status}`)
    return ((await res.json()) as { saves: Remote[] }).saves
  }
  const mine = async (slot: Slot): Promise<SaveV2 | null> => {
    const loaded = await local.load(slot)
    return 'data' in loaded ? loaded.data : null
  }
  const clean = (m: Memory, slot: Slot) => (m.dirty = m.dirty.filter((s) => s !== slot))

  /** A nuvem tem algo que este aparelho não conhece. */
  async function receive(m: Memory, { slot, rev, data }: Remote) {
    let cloud: SaveV2
    try {
      cloud = migrate(data)
    } catch {
      held.set(slot, { rev, cloud: null })
      state = 'versao'
      return
    }
    // É um envio deste aparelho cuja resposta se perdeu.
    if (!held.has(slot) && m.sent[slot]?.includes(cloud.savedAt)) {
      m.revs[slot] = rev
      if (same((await mine(slot)) ?? cloud, cloud)) clean(m, slot)
      else if (!m.dirty.includes(slot)) m.dirty.push(slot)
      return
    }
    const loaded = await local.load(slot)
    // Um jogo ilegível no aparelho não é vazio: fica como está.
    if (loaded.status === 'ilegivel') return
    const here = 'data' in loaded ? loaded.data : null
    if (!here || (!m.dirty.includes(slot) && slot !== open) || same(here, cloud)) {
      if (!here || !same(here, cloud)) await local.save(slot, cloud)
      // Abriram o jogo durante a gravação: podem ter carregado o antigo.
      if (slot === open && here && !same(here, cloud)) return void held.set(slot, { rev, cloud })
      m.revs[slot] = rev
      held.delete(slot)
      clean(m, slot)
      return
    }
    held.set(slot, { rev, cloud })
  }

  /** As escolhas à espera, com o que cada lado tem agora. */
  async function questions(m: Memory): Promise<Conflict[]> {
    if (![...held.values()].some((h) => h.cloud)) return []
    // Sem resposta, vale o último que se viu.
    await list(m.code).then((remote) => sync(m, remote.filter((r) => held.get(r.slot)?.cloud))).catch(() => {})
    const found: Conflict[] = []
    for (const [slot, { rev, cloud }] of held) {
      const here = await mine(slot)
      if (!cloud || !here) continue
      found.push({
        slot,
        local: here,
        cloud,
        choose: (side) =>
          inOrder(async () => {
            // Mudou de código ou abriu este jogo enquanto a escolha esperava: pergunta de novo depois.
            if (memory !== m || open === slot || !held.has(slot)) return
            // Primeiro grava no aparelho: se falhar, a nuvem continua valendo.
            if (side === 'nuvem') {
              await local.save(slot, cloud)
              clean(m, slot)
            } else if (!m.dirty.includes(slot)) m.dirty.push(slot)
            m.revs[slot] = rev
            held.delete(slot)
            await remember()
            // A escolha já está guardada: o envio não prende a tela.
            void inOrder(() => send(m))
          }),
      })
    }
    return found
  }

  async function send(m: Memory) {
    const waiting = m.dirty.filter((slot) => !held.has(slot))
    if (!waiting.length) return
    lastSent = now()
    if (state !== 'versao') state = 'enviando'
    try {
      for (const slot of waiting) {
        const data = await mine(slot)
        if (!data) {
          clean(m, slot)
          continue
        }
        m.sent[slot] = [...(m.sent[slot] ?? []).slice(-7), data.savedAt]
        await remember()
        let res = await ask(m.code, 'PUT', `/${slot}`, { baseRev: m.revs[slot] ?? 0, data })
        let answer = (await res.json()) as Remote
        // Apagaram a nuvem em outro aparelho, ou o servidor já tinha um envio anterior daqui: segue de onde está.
        const own = (m.sent[slot] ?? []).includes(Number((answer.data as SaveV2 | null)?.savedAt))
        if (res.status === 409 && (answer.rev === 0 || own)) {
          res = await ask(m.code, 'PUT', `/${slot}`, { baseRev: answer.rev, data })
          answer = (await res.json()) as Remote
        }
        if (res.status === 409) await receive(m, answer)
        else if (res.ok) {
          m.revs[slot] = answer.rev
          m.sent[slot] = [data.savedAt]
          // Só sai da lista agora que o servidor confirmou, e se nada mudou enquanto isso.
          if (same((await mine(slot)) ?? data, data)) clean(m, slot)
        } else throw new Error(`nuvem: ${res.status}`)
      }
      if (state === 'enviando') state = 'em-dia'
    } catch {
      state = 'sem-rede'
    }
    await remember()
  }

  async function sync(m: Memory, remote: Remote[]) {
    for (const r of remote) if (r.rev !== (m.revs[r.slot] ?? 0)) await receive(m, r)
    await remember()
  }

  async function renew(m: Memory) {
    if (state !== 'versao') state = 'em-dia'
    try {
      await sync(m, await list(m.code))
      await send(m)
    } catch {
      state = 'sem-rede'
    }
  }

  return {
    load: (slot: Slot) => local.load(slot),
    async save(slot: Slot, data: SaveV2) {
      await local.save(slot, data)
      if (!memory || memory.dirty.includes(slot)) return
      memory.dirty.push(slot)
      await remember()
    },
    remove: (slot: Slot) => local.remove(slot),

    code: () => memory?.code ?? null,
    state: () => state,
    /** O que a pessoa precisa decidir antes de jogar. */
    pending: () => inOrder(async () => (memory ? questions(memory) : [])),
    playing: (slot: Slot | null) => void (open = slot),

    /** Ao abrir o jogo: envia o que ficou para trás e traz o que mudou em outro aparelho. */
    open: () =>
      inOrder(async () => {
        try {
          const saved = JSON.parse((await kv.get(KEY)) ?? 'null') as Memory | null
          const code = saved && readCode(saved.code)
          if (!saved || !code) return
          memory = { code, revs: saved.revs ?? {}, dirty: (saved.dirty ?? []).filter((s) => SLOTS.includes(s)), sent: saved.sent ?? {} }
        } catch {
          return
        }
        await renew(memory)
      }),
    /** Procura de novo o que mudou em outro aparelho. */
    refresh: () => inOrder(async () => memory && renew(memory)),

    /** Envia já, por exemplo ao sair do jogo. */
    flush: () => inOrder(async () => memory && send(memory)),
    /** Chamada de tempos em tempos: envia se já passou o intervalo. */
    tick: () => inOrder(async () => memory && now() - lastSent >= EVERY && send(memory)),

    create: () =>
      inOrder(async () => {
        const m: Memory = { code: newCode(), revs: {}, dirty: [], sent: {} }
        for (const slot of SLOTS) if (await mine(slot).catch(() => null)) m.dirty.push(slot)
        memory = m
        held.clear()
        state = 'em-dia'
        await remember()
        await send(m)
        return m.code
      }),

    join: (code: string) =>
      inOrder(async (): Promise<'ok' | 'desconhecido' | 'sem-rede'> => {
        let remote: Remote[]
        try {
          remote = await list(code)
        } catch {
          return 'sem-rede'
        }
        if (!remote.length) return 'desconhecido'
        const m: Memory = { code, revs: {}, dirty: [], sent: {} }
        for (const slot of SLOTS) if (await mine(slot).catch(() => null)) m.dirty.push(slot)
        memory = m
        held.clear()
        state = 'em-dia'
        await sync(m, remote)
        await send(m)
        return 'ok'
      }),

    /** Desliga a nuvem neste aparelho. Os jogos ficam nos dois lugares. */
    forget: () =>
      inOrder(async () => {
        memory = null
        held.clear()
        state = 'desligada'
        await remember()
      }),

    /** Apaga a cópia da nuvem. Devolve se deu certo. */
    erase: () =>
      inOrder(async () => {
        if (!memory) return true
        try {
          if (!(await ask(memory.code, 'DELETE')).ok) return false
        } catch {
          return false
        }
        memory = null
        held.clear()
        state = 'desligada'
        await remember()
        return true
      }),
  }
}
export type Cloud = ReturnType<typeof createCloud>
