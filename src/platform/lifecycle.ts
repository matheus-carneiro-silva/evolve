/** Avisa quando o jogo sai da frente da pessoa (aba oculta, app em segundo plano) e quando volta. */
export function createLifecycle(cb: { pause(): void; resume(): void }): () => void {
  const change = () => (document.visibilityState === 'hidden' ? cb.pause() : cb.resume())
  const leave = () => cb.pause()
  document.addEventListener('visibilitychange', change)
  window.addEventListener('pagehide', leave)
  return () => {
    document.removeEventListener('visibilitychange', change)
    window.removeEventListener('pagehide', leave)
  }
}
