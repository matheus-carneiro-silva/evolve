import type { KeyValue } from './save'

/** O que o app Android oferece além do navegador. */
export interface Native {
  storage: KeyValue
  onBack(fn: () => void): void
  minimize(): void
}

interface Bridge {
  Capacitor?: { isNativePlatform?(): boolean }
  __evolveNative?: Native
}

/** Devolve null no navegador. */
export async function loadNative(): Promise<Native | null> {
  const bridge = window as Bridge
  if (!bridge.Capacitor?.isNativePlatform?.()) return null
  if (import.meta.env.MODE === 'test' && bridge.__evolveNative) return bridge.__evolveNative
  return (await import('./native')).capacitorNative
}
