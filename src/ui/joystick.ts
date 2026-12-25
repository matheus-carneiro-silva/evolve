import type { Stick } from '../platform/input'
import { h } from './dom'

/** O desenho do joystick: descansa no canto e pula para debaixo do dedo. */
export function createJoystick() {
  const knob = h('i')
  const el = h('div', { className: 'stick', ariaHidden: 'true' }, knob)
  return {
    el,
    show(stick: Stick | null) {
      el.classList.toggle('on', stick !== null)
      el.style.transform = stick ? `translate(${stick.base.x}px, ${stick.base.y}px)` : ''
      knob.style.transform = stick ? `translate(${stick.knob.x - stick.base.x}px, ${stick.knob.y - stick.base.y}px)` : ''
    },
  }
}
