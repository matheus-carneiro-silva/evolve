import type { Vec2 } from '../core/types'

export interface DragTarget {
  /** Eixo em que o dedo rola a lista em vez de puxar a peça. */
  scrolls?: 'x' | 'y'
  move(px: Vec2, touch: boolean): void
  drop(): void
  /** Tudo volta a ser como antes do arrasto. */
  cancel(): void
}

/** Quanto andar antes de virar arrasto. O dedo treme mais que o mouse. */
const SLOP = { mouse: 7, touch: 12 }

/** Um arrasto por vez. Qualquer interrupção cancela, sem deixar nada pela metade. */
export function createDrag(win: Window = window) {
  let now: { id: number; from: Vec2; touch: boolean; started: boolean; target: DragTarget } | null = null
  let clickless = false

  const cancel = () => {
    const old = now
    now = null
    if (!old?.started) return
    // Soltar o botão do mouse ainda vai gerar um clique.
    clickless = true
    old.target.cancel()
  }
  const move = (e: PointerEvent) => {
    if (!now || e.pointerId !== now.id) return
    const [dx, dy] = [Math.abs(e.clientX - now.from.x), Math.abs(e.clientY - now.from.y)]
    if (!now.started) {
      if (Math.max(dx, dy) < (now.touch ? SLOP.touch : SLOP.mouse)) return
      const { scrolls } = now.target
      if (now.touch && scrolls && (scrolls === 'x' ? dx > dy : dy > dx)) return
      now.started = true
    }
    now.target.move({ x: e.clientX, y: e.clientY }, now.touch)
  }
  const up = (e: PointerEvent) => {
    if (!now || e.pointerId !== now.id) return
    const { started, target } = now
    now = null
    clickless = started
    if (started) target.drop()
  }
  // Um segundo dedo em qualquer lugar interrompe.
  const down = (e: PointerEvent) => {
    clickless = false
    if (now && e.pointerId !== now.id) cancel()
  }
  const key = () => {
    if (!now) clickless = false
  }
  // Botões que perdem o foco também passam por aqui; só interessa a janela.
  const blur = (e: Event) => {
    if (e.target === win) cancel()
  }
  const listeners: [string, (e: never) => void][] = [
    ['pointerdown', down],
    ['pointermove', move],
    ['pointerup', up],
    ['pointercancel', cancel],
    ['keydown', key],
    ['blur', blur],
    ['resize', cancel],
  ]
  for (const [type, fn] of listeners) win.addEventListener(type, fn as EventListener, true)

  return {
    begin(e: PointerEvent, target: DragTarget) {
      if (now || e.button !== 0) return
      now = { id: e.pointerId, from: { x: e.clientX, y: e.clientY }, touch: e.pointerType !== 'mouse', started: false, target }
    },
    get active() {
      return now?.started === true
    },
    /** Verdadeiro para o clique que o navegador inventa ao soltar um arrasto. */
    swallow: () => clickless,
    cancel,
    dispose() {
      cancel()
      for (const [type, fn] of listeners) win.removeEventListener(type, fn as EventListener, true)
    },
  }
}
