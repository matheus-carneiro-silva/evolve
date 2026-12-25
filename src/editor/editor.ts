import { BALANCE } from '../content/balance'
import { PARTS } from '../content/parts'
import { edgeNormal, isPaired } from '../core/body'
import { STARTERS } from '../core/items'
import { deriveStats } from '../core/stats'
import type { BodyPlan, Item, PlacedPart, PlayerState, Stats, Vec2 } from '../core/types'
import { buyFor, lacking, missing, needsOf, validateBuild } from '../core/validate'
import { traitsOf } from '../core/tree'
import { angleDelta, clamp } from '../core/vec'
import { editorCamera } from '../render/editor-view'
import type { EditorView } from '../render/editor-view'
import type { GameRenderer } from '../render/scene'
import { h } from '../ui/dom'
import { createBagPanel } from '../ui/bag-panel'
import { describeChange, lackText, nameOf, needText } from '../ui/describe'
import type { Offer } from '../ui/describe'
import { createEditorPanel } from '../ui/editor-panel'
import type { Mode, Tab } from '../ui/editor-panel'
import { TEXT } from '../ui/strings'
import { createTreePanel } from '../ui/tree-panel'
import { apply, bestSpot, spotPoint } from './actions'
import type { EditAction } from './actions'
import { buy, canMelt, draftDna, newDraft, sell, settle } from './draft'
import type { Draft } from './draft'
import { createDrag } from './drag'
import { History } from './history'
import { snap } from './snap'

export interface EditorDeps {
  root: HTMLElement
  renderer: Pick<GameRenderer, 'drawEditor' | 'picture'>
  player: PlayerState
  onLeave(next: PlayerState): void
  onTest(next: PlayerState): void
}

/** Quanto a peça aparece acima do dedo, para ele não a esconder. */
const LIFT = 48
/** Distância, em pixels, para arrancar uma peça do corpo. */
const PULL = 64
const HANDLE = 0.95
const STEP_TURN = Math.PI / 12

/** Montagem da criatura. Trabalha num rascunho; corpo, peças e passivas de verdade só mudam ao sair. */
export function openEditor({ root, renderer, player, onLeave, onTest }: EditorDeps) {
  const before = { body: player.body, tree: player.tree }
  let work: Draft = newDraft(player)
  const history = new History(work)
  let body = work.body
  let mode: Mode = 'corpo'
  /** Corpo mostrado durante um arrasto, antes de valer. */
  let draft: BodyPlan | null = null
  let loose: EditorView['loose'] = null
  let selected: number | null = null
  let change = ''
  let tab: Tab = 'boca'

  const statsOf = (b: BodyPlan): Stats => deriveStats({ ...player, tree: work.tree, body: b })
  const itemOf = (uid: number | null) => player.items.find((i) => i.uid === uid) ?? null
  const shown = () => draft ?? body
  const drag = createDrag()

  /** O que falta para usar a peça com a árvore de agora. */
  const lackOf = ({ part, item }: Offer, scale = 1) => missing(needsOf(part, item, scale), traitsOf(work.tree))

  const bagPanel = createBagPanel(
    {
      use(item) {
        mode = 'corpo'
        tab = PARTS[item.part].group
        commit(replacing(item), 'new')
      },
      tree: (item) => aim({ part: item.part, item }),
      favorite(item) {
        // Vale na hora: só protege, não muda a montagem.
        player.items = player.items.map((i) => (i.uid === item.uid ? { ...i, favorite: !i.favorite } : i))
        // Refazer não pode derreter o que acabou de ser protegido.
        history.forgetFuture()
        refresh()
      },
      melt(item) {
        if (canMelt(player, work, item.uid)) step({ ...work, melted: [...work.melted, item.uid] })
        refresh()
      },
    },
    (item) => renderer.picture(item.part, item.tier),
  )
  const treePanel = createTreePanel({
    buy: (ids) => passives(buy(player, work, ids)),
    sell: (id) => passives(sell(work, id)),
    reset: () => passives({ ...work, tree: [] }),
    done: () => show('corpo'),
  })

  const panel = createEditorPanel(
    root,
    {
      leave,
      test: () => onTest(settle(player, work)),
      undo: () => travel(history.undo()),
      redo: () => travel(history.redo()),
      tab(next) {
        tab = next
        if (next === 'corpo') selected = null
        refresh()
      },
      mode: show,
      solve() {
        const [first] = lacking(settle(player, work), body, before)
        if (first) aim({ part: first.part.part, item: first.item }, first.part.scale)
      },
      offerDown: (e, offer) => drag.begin(e, carry(offer)),
      offerTap(offer) {
        if (drag.swallow()) return
        if (Object.keys(lackOf(offer)).length) aim(offer)
        else commit(place(body, offer, bestSpot(body, offer.part)), 'new')
      },
      scale: (by) => adjust((p) => ({ scale: Math.round((p.scale + by) * 100) / 100 })),
      turn: (by) => adjust((p) => ({ rot: p.rot + by * STEP_TURN })),
      remove: () => selected !== null && commit(apply(body, { do: 'tirar', uid: selected }), null),
      body(next, done) {
        const edited = apply(body, { do: 'corpo', ...next })
        if (done) return commit(edited, null)
        draft = edited
        panel.preview(statsOf(edited))
      },
    },
    ({ part, item }) => renderer.picture(part, item?.tier ?? 'comum'),
    { bolsa: bagPanel.el, arvore: treePanel.el },
  )

  function show(next: Mode) {
    drag.cancel()
    treePanel.aim(null)
    mode = next
    refresh()
  }

  /** Abre a árvore com o caminho para usar a peça. */
  function aim(offer: Offer, scale = 1) {
    const ids = buyFor(work.tree, needsOf(offer.part, offer.item, scale))
    drag.cancel()
    mode = 'arvore'
    refresh()
    treePanel.aim({ name: nameOf(offer), ids })
  }

  function step(next: Draft) {
    if (next === work) return
    history.push(next)
    work = next
    body = next.body
  }

  function passives(next: Draft) {
    step(next)
    refresh()
  }

  /** O corpo com esta peça guardada no lugar da igual que estiver em uso. */
  function replacing(item: Item): BodyPlan {
    const old = body.parts.find((p) => p.part === item.part)
    const base = old ? apply(body, { do: 'tirar', uid: old.uid }) : body
    return place(base, { part: item.part, item }, old ? old.at : bestSpot(base, item.part))
  }

  /** Só cabe uma habilidade: a nova toma o lugar da antiga. */
  function place(from: BodyPlan, { part, item }: Offer, at: PlacedPart['at']): BodyPlan {
    const old = PARTS[part].group === 'habilidade' && from.parts.find((p) => PARTS[p.part].group === 'habilidade')
    const base = old ? apply(from, { do: 'tirar', uid: old.uid }) : from
    return apply(base, { do: 'pôr', part, item: item?.uid ?? null, at })
  }

  /** Faz valer um corpo novo. `pick` é a peça a deixar escolhida. */
  function commit(next: BodyPlan, pick: number | 'new' | null) {
    draft = loose = null
    if (next !== body) {
      change = describeChange(statsOf(body), statsOf(next))
      step({ ...work, body: next })
    }
    selected = pick === 'new' ? body.parts.at(-1)!.uid : pick
    refresh()
  }

  function travel(to: Draft | null) {
    if (!to) return
    drag.cancel()
    draft = loose = null
    work = to
    body = to.body
    change = ''
    if (!body.parts.some((p) => p.uid === selected)) selected = null
    refresh()
  }

  function adjust(edit: (p: PlacedPart) => { rot?: number; scale?: number }) {
    const p = body.parts.find((q) => q.uid === selected)
    if (p) commit(apply(body, { do: 'ajustar', uid: p.uid, ...edit(p) }), p.uid)
  }

  const camera = () => {
    const { x, y, width, height } = panel.stage.getBoundingClientRect()
    return editorCamera({ x, y, w: width, h: height })
  }

  function preview(next: BodyPlan) {
    draft = next
    panel.preview(statsOf(next))
  }
  const undoDrag = () => {
    draft = loose = null
    refresh()
  }

  /** Leva uma peça da bandeja ou uma que já está no corpo (`held`). */
  function carry(offer: Offer, held?: { uid: number; side: number; from: Vec2 }) {
    const uid = held?.uid ?? null
    const base = uid === null ? body : apply(body, { do: 'tirar', uid })
    let landed: BodyPlan | null = null
    return {
      ...(uid === null ? { scrolls: innerWidth > innerHeight ? ('y' as const) : ('x' as const) } : {}),
      move(px: Vec2, touch: boolean) {
        const { toBody, toScreen } = camera()
        const lift = { x: 0, y: touch ? -LIFT : 0 }
        // A peça do corpo sai de onde está, sem pular para cima do dedo.
        const moved = held ? Math.hypot(px.x - held.from.x, px.y - held.from.y) : Infinity
        if (held) {
          const spot = spotPoint(body, body.parts.find((p) => p.uid === held.uid)!.at)
          const start = toScreen({ x: spot.x, y: spot.y * held.side })
          const stay = Math.max(0, 1 - moved / PULL)
          lift.x = (start.x - held.from.x) * stay
          lift.y = lift.y * (1 - stay) + (start.y - held.from.y) * stay
        }
        const point = toBody({ x: px.x + lift.x, y: px.y + lift.y })
        const at = snap(body, offer.part, point)
        landed = at && (uid === null ? place(body, offer, at) : apply(body, { do: 'mover', uid, at } satisfies EditAction))
        // Solta perto de onde estava, ela fica: só um puxão de verdade tira.
        if (!landed && moved < PULL) landed = body
        loose = landed ? null : { part: offer.part, tier: offer.item?.tier ?? 'comum', point }
        preview(landed ?? base)
      },
      drop() {
        if (landed) commit(landed, uid ?? 'new')
        else commit(base, null)
      },
      cancel: undoDrag,
    }
  }

  /** Puxar a alça gira a peça e muda o tamanho. */
  function stretch(uid: number) {
    const p = body.parts.find((q) => q.uid === uid)!
    let next = body
    return {
      move(px: Vec2) {
        const point = camera().toBody(px)
        const from = spotPoint(body, p.at)
        const [dx, dy] = [point.x - from.x, point.y - from.y]
        const out = p.at.on === 'edge' ? edgeNormal(body, p.at.angle) : 0
        next = apply(body, {
          do: 'ajustar',
          uid,
          scale: Math.hypot(dx, dy) / HANDLE,
          ...(turns(p) ? { rot: angleDelta(out, Math.atan2(dy, dx)) } : {}),
        })
        preview(next)
      },
      drop: () => commit(next, uid),
      cancel: undoDrag,
    }
  }
  const turns = (p: PlacedPart) => p.at.on === 'edge' && p.part !== 'olho'

  panel.handle.onpointerdown = (e) => {
    if (selected !== null) drag.begin(e, stretch(selected))
  }
  panel.stage.onclick = () => {
    if (drag.swallow()) return
    selected = null
    refresh()
  }

  /** Um botão invisível em cima de cada peça: serve para o dedo, o mouse, o teclado e o leitor de tela. */
  let spots: { el: HTMLElement; uid: number; side: number }[] = []
  function layoutSpots() {
    spots = body.parts.flatMap((p) =>
      (isPaired(p) ? [1, -1] : [1]).map((side) => {
        const offer = { part: p.part, item: itemOf(p.item) }
        const el = h('button', { type: 'button', ariaLabel: PARTS[p.part].name, tabIndex: side > 0 ? 0 : -1 })
        el.onpointerdown = (e) => drag.begin(e, carry(offer, { uid: p.uid, side, from: { x: e.clientX, y: e.clientY } }))
        el.onclick = () => {
          if (drag.swallow()) return
          if (selected !== p.uid) change = ''
          selected = p.uid
          if (tab === 'corpo') tab = PARTS[p.part].group
          refresh()
        }
        return { el, uid: p.uid, side }
      }),
    )
    panel.spots.replaceChildren(...spots.map((s) => s.el))
  }

  let laid: BodyPlan | null = null
  function refresh() {
    const own = body.parts.find((p) => p.uid === selected)
    const now = settle(player, work)
    const [error] = validateBuild(now, body, before)
    const used = new Set(body.parts.map((p) => p.item))
    const offers = [
      ...STARTERS.map((part): Offer => ({ part, item: null })),
      ...now.items.filter((i) => !used.has(i.uid)).map((item): Offer => ({ part: item.part, item })),
    ].filter((o) => PARTS[o.part].group === tab)
    if (mode === 'bolsa')
      bagPanel.show(
        now.items
          .filter((i) => !used.has(i.uid))
          .map((item) => {
            const offer = { part: item.part, item }
            const lack = lackOf(offer)
            return {
              item,
              needs: needText(needsOf(item.part, item, 1)),
              lack: Object.keys(lack).length ? lackText(lack) : '',
              compare: describeChange(statsOf(body), statsOf(replacing(item))),
              melts: canMelt(player, work, item.uid),
            }
          }),
      )
    treePanel.show({ tree: work.tree, dna: draftDna(player, work) })
    panel.show({
      mode,
      dna: draftDna(player, work),
      body,
      stats: statsOf(body),
      tab,
      offers: offers.map((offer) => {
        const lack = lackOf(offer)
        return { offer, lack: Object.keys(lack).length ? lackText(lack) : '' }
      }),
      selected: own ? { offer: { part: own.part, item: itemOf(own.item) }, turns: turns(own), change } : null,
      problem: error ? TEXT.problems[error](body.parts.length - BALANCE.basePartLimit - player.level) : null,
      solvable: error === 'falta-requisito',
      canUndo: history.canUndo,
      canRedo: history.canRedo,
    })
    if (mode !== 'corpo') return
    if (laid !== body) {
      const focused = spots.find((s) => s.el === document.activeElement)?.uid
      layoutSpots()
      spots.find((s) => s.uid === focused)?.el.focus({ preventScroll: true })
      laid = body
    }
    follow()
  }

  /** Põe botões e alça em cima das peças desenhadas. */
  function follow() {
    const { toScreen } = camera()
    const now = shown()
    const move = (el: HTMLElement, p: Vec2) => (el.style.transform = `translate(${p.x - 22}px, ${p.y - 22}px)`)
    for (const { el, uid, side } of spots) {
      const p = now.parts.find((q) => q.uid === uid)
      el.classList.toggle('on', uid === selected)
      if (!p) continue
      const at = spotPoint(now, p.at)
      move(el, toScreen({ x: at.x, y: at.y * side }))
    }
    const own = now.parts.find((p) => p.uid === selected)
    panel.handle.hidden = !own
    if (!own) return
    const at = spotPoint(now, own.at)
    const a = own.at.on === 'edge' ? edgeNormal(now, own.at.angle) + own.rot : Math.PI / 4
    const far = HANDLE * own.scale
    // Num corpo comprido a alça sairia da tela.
    const r = panel.stage.getBoundingClientRect()
    const p = toScreen({ x: at.x + Math.cos(a) * far, y: at.y + Math.sin(a) * far })
    move(panel.handle, { x: clamp(p.x, r.left + 22, r.right - 22), y: clamp(p.y, r.top + 22, r.bottom - 22) })
  }

  function leave() {
    const next = settle(player, work)
    if (validateBuild(next, body, before).length) return
    close()
    onLeave(next)
  }
  function close() {
    drag.dispose()
    panel.layer.remove()
  }

  refresh()
  return {
    draw(seconds: number) {
      // As outras telas cobrem a criatura.
      if (mode !== 'corpo') return
      const { x, y, width, height } = panel.stage.getBoundingClientRect()
      follow()
      renderer.drawEditor({ body: shown(), items: player.items, loose, area: { x, y, w: width, h: height } }, seconds)
    },
    /** Botão voltar: solta o que estiver na mão, depois tira a escolha, depois sai. */
    back() {
      if (drag.active) return drag.cancel()
      if (mode === 'arvore' && treePanel.back()) return
      if (mode !== 'corpo') return show('corpo')
      if (selected === null) return leave()
      selected = null
      refresh()
    },
    visible(on: boolean) {
      drag.cancel()
      panel.layer.hidden = !on
      if (on) refresh()
    },
    interrupt() {
      drag.cancel()
      treePanel.interrupt()
    },
    close,
  }
}
