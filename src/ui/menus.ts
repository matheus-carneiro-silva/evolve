import { readCode } from '../platform/cloud'
import type { Cloud, Conflict } from '../platform/cloud'
import type { SaveV2 } from '../platform/migrate'
import type { LoadResult, Slot } from '../platform/save'
import type { Settings } from '../platform/settings'
import type { MapId } from '../core/types'
import { h } from './dom'
import { TEXT } from './strings'

export type SlotInfo = { slot: Slot; result: LoadResult | { status: 'indisponivel' } }

export interface MenuActions {
  play(slot: Slot, fresh: boolean): void
  resume(): void
  quit(): void
  leaveUnsaved(): void
  bench(): void
  /** Som de botão. */
  tap(): void
  change(settings: Settings): void
  /** Null sem endereço de nuvem configurado. */
  cloud: Cloud | null
  /** Os jogos guardados mudaram: refaz a tela inicial. */
  reload(): void
}

export interface Finale {
  now: string
  then: string
  /** Tamanho do começo em relação ao de agora. */
  scale: number
  sum: string
}

const saved = ({ result }: SlotInfo) =>
  result.status === 'ok' || result.status === 'recuperado' ? result.data : null

const describe = (info: SlotInfo) => {
  if (info.result.status === 'ilegivel' || info.result.status === 'indisponivel') return TEXT.brokenSlot
  const data = saved(info)
  if (!data) return TEXT.emptySlot
  return `${TEXT.level(data.player.level)}, ${new Date(data.savedAt).toLocaleDateString('pt-BR')}`
}

/** Telas de menu. Cada uma troca o conteúdo do painel. */
export function createMenus(root: HTMLElement, settings: Settings, actions: MenuActions) {
  const panel = h('section', { className: 'panel' })
  const layer = h('div', { className: 'menu', hidden: true }, panel)
  root.append(layer)
  let onEscape: (() => void) | null = null
  let atHome = false
  /** Conta as telas: uma resposta que demorou não troca a tela em que a pessoa já está. */
  let turn = 0
  const still = () => {
    const mine = turn
    return () => mine === turn && !layer.hidden
  }

  const show = (className: string, back: (() => void) | null, ...children: Node[]) => {
    turn++
    layer.hidden = false
    layer.className = `menu ${className}`
    panel.replaceChildren(...children)
    onEscape = back
    atHome = className === 'home'
    panel.querySelector('button')?.focus({ preventScroll: true })
  }
  const button = (label: string, onclick: () => void, className = '') =>
    h('button', { type: 'button', className, onclick }, label)
  layer.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) actions.tap()
  })

  function home(slots: SlotInfo[], apkLink: boolean) {
    const latest = slots
      .filter((s) => saved(s))
      .sort((a, b) => saved(b)!.savedAt - saved(a)!.savedAt)[0]
    const again = () => home(slots, apkLink)
    show(
      'home',
      null,
      h('h1', {}, TEXT.title),
      h('p', {}, TEXT.tagline),
      ...(latest
        ? [button(`${TEXT.continue}: ${describe(latest)}`, () => actions.play(latest.slot, false), 'main')]
        : []),
      button(TEXT.newGame, () => pickSlot(slots, again), latest ? '' : 'main'),
      ...(slots.filter((s) => saved(s)).length > 1
        ? slots
            .filter((s) => saved(s) && s !== latest)
            .map((s) => button(`${TEXT.slot(s.slot)}: ${describe(s)}`, () => actions.play(s.slot, false)))
        : []),
      button(TEXT.options, () => options(again, true)),
      h('p', { className: 'small' }, TEXT.controls),
      ...(apkLink ? [h('a', { href: './evolve.apk' }, TEXT.apk)] : []),
    )
  }

  function pickSlot(slots: SlotInfo[], back: () => void) {
    const again = () => pickSlot(slots, back)
    show(
      '',
      back,
      h('h2', {}, TEXT.chooseSlot),
      ...slots.map((s) =>
        button(`${TEXT.slot(s.slot)}: ${describe(s)}`, () =>
          s.result.status === 'vazio' ? actions.play(s.slot, true) : confirmOverwrite(s.slot, again),
        ),
      ),
      button(TEXT.back, back, 'quiet'),
    )
  }

  function confirmOverwrite(slot: Slot, back: () => void) {
    show(
      '',
      back,
      h('h2', {}, TEXT.overwriteTitle),
      h('p', {}, TEXT.overwrite(slot)),
      button(TEXT.back, back, 'main'),
      button(TEXT.overwriteYes, () => actions.play(slot, true), 'danger'),
    )
  }

  function options(back: () => void, fromHome = false) {
    const toggle = (key: 'light' | 'reducedMotion' | 'showFps', label: string, help?: string) => {
      const box = h('input', { type: 'checkbox', checked: settings[key], id: `opcao-${key}` })
      box.onchange = () => {
        settings[key] = box.checked
        actions.change(settings)
      }
      return h(
        'div',
        { className: 'option' },
        h('label', {}, box, label),
        ...(help ? [h('p', { className: 'small' }, help)] : []),
      )
    }
    const volume = (key: 'music' | 'effects', label: string) => {
      const bar = h('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(settings[key]) })
      bar.oninput = () => {
        settings[key] = Number(bar.value)
        actions.change(settings)
      }
      return h('div', { className: 'option volume' }, h('label', {}, label, bar))
    }
    show(
      '',
      back,
      h('h2', {}, TEXT.options),
      volume('music', TEXT.music),
      volume('effects', TEXT.effects),
      toggle('light', TEXT.light, TEXT.lightHelp),
      toggle('reducedMotion', TEXT.reducedMotion),
      toggle('showFps', TEXT.showFps),
      // Só no início: abrir o teste recarrega a página.
      ...(fromHome && actions.cloud ? [button(TEXT.cloud, () => cloud(() => options(back, true)))] : []),
      ...(fromHome ? [button(TEXT.bench, actions.bench)] : []),
      button(TEXT.back, back, 'main'),
    )
  }

  function cloud(back: () => void) {
    const service = actions.cloud!
    const again = () => cloud(back)
    const code = service.code()
    if (!code) {
      const create = button(TEXT.cloudCreate, async () => {
        const here = still()
        create.disabled = true
        await service.create()
        if (here()) again()
      }, 'main')
      show('', back, h('h2', {}, TEXT.cloud), h('p', {}, TEXT.cloudOff), create, button(TEXT.cloudHave, () => join(again)), button(TEXT.back, back, 'quiet'))
      return
    }
    const copy = button(TEXT.cloudCopy, async () => {
      // Sem permissão para copiar, o código continua na tela para selecionar.
      await navigator.clipboard?.writeText(code).then(() => (copy.textContent = TEXT.cloudCopied), () => {})
    }, 'main')
    show(
      '',
      back,
      h('h2', {}, TEXT.cloudYours),
      h('p', { className: 'code' }, code),
      h('p', { className: 'small' }, TEXT.cloudKeep),
      h('p', { role: 'status' }, TEXT.cloudState[service.state()]),
      copy,
      button(TEXT.cloudForget, async () => {
        const here = still()
        await service.forget()
        if (here()) again()
      }),
      button(TEXT.cloudErase, () => confirmErase(again), 'danger'),
      button(TEXT.back, back, 'quiet'),
    )
  }

  function join(back: () => void) {
    const field = h('input', { type: 'text', className: 'code', ariaLabel: TEXT.cloudType, placeholder: '7K2M-PX49-QH3T', autocomplete: 'off', spellcheck: false, maxLength: 20 })
    const status = h('p', { role: 'status' })
    const go = button(TEXT.cloudJoin, async () => {
      const code = readCode(field.value)
      if (!code) return void (status.textContent = TEXT.cloudErrors.formato)
      const here = still()
      go.disabled = true
      status.textContent = TEXT.cloudWait
      const result = await actions.cloud!.join(code).catch(() => 'sem-rede' as const)
      go.disabled = false
      if (result === 'ok') {
        if (here() || atHome) actions.reload()
      } else status.textContent = TEXT.cloudErrors[result]
    }, 'main')
    field.onkeydown = (e) => {
      if (e.key === 'Enter') go.click()
    }
    show('', back, h('h2', {}, TEXT.cloudType), field, status, go, button(TEXT.back, back, 'quiet'))
    field.focus()
  }

  function confirmErase(back: () => void) {
    const status = h('p', { role: 'status' })
    const yes = button(TEXT.cloudErase, async () => {
      const here = still()
      yes.disabled = true
      if (await actions.cloud!.erase()) return void (here() && back())
      yes.disabled = false
      status.textContent = TEXT.cloudEraseFailed
    }, 'danger')
    show('', back, h('h2', {}, TEXT.cloudEraseTitle), h('p', {}, TEXT.cloudEraseHelp), status, button(TEXT.back, back, 'main'), yes)
  }

  /** Dois aparelhos mudaram o mesmo jogo. Quem escolhe é a pessoa; voltar deixa para depois. */
  function conflict({ slot, local, cloud, choose }: Conflict, back: () => void) {
    const status = h('p', { role: 'status' })
    const side = (key: 'aparelho' | 'nuvem', data: SaveV2) => {
      const el = button('', async () => {
        const buttons = [...panel.querySelectorAll('button')]
        for (const b of buttons) b.disabled = true
        // Até gravar, não dá para voltar e abrir o jogo que está sendo trocado.
        onEscape = () => {}
        try {
          await choose(key)
          actions.reload()
        } catch {
          for (const b of buttons) b.disabled = false
          onEscape = back
          status.textContent = TEXT.conflictFailed
        }
      })
      const when = new Date(data.savedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
      el.append(h('strong', {}, TEXT.conflictSide[key]), h('br'), TEXT.conflictInfo(data.player.level, TEXT.places[data.at.map], when))
      return el
    }
    show('', back, h('h2', {}, TEXT.conflictTitle(slot)), h('p', {}, TEXT.conflict), side('aparelho', local), side('nuvem', cloud), status, button(TEXT.back, back, 'quiet'))
    settle()
  }

  function pause() {
    show(
      '',
      actions.resume,
      h('h2', {}, TEXT.paused),
      button(TEXT.resume, actions.resume, 'main'),
      button(TEXT.options, () => options(pause)),
      button(TEXT.quit, actions.quit),
    )
  }

  /** Esta tela abre sozinha: quem já ia tocar em outra coisa não escolhe sem querer. */
  function settle() {
    const here = still()
    const buttons = [...panel.querySelectorAll('button')]
    for (const b of buttons) b.disabled = true
    setTimeout(() => {
      if (!here()) return
      for (const b of buttons) b.disabled = false
      panel.querySelector<HTMLElement>('.main')?.focus({ preventScroll: true })
    }, 700)
  }

  function travel(from: MapId, places: MapId[], go: (to: MapId) => void) {
    show(
      '',
      actions.resume,
      h('h2', {}, TEXT.travelTitle),
      ...places.map((id) => {
        const el = button(id === from ? TEXT.travelHere(TEXT.places[id]) : TEXT.places[id], () => go(id), id === from ? '' : 'main')
        el.disabled = id === from
        return el
      }),
      button(TEXT.back, actions.resume, 'quiet'),
    )
    panel.querySelector<HTMLElement>('button:enabled')?.focus({ preventScroll: true })
  }

  /** O fim da jornada: a criatura ao lado do tamanho com que começou. */
  function finale({ now, then, scale, sum }: Finale) {
    show(
      '',
      actions.resume,
      h('h2', {}, TEXT.finaleTitle),
      h('div', { className: 'finale' }, h('img', { className: 'now', src: now, alt: TEXT.finaleNow }), h('img', { className: 'then', src: then, alt: TEXT.finaleThen })),
      h('p', {}, TEXT.finaleStart),
      h('p', {}, sum),
      button(TEXT.finaleGo, actions.resume, 'main'),
    )
    panel.style.setProperty('--then', String(scale))
    settle()
  }

  function quitFailed() {
    show(
      '',
      pause,
      h('h2', {}, TEXT.quitFailedTitle),
      h('p', {}, TEXT.quitFailed),
      button(TEXT.back, pause, 'main'),
      button(TEXT.quitUnsaved, actions.leaveUnsaved, 'danger'),
    )
  }

  return {
    home,
    conflict,
    /** A tela inicial está aberta, sem outra por cima? */
    atHome: () => !layer.hidden && atHome,
    pause,
    travel,
    finale,
    quitFailed,
    hide() {
      turn++
      layer.hidden = true
      panel.replaceChildren()
      onEscape = null
    },
    /** Volta uma tela, se houver para onde. */
    escape(): boolean {
      if (layer.hidden || !onEscape) return false
      onEscape()
      return true
    },
  }
}
