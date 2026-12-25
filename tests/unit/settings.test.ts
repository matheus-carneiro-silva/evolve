import { expect, test, vi } from 'vitest'
import { loadSettings, saveSettings } from '../../src/platform/settings'

test('volumes ficam guardados; valor estragado volta ao de sempre ou ao limite', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  const kept = new Map<string, string>()
  const kv = {
    get: async (key: string) => kept.get(key) ?? null,
    set: async (key: string, value: string) => void kept.set(key, value),
    remove: async (key: string) => void kept.delete(key),
  }
  await saveSettings(kv, { ...(await loadSettings(kv)), music: 0, effects: 0.35 })
  expect(await loadSettings(kv)).toMatchObject({ music: 0, effects: 0.35 })
  await saveSettings(kv, { ...(await loadSettings(kv)), music: 7, effects: 'alto' as unknown as number })
  expect(await loadSettings(kv)).toMatchObject({ music: 1, effects: 0.8 })
})
