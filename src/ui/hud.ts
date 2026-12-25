import { BALANCE } from '../content/balance'
import { STEPS_PER_SECOND } from '../core/clock'
import type { World } from '../core/types'
import { h } from './dom'
import { TEXT } from './strings'

export function createHud(root: HTMLElement, onPause: () => void, onAbility: () => void) {
  const level = h('strong')
  const bar = h('i')
  const dna = h('span')
  const fps = h('span', { className: 'fps', hidden: true })
  const pause = h('button', { type: 'button', className: 'pause', ariaLabel: TEXT.pause, onclick: onPause })
  const ability = h('button', { type: 'button', className: 'ability', ariaLabel: TEXT.useJet, hidden: true })
  // Responde ao encostar, e não ao soltar; o clique fica para o teclado.
  ability.onpointerdown = (e) => {
    e.preventDefault()
    onAbility()
  }
  ability.onclick = (e) => {
    if (e.detail === 0) onAbility()
  }
  const veil = h('div', { className: 'veil' }, TEXT.eaten)
  const hud = h(
    'div',
    { className: 'hud', hidden: true },
    h('div', { className: 'stats' }, level, h('div', { className: 'bar' }, bar), dna, fps),
    pause,
    ability,
  )
  const notice = h('p', { className: 'notice', role: 'status' })
  root.append(veil, hud, notice)
  let timer = 0
  const set = (el: HTMLElement, text: string) => {
    if (el.textContent !== text) el.textContent = text
  }

  return {
    visible(on: boolean) {
      hud.hidden = !on
      if (!on) veil.classList.remove('on')
    },
    update({ state, stats, ability: { readyAt }, tick }: World) {
      const steps = [0, ...BALANCE.levelThresholds]
      const from = steps[state.level - 1] ?? 0
      const to = steps[state.level]
      const done = to === undefined ? 1 : Math.max(0, (state.growth - from) / (to - from))
      ability.hidden = !stats.jet
      if (stats.jet) {
        const left = Math.max(0, (readyAt - tick) / (stats.jet.recharge * STEPS_PER_SECOND))
        ability.style.setProperty('--ready', `${Math.round((1 - left) * 100)}%`)
        ability.classList.toggle('waiting', left > 0)
      }
      set(level, TEXT.level(state.level))
      set(dna, `${TEXT.dna} ${Math.floor(state.dnaEarned)}`)
      bar.style.width = `${Math.round(done * 100)}%`
    },
    fps(value: number | null) {
      fps.hidden = value === null
      if (value !== null) set(fps, TEXT.fps(value))
    },
    eaten: (on: boolean) => void veil.classList.toggle('on', on),
    notice(text: string, seconds = 7) {
      notice.textContent = text
      notice.classList.add('on')
      clearTimeout(timer)
      timer = window.setTimeout(() => notice.classList.remove('on'), seconds * 1000)
    },
  }
}
