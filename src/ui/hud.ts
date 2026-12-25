import { BALANCE } from '../content/balance'
import { openMaps } from '../content/maps'
import { PARTS } from '../content/parts'
import { STEPS_PER_SECOND } from '../core/clock'
import { levelCap } from '../core/growth'
import { canCall } from '../core/mate'
import { compass } from '../core/senses'
import { dnaLeft } from '../core/tree'
import { dist } from '../core/vec'
import type { BossId, Vec2, World } from '../core/types'
import { h } from './dom'
import { createJoystick } from './joystick'
import { TEXT } from './strings'

/** Nível em que vale a pena procurar cada chefe. */
const READY: Record<BossId, number> = { bolhao: 5, sugador: 9 }

/** Responde ao encostar, e não ao soltar, mesmo com outro dedo na tela; o clique fica para o teclado. */
function instant(button: HTMLButtonElement, act: () => void) {
  button.onpointerdown = (e) => {
    e.preventDefault()
    act()
  }
  button.onclick = (e) => {
    if (e.detail === 0) act()
  }
}

export function createHud(root: HTMLElement, on: { pause(): void; ability(): void; mate(): void; endTest(): void; travel(): void }) {
  const level = h('strong')
  const bar = h('i')
  const dna = h('span')
  const life = h('i')
  const lifeBar = h('div', { className: 'bar life', role: 'meter', ariaLabel: TEXT.life }, life)
  /** Aponta para o chefe quando falta só ele. */
  const guide = h('div', { className: 'guide', role: 'img', ariaLabel: TEXT.guide, hidden: true }, '➤')
  const pointer = (kind: string, label: string) => h('div', { className: `guide ${kind}`, role: 'img', ariaLabel: label, hidden: true }, '➤')
  /** Da antena. */
  const toFood = pointer('food', TEXT.guideFood)
  const toNest = pointer('nest', TEXT.guideNest)
  const fps = h('span', { className: 'fps', hidden: true })
  const pause = h('button', { type: 'button', className: 'pause', ariaLabel: TEXT.pause, onclick: on.pause })
  const mate = h('button', { type: 'button', className: 'mate', ariaLabel: TEXT.mate })
  instant(mate, on.mate)
  const travel = h('button', { type: 'button', className: 'travel', hidden: true, onclick: on.travel }, TEXT.travel)
  const joystick = createJoystick()
  const endTest = h('button', { type: 'button', hidden: true, onclick: on.endTest }, TEXT.backToEditor)
  const ability = h('button', { type: 'button', className: 'ability', hidden: true })
  instant(ability, on.ability)
  const veil = h('div', { className: 'veil' }, TEXT.eaten)
  const hud = h(
    'div',
    { className: 'hud', hidden: true },
    h('div', { className: 'stats' }, level, h('div', { className: 'bar' }, bar), dna, fps, lifeBar),
    guide,
    toFood,
    toNest,
    pause,
    travel,
    endTest,
    h('div', { className: 'actions' }, mate, ability),
    joystick.el,
  )
  const notice = h('p', { className: 'notice', role: 'status' })
  root.append(veil, hud, notice)
  let timer = 0
  const set = (el: HTMLElement, text: string) => {
    if (el.textContent !== text) el.textContent = text
  }

  /** Gira a seta para o lugar; some quando ele já está na tela. */
  function point(el: HTMLElement, { player }: World, at: Vec2 | null | undefined) {
    const far = Boolean(at) && dist(at!, player.pos) > player.radius * 11
    el.hidden = !far
    if (far) el.style.setProperty('--turn', `${Math.atan2(player.pos.y - at!.y, at!.x - player.pos.x)}rad`)
  }

  return {
    stick: joystick.show,
    visible(on: boolean) {
      hud.hidden = !on
      if (!on) veil.classList.remove('on')
    },
    /** No teste do editor, em vez de pausar, volta-se a ele. */
    testing(on: boolean) {
      pause.hidden = on
      endTest.hidden = !on
      mate.hidden = on
    },
    update(world: World) {
      const { state, stats, ability: { readyAt }, tick } = world
      mate.disabled = !canCall(world)
      mate.classList.toggle('coming', world.mate !== null)
      const steps = [0, ...BALANCE.levelThresholds]
      const from = steps[state.level - 1] ?? 0
      const to = steps[state.level]
      const full = state.level >= levelCap(world)
      const done = full || to === undefined ? 1 : Math.max(0, (state.growth - from) / (to - from))
      ability.hidden = !stats.ability
      if (stats.ability) {
        ability.dataset.part = stats.ability.part
        ability.ariaLabel = TEXT.useAbility(PARTS[stats.ability.part].name)
        const left = Math.max(0, (readyAt - tick) / (stats.ability.recharge * STEPS_PER_SECOND))
        ability.style.setProperty('--ready', `${Math.round((1 - left) * 100)}%`)
        ability.classList.toggle('waiting', left > 0)
      }
      set(level, full ? TEXT.topLevel(state.level) : TEXT.level(state.level))
      set(dna, `${TEXT.dna} ${Math.floor(dnaLeft(state))}`)
      const { player, boss, map } = world
      const share = Math.max(0, player.alive ? player.hp / stats.life : 0)
      life.style.width = `${Math.round(share * 100)}%`
      lifeBar.classList.toggle('low', share < 0.35)
      lifeBar.setAttribute('aria-valuenow', String(Math.round(share * 100)))
      point(guide, world, boss && state.level >= READY[boss.id] ? map.boss?.at : null)
      const scent = compass(world)
      point(toFood, world, scent?.food)
      point(toNest, world, scent?.nest)
      travel.hidden = !world.inNest || mate.hidden || openMaps(world.bosses).length < 2
      bar.style.width = `${Math.round(done * 100)}%`
    },
    fps(value: number | null) {
      fps.hidden = value === null
      if (value !== null) set(fps, TEXT.fps(value))
    },
    fallen(eaten: boolean) {
      veil.textContent = eaten ? TEXT.eaten : TEXT.beaten
      veil.classList.add('on')
    },
    risen: () => void veil.classList.remove('on'),
    /** Há um aviso na tela. */
    get busy() {
      return notice.classList.contains('on')
    },
    hush() {
      clearTimeout(timer)
      notice.classList.remove('on')
    },
    notice(text: string, seconds = 7) {
      notice.textContent = text
      notice.classList.add('on')
      clearTimeout(timer)
      timer = window.setTimeout(() => notice.classList.remove('on'), seconds * 1000)
    },
  }
}
