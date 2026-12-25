import type { KeyValue } from './save'

export interface Settings {
  light: boolean
  reducedMotion: boolean
  showFps: boolean
}

const KEY = 'evolve.opcoes'

export async function loadSettings(kv: KeyValue): Promise<Settings> {
  const settings: Settings = {
    light: false,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    showFps: false,
  }
  try {
    const saved: unknown = JSON.parse((await kv.get(KEY)) ?? '{}')
    for (const key of Object.keys(settings) as (keyof Settings)[]) {
      const value = (saved as Partial<Settings> | null)?.[key]
      if (typeof value === 'boolean') settings[key] = value
    }
  } catch {
    // Opções ilegíveis ou armazenamento bloqueado: valem as padrão.
  }
  return settings
}

export const saveSettings = (kv: KeyValue, settings: Settings) =>
  kv.set(KEY, JSON.stringify(settings)).catch(() => {})
