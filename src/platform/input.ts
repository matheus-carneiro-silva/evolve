import type { Intent, Vec2 } from '../core/types'
import { clamp } from '../core/vec'

/** O joystick: raio do aro e folga no meio, em pixels. */
const STICK = 56
const STICK_DEAD = 8
const STICK_MARGIN = STICK + 8
/** O mesmo para o mouse, a partir do centro da tela. */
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

/** Onde desenhar o joystick, em pixels da tela. */
export interface Stick {
  base: Vec2
  knob: Vec2
}

export interface Input {
  /** Intenção deste momento. A habilidade é entregue uma vez por toque. */
  read(): Intent
  /** Usa a habilidade, pelo botão da tela. */
  press(): void
  reset(): void
  dispose(): void
}

/** Direção, com força de 0 na folga do meio a 1 na distância `full`. */
function aim(p: Vec2, dead: number, full: number): Vec2 {
  const far = Math.hypot(p.x, p.y)
  const power = clamp((far - dead) / (full - dead), 0, 1)
  return power === 0 ? { x: 0, y: 0 } : { x: (p.x / far) * power, y: (p.y / far) * power }
}

/** Joystick, mouse e teclado viram uma direção de nado. */
export function createInput(el: HTMLElement, win: Window = window, onStick: (stick: Stick | null) => void = () => {}): Input {
  const pressed = new Set<string>()
  let steering: number | null = null
  let point: Vec2 | null = null
  let stick: Stick | null = null
  let ability = false

  const follow = (e: PointerEvent) => {
    const r = el.getBoundingClientRect()
    point = { x: e.clientX - r.left - r.width / 2, y: r.top + r.height / 2 - e.clientY }
  }
  const hold = (next: Stick | null) => {
    stick = next
    onStick(next)
  }
  /** O aro nasce debaixo do dedo, mas com espaço para puxar até a borda. */
  const grab = (e: PointerEvent) => {
    const r = el.getBoundingClientRect()
    const inside = (v: number, from: number, size: number) => clamp(v, from + STICK_MARGIN, from + size - STICK_MARGIN)
    const base = { x: inside(e.clientX, r.left, r.width), y: inside(e.clientY, r.top, r.height) }
    hold({ base, knob: base })
    pull(e)
  }
  const pull = (e: PointerEvent) => {
    const { base } = stick!
    const [dx, dy] = [e.clientX - base.x, e.clientY - base.y]
    const fit = Math.min(1, STICK / (Math.hypot(dx, dy) || 1))
    hold({ base, knob: { x: base.x + dx * fit, y: base.y + dy * fit } })
  }
  const stop = () => {
    steering = null
    point = null
    if (stick) hold(null)
  }

  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') {
      follow(e)
      if (e.button === 0) ability = true
    } else if (steering === null) {
      steering = e.pointerId
      point = null
      grab(e)
    } else ability = true
  }
  const move = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') follow(e)
    else if (e.pointerId === steering) pull(e)
  }
  const up = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' && e.pointerId === steering) stop()
  }
  const leave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') stop()
  }
  const keydown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    // As setas de uma régua são dela.
    if ((e.target as HTMLElement | null)?.tagName === 'INPUT') return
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
    if (stick) return aim({ x: stick.knob.x - stick.base.x, y: stick.base.y - stick.knob.y }, STICK_DEAD, STICK)
    return point ? aim(point, DEAD_ZONE, FULL_SPEED) : { x: 0, y: 0 }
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
