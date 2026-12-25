import { migrate } from './migrate'
import type { SaveV1 } from './migrate'

export type Slot = 1 | 2 | 3
export const SLOTS: readonly Slot[] = [1, 2, 3]

/** Onde guardar texto: localStorage no navegador, Preferences no Android. */
export interface KeyValue {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

export type LoadResult =
  | { status: 'vazio' }
  | { status: 'ok'; data: SaveV1 }
  | { status: 'recuperado'; data: SaveV1 }
  | { status: 'ilegivel' }

export interface SaveStore {
  load(slot: Slot): Promise<LoadResult>
  save(slot: Slot, data: SaveV1): Promise<void>
  remove(slot: Slot): Promise<void>
}

export class SaveError extends Error {}

function parse(text: string | null): SaveV1 | null {
  if (text === null) return null
  try {
    return migrate(JSON.parse(text))
  } catch {
    return null
  }
}

export function createSaveStore(kv: KeyValue): SaveStore {
  const main = (slot: Slot) => `evolve.save.${slot}`
  const backup = (slot: Slot) => `${main(slot)}.bak`
  // Uma gravação por vez, para a última pedida ser a que fica.
  let queue: Promise<unknown> = Promise.resolve()
  const inOrder = <T>(job: () => Promise<T>): Promise<T> => {
    const result = queue.then(job)
    queue = result.catch(() => {})
    return result
  }

  return {
    async load(slot) {
      await queue
      const text = await kv.get(main(slot))
      const saved = parse(text)
      if (saved) return { status: 'ok', data: saved }
      const copyText = await kv.get(backup(slot))
      const copy = parse(copyText)
      if (copy) return { status: 'recuperado', data: copy }
      return text === null && copyText === null ? { status: 'vazio' } : { status: 'ilegivel' }
    },
    save: (slot, data) =>
      inOrder(async () => {
        try {
          const previous = await kv.get(main(slot))
          if (previous !== null)
            await kv.set(parse(previous) ? backup(slot) : `${main(slot)}.old`, previous)
          await kv.set(main(slot), JSON.stringify(data))
        } catch (cause) {
          throw new SaveError('Não foi possível salvar', { cause })
        }
      }),
    remove: (slot) =>
      inOrder(async () => {
        await kv.remove(backup(slot))
        await kv.remove(main(slot))
      }),
  }
}

/** localStorage pode não existir ou lançar em modo privado; quem chama trata o erro. */
export const browserStorage: KeyValue = {
  get: async (key) => localStorage.getItem(key),
  set: async (key, value) => localStorage.setItem(key, value),
  remove: async (key) => localStorage.removeItem(key),
}
