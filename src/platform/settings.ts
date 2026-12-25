import { clamp } from '../core/vec'
import type { KeyValue } from './save'

export interface Settings {
  light: boolean
  reducedMotion: boolean
  showFps: boolean
  /** Volumes, de 0 a 1. */
  music: number
  effects: number
}

const KEY = 'evolve.opcoes'

export async function loadSettings(kv: KeyValue): Promise<Settings> {
  const settings: Settings = {
    light: false,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    showFps: false,
    music: 0.6,
    effects: 0.8,
  }
  try {
    const saved: unknown = JSON.parse((await kv.get(KEY)) ?? '{}')
    for (const [key, usual] of Object.entries(settings)) {
      const value = (saved as Record<string, unknown> | null)?.[key]
      if (typeof value !== typeof usual) continue
      Object.assign(settings, { [key]: typeof value === 'number' ? clamp(value, 0, 1) : value })
    }
  } catch {
    // Opções ilegíveis ou armazenamento bloqueado: valem as padrão.
  }
  return settings
}

export const saveSettings = (kv: KeyValue, settings: Settings) =>
  kv.set(KEY, JSON.stringify(settings)).catch(() => {})
