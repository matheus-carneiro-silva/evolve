import type { Intent, Vec2 } from '../core/types'
import { clamp } from '../core/vec'

const DEAD_ZONE = 24
const FULL_SPEED = 110

const KEYS: Record<string, Vec2> = {
  ArrowRight: { x: 1, y: 0 },
  KeyD: { x: 1, y: 0 },
  ArrowLeft: { x: -1, y: 0 },
  KeyA: { x: -1, y: 0 },
  ArrowUp: { x: 0, y: 1 },
  KeyW: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: -1 },
  KeyS: { x: 0, y: -1 },
}

export interface Input {
  /** Intenção deste momento. A habilidade é entregue uma vez por toque. */
  read(): Intent
  /** Usa a habilidade, pelo botão da tela. */
  press(): void
  reset(): void
  dispose(): void
}

/** Dedo, mouse e teclado viram uma direção de nado. */
export function createInput(el: HTMLElement, win: Window = window): Input {
  const pressed = new Set<string>()
  let steering: number | null = null
  let point: Vec2 | null = null
  let ability = false

  const follow = (e: PointerEvent) => {
    const r = el.getBoundingClientRect()
    point = { x: e.clientX - r.left - r.width / 2, y: r.top + r.height / 2 - e.clientY }
  }
  const stop = () => {
    steering = null
    point = null
  }

  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') {
      follow(e)
      if (e.button === 0) ability = true
    } else if (steering === null) {
      steering = e.pointerId
      follow(e)
    } else ability = true
  }
  const move = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || e.pointerId === steering) follow(e)
  }
  const up = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' && e.pointerId === steering) stop()
  }
  const leave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') stop()
  }
  const keydown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code in KEYS) {
      pressed.add(e.code)
      // Vale o último dispositivo usado: o mouse só volta a guiar quando se mexer.
      stop()
      e.preventDefault()
    } else if (e.code === 'Space' && !e.repeat) ability = true
  }
  const keyup = (e: KeyboardEvent) => {
    // No Mac, soltar uma letra com o Cmd apertado não avisa a página.
    if (e.key === 'Meta') pressed.clear()
    else pressed.delete(e.code)
  }
  const reset = () => {
    pressed.clear()
    stop()
    ability = false
  }

  const listeners: [EventTarget, string, (e: never) => void][] = [
    [el, 'pointerdown', down],
    [el, 'pointermove', move],
    [el, 'pointerup', up],
    [el, 'pointercancel', up],
    [el, 'pointerleave', leave],
    [win, 'keydown', keydown],
    [win, 'keyup', keyup],
    [win, 'blur', reset],
  ]
  for (const [target, type, fn] of listeners) target.addEventListener(type, fn as EventListener)

  function direction(): Vec2 {
    let x = 0
    let y = 0
    for (const code of pressed) {
      x += KEYS[code]!.x
      y += KEYS[code]!.y
    }
    const keys = Math.hypot(x, y)
    if (keys > 0) return { x: x / keys, y: y / keys }
    if (!point) return { x: 0, y: 0 }
    const far = Math.hypot(point.x, point.y)
    const power = clamp((far - DEAD_ZONE) / (FULL_SPEED - DEAD_ZONE), 0, 1)
    return power === 0 ? { x: 0, y: 0 } : { x: (point.x / far) * power, y: (point.y / far) * power }
  }

  return {
    read() {
      const intent = { dir: direction(), ability }
      ability = false
      return intent
    },
    press: () => void (ability = true),
    reset,
    dispose() {
      for (const [target, type, fn] of listeners) target.removeEventListener(type, fn as EventListener)
    },
  }
}
