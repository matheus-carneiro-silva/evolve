import type { BodyPlan, PartDef, Stats } from '../core/types'
import { BALANCE } from '../content/balance'
import { attackOf, guardOf, nameOf, rulesOf } from './describe'
import type { Offer } from './describe'
import { h } from './dom'
import { TEXT } from './strings'

/** Montar o corpo, ver as peças guardadas ou gastar DNA. */
export type Mode = 'corpo' | 'bolsa' | 'arvore'
const MODES: Mode[] = ['corpo', 'bolsa', 'arvore']
export type Tab = PartDef['group'] | 'corpo'
const TABS: Tab[] = ['boca', 'nado', 'defesa', 'sentido', 'habilidade', 'corpo']
const COLORS = ['#ff8a5c', '#ff6f91', '#b57bee', '#5b8def', '#38b6c9', '#5cc46b', '#c9d94a', '#ffd23f', '#f4f1e8', '#6b5b73']
const COLORS2 = ['#ffd98a', '#ffc2d4', '#e6d2ff', '#c9dcff', '#bdf3f1', '#d3f7c4', '#fbffc2', '#fff3b8', '#ffffff', '#3a2f45']
const PATTERNS: BodyPlan['pattern'][] = ['listras', 'pintas', 'liso']

export interface PanelActions {
  leave(): void
  test(): void
  undo(): void
  redo(): void
  tab(tab: Tab): void
  mode(mode: Mode): void
  /** Toque no aviso do que impede de sair. */
  solve(): void
  offerDown(e: PointerEvent, offer: Offer): void
  offerTap(offer: Offer): void
  scale(by: number): void
  turn(by: number): void
  remove(): void
  body(change: Partial<BodyPlan>, done: boolean): void
}

export interface PanelState {
  body: BodyPlan
  stats: Stats
  mode: Mode
  dna: number
  tab: Tab
  /** Com o que falta para usar, se faltar. */
  offers: { offer: Offer; lack: string }[]
  selected: { offer: Offer; turns: boolean; change: string } | null
  problem: string | null
  /** O aviso leva à árvore. */
  solvable: boolean
  canUndo: boolean
  canRedo: boolean
}

/** Os controles em volta da criatura. Só mostra e avisa; quem decide é o editor. */
export function createEditorPanel(root: HTMLElement, on: PanelActions, picture: (offer: Offer) => string, views: Record<Exclude<Mode, 'corpo'>, HTMLElement>) {
  const button = (label: string, onclick: () => void, className = '', text = label) =>
    h('button', { type: 'button', className, ariaLabel: label, onclick }, text)
  const undo = button(TEXT.undo, on.undo, 'icon', '↶')
  const redo = button(TEXT.redo, on.redo, 'icon', '↷')
  const leave = button(TEXT.done, on.leave, 'main')
  const meters = Object.fromEntries(
    (['speed', 'turn', 'vision', 'alga', 'carne', 'attack', 'guard'] as const).map((key) => {
      const fill = h('i')
      const el = h('div', { className: 'ed-meter', role: 'meter', ariaLabel: TEXT.meters[key] }, h('span', {}, TEXT.meters[key]), h('div', { className: 'bar' }, fill))
      return [key, { el, fill }]
    }),
  )
  const stage = h('div', { className: 'ed-stage' })
  const spots = h('div', { className: 'ed-spots' })
  const handle = h('button', { type: 'button', className: 'ed-handle', tabIndex: -1, ariaLabel: TEXT.handle, hidden: true })
  const info = h('div', { className: 'ed-info' })
  const problem = h('button', { type: 'button', className: 'ed-problem', onclick: on.solve })
  const alert = h('div', { className: 'ed-alert', role: 'status' }, problem)
  const dna = h('strong', { className: 'ed-dna' })
  const modes = MODES.map((mode) => {
    const el = h('button', { type: 'button', role: 'tab', onclick: () => on.mode(mode) }, TEXT.views[mode])
    return { mode, el }
  })
  const tabs = TABS.map((tab) => {
    const el = h('button', { type: 'button', role: 'tab', onclick: () => on.tab(tab) }, TEXT.tabs[tab])
    return { tab, el }
  })
  const tray = h('div', { className: 'ed-tray' })
  const layer = h(
    'section',
    { className: 'editor' },
    h('div', { className: 'ed-top' }, undo, redo, button(TEXT.test, on.test), leave),
    h('div', { className: 'ed-modes', role: 'tablist' }, ...modes.map((m) => m.el), dna),
    h('div', { className: 'ed-meters' }, ...Object.values(meters).map((m) => m.el)),
    stage,
    alert,
    h('div', { className: 'ed-panel' }, info, h('div', { className: 'ed-tabs', role: 'tablist' }, ...tabs.map((t) => t.el)), tray),
    spots,
    handle,
    h('div', { className: 'ed-view' }, views.bolsa, views.arvore),
  )
  root.append(layer)

  function meter(key: string, value: number, top: number) {
    const { el, fill } = meters[key]!
    el.setAttribute('aria-valuenow', String(Math.round(value * 100)))
    fill.style.width = `${Math.min(100, (value / top) * 100)}%`
  }

  function offerButton({ offer, lack }: PanelState['offers'][number]) {
    const el = h(
      'button',
      { type: 'button', className: `ed-offer ${offer.item?.tier ?? ''} ${lack && 'locked'}`, ariaLabel: lack ? `${nameOf(offer)}, ${lack}` : nameOf(offer), onclick: () => on.offerTap(offer) },
      h('img', { src: picture(offer), alt: '', draggable: false }),
      // O pedido inteiro não cabe no cartão quando soma várias características; ele continua no nome lido em voz alta.
      h('span', {}, lack.length > 30 ? TEXT.seePath : lack || nameOf(offer)),
    )
    if (!lack) el.onpointerdown = (e) => on.offerDown(e, offer)
    return el
  }

  function bodyControls({ body }: PanelState): Node[] {
    const slider = (key: 'length' | 'width', label: string) => {
      const input = h('input', { type: 'range', min: String(BALANCE.minBody), max: String(BALANCE.maxBody), step: '0.01', value: String(body[key]) })
      input.oninput = () => on.body({ [key]: Number(input.value) }, false)
      input.onchange = () => on.body({ [key]: Number(input.value) }, true)
      return h('label', { className: 'ed-slider' }, label, input)
    }
    const swatch = (key: 'color1' | 'color2', label: string) => (color: string, i: number) => {
      const el = h('button', { type: 'button', className: 'ed-color', ariaLabel: `${label} ${i + 1}`, onclick: () => on.body({ [key]: color }, true) })
      el.style.background = color
      el.setAttribute('aria-pressed', String(body[key] === color))
      return el
    }
    return [
      slider('length', TEXT.bodyLength),
      slider('width', TEXT.bodyWidth),
      ...PATTERNS.map((pattern) => {
        const el = button(TEXT.patterns[pattern], () => on.body({ pattern }, true))
        el.setAttribute('aria-pressed', String(body.pattern === pattern))
        return el
      }),
      h('div', { className: 'ed-colors' }, ...COLORS.map(swatch('color1', TEXT.color1)), ...COLORS2.map(swatch('color2', TEXT.color2))),
    ]
  }

  let shown = ''
  return {
    layer,
    stage,
    spots,
    handle,
    /** Só o que muda durante um arrasto: não mexe em nada que o dedo esteja segurando. */
    preview(stats: Stats) {
      meter('speed', stats.speed, BALANCE.maxSpeedBonus)
      meter('turn', stats.turn, BALANCE.maxTurnBonus)
      meter('vision', stats.vision, BALANCE.maxVisionBonus)
      meter('alga', stats.eats.alga, 1.25)
      meter('carne', stats.eats.carne, 1.25)
      meter('attack', attackOf(stats), 0.3)
      meter('guard', guardOf(stats), BALANCE.maxBlock)
    },
    show(state: PanelState) {
      this.preview(state.stats)
      undo.disabled = !state.canUndo
      redo.disabled = !state.canRedo
      leave.disabled = state.problem !== null
      problem.textContent = state.problem ?? ''
      problem.disabled = !state.solvable
      alert.hidden = state.problem === null
      layer.dataset.mode = state.mode
      views.bolsa.hidden = state.mode !== 'bolsa'
      views.arvore.hidden = state.mode !== 'arvore'
      dna.textContent = `${TEXT.dna} ${Math.floor(state.dna + 1e-9)}`
      for (const { mode, el } of modes) el.setAttribute('aria-selected', String(mode === state.mode))
      for (const { tab, el } of tabs) el.setAttribute('aria-selected', String(tab === state.tab))

      const { selected } = state
      info.replaceChildren(
        ...(selected
          ? [
              h('p', {}, h('strong', {}, nameOf(selected.offer)), [selected.change, rulesOf(selected.offer)].filter(Boolean).map((t) => ` ${t}`).join('.')),
              h(
                'div',
                { className: 'ed-tools' },
                button(TEXT.smaller, () => on.scale(-0.1), 'icon', '−'),
                button(TEXT.bigger, () => on.scale(0.1), 'icon', '+'),
                ...(selected.turns
                  ? [button(TEXT.turnLeft, () => on.turn(1), 'icon', '↺'), button(TEXT.turnRight, () => on.turn(-1), 'icon', '↻')]
                  : []),
                button(TEXT.takeOff, on.remove),
              ),
            ]
          : [h('p', {}, state.tab === 'corpo' ? TEXT.bodyHelp : TEXT.editorHelp)]),
      )

      // Refazer a bandeja perderia o foco e a rolagem; só quando o conteúdo muda.
      const key = JSON.stringify([state.tab, state.offers.map((o) => [o.offer.part, o.offer.item?.uid, o.lack]), state.tab === 'corpo' && state.body])
      if (key === shown) return
      const sameTab = shown.startsWith(`["${state.tab}"`)
      const { scrollLeft, scrollTop } = tray
      const focus = [...tray.querySelectorAll<HTMLElement>('button, input')].indexOf(document.activeElement as HTMLElement)
      shown = key
      tray.classList.toggle('ed-body', state.tab === 'corpo')
      tray.replaceChildren(
        ...(state.tab === 'corpo'
          ? bodyControls(state)
          : state.offers.length
            ? state.offers.map(offerButton)
            : [h('p', {}, TEXT.noAbility)]),
      )
      if (!sameTab) return
      tray.scrollLeft = scrollLeft
      tray.scrollTop = scrollTop
      if (focus >= 0) {
        const all = tray.querySelectorAll<HTMLElement>('button, input')
        all[Math.min(focus, all.length - 1)]?.focus({ preventScroll: true })
      }
    },
  }
}
