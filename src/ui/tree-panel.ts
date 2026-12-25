import { TREE } from '../content/tree'
import { CENTER, dependents, pathTo, traitsOf, treeCost } from '../core/tree'
import type { StatId, Trait, TreeNode, Vec2 } from '../core/types'
import { dist } from '../core/vec'
import { openingView, pan, pinch, reveal, toScreen, zoomAt } from '../editor/tree-view'
import type { View } from '../editor/tree-view'
import { effectText } from './describe'
import { createQuiet, h } from './dom'
import { TEXT } from './strings'

export interface TreeState {
  tree: readonly string[]
  dna: number
}
/** O que comprar para poder usar uma peça. */
export interface Goal {
  name: string
  ids: string[]
}
interface TreeActions {
  buy(ids: string[]): void
  sell(id: string): void
  reset(): void
  /** Voltar à montagem, com a peça já liberada. */
  done(): void
}

const SVG = 'http://www.w3.org/2000/svg'
function s(tag: string, attrs: Record<string, string | number>, ...kids: Element[]) {
  const el = document.createElementNS(SVG, tag)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v))
  el.append(...kids)
  return el
}
const label = (text: string, attrs: Record<string, string | number>) => {
  const el = s('text', attrs)
  el.textContent = text
  return el
}

/** Cada região tem a sua forma, além da cor. */
function outline(region: Trait, r: number): string {
  if (region === 'nucleo') return `M${r} 0A${r} ${r} 0 1 1 ${-r} 0A${r} ${r} 0 1 1 ${r} 0Z`
  const sides = region === 'membrana' ? 6 : 4
  const size = region === 'membrana' ? r * 1.08 : r * 1.2
  const point = (i: number) => `${size * Math.cos((i * 2 * Math.PI) / sides)} ${size * Math.sin((i * 2 * Math.PI) / sides)}`
  return `M${Array.from({ length: sides }, (_, i) => point(i)).join('L')}Z`
}
const RADIUS: Record<TreeNode['kind'], number> = { pequeno: 0.3, notavel: 0.42, mutacao: 0.48 }
const ICON: Record<StatId, string> = { velocidade: '»', giro: '↻', visao: '◉', rendimento: '✚', alcance: '◡', duracaoJato: '≋', recargaJato: '≋' }
const REGION_AT: Record<Trait, Vec2> = { membrana: { x: 0, y: -10.1 }, motilidade: { x: 7.4, y: 8.4 }, nucleo: { x: -7.4, y: 8.4 } }

function icon({ kind, later, effects: [e] }: TreeNode): string {
  if (later) return '·'
  if (kind !== 'pequeno') return kind === 'notavel' ? '★' : '✦'
  if (!e || 'rule' in e) return ''
  return 'trait' in e ? `+${e.add}` : ICON[e.stat]
}

/** Quanto o dedo pode tremer num toque, e a que distância do nó ele ainda vale. */
const SLOP = 10
const TOUCH = 24

export function createTreePanel(on: TreeActions) {
  let state: TreeState = { tree: [], dna: 0 }
  let selected: string | null = null
  let goal: Goal | null = null
  let view: View | null = null
  const quiet = createQuiet()

  const nodes = Object.values(TREE)
  const edges = nodes.flatMap((n) =>
    n.links
      .filter((l) => l === CENTER || l < n.id)
      .map((l) => {
        const to = l === CENTER ? { x: 0, y: 0 } : TREE[l]!.at
        return { a: n.id, b: l, el: s('line', { x1: n.at.x, y1: n.at.y, x2: to.x, y2: to.y }) }
      }),
  )
  const spots = nodes.map((n, i) => {
    const el = s(
      'g',
      { transform: `translate(${n.at.x} ${n.at.y})`, tabindex: i ? -1 : 0, role: 'button', 'data-id': n.id },
      s('path', { d: outline(n.region, RADIUS[n.kind]) }),
      label(icon(n), { dy: '0.35em' }),
    ) as SVGGElement
    el.addEventListener('click', (e) => {
      // Leitor de tela e teclado; o dedo e o mouse passam pelos gestos.
      if ((e as MouseEvent).detail === 0) enter(n.id)
    })
    el.addEventListener('keydown', (e) => key(e as KeyboardEvent, n))
    el.addEventListener('focus', () => {
      // Tab entra na árvore uma vez só; as setas andam dentro dela.
      for (const p of spots) p.el.setAttribute('tabindex', p.n === n ? '0' : '-1')
      if (el.matches(':focus-visible')) look(n.id)
    })
    return { n, i, el }
  })
  const world = s(
    'g',
    { class: 'tree-world' },
    ...edges.map((e) => e.el),
    s('circle', { class: 'tree-center', r: 0.5 }),
    ...(Object.entries(REGION_AT) as [Trait, Vec2][]).map(([t, at]) => label(TEXT.traits[t], { class: `region ${t}`, x: at.x, y: at.y })),
    ...spots.map((p) => p.el),
  )
  const svg = s('svg', { 'aria-label': TEXT.views.arvore, role: 'group' }, world)
  const area = h('div', { className: 'tree-area' })
  area.append(svg)
  const card = h('div', { className: 'tree-card', role: 'status' })
  // Segurar Enter compraria e devolveria sem parar.
  card.addEventListener('keydown', (e) => {
    if (e.repeat && e.key === 'Enter') e.preventDefault()
  })
  const el = h('div', { className: 'tree' }, area, card)

  const size = () => ({ w: area.clientWidth, h: area.clientHeight })
  function place(next: View) {
    view = next
    world.setAttribute('transform', `translate(${next.x} ${next.y}) scale(${next.zoom})`)
  }
  function look(id: string) {
    if (view && size().w) place(reveal(view, TREE[id]!.at, size()))
  }
  new ResizeObserver(() => {
    if (!size().w) return
    // Girar o aparelho mantém no lugar o que estava no meio.
    if (view && last.w) place(pan(view, { x: (size().w - last.w) / 2, y: (size().h - last.h) / 2 }, size()))
    else place(openingView(size()))
    last = size()
    const at = selected ?? goal?.ids.at(-1)
    if (at) look(at)
  }).observe(area)
  let last = { w: 0, h: 0 }

  function choose(id: string | null) {
    selected = id
    if (id) goal = null
    render()
    if (id) look(id)
  }

  /** Pelo teclado, a escolha leva direto ao botão do cartão. */
  function enter(id: string) {
    choose(id)
    card.querySelector<HTMLElement>('button:enabled')?.focus()
  }

  function key(e: KeyboardEvent, n: TreeNode) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      return e.repeat ? undefined : enter(n.id)
    }
    const dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (!dir) return
    e.preventDefault()
    // O vizinho ligado que mais fica naquela direção. Os do centro são vizinhos entre si.
    const near = n.links.flatMap((l) => (l === CENTER ? nodes.filter((m) => m !== n && m.links.includes(CENTER)) : [TREE[l]!]))
    const toward = (m: TreeNode) => ((m.at.x - n.at.x) * dir[0]! + (m.at.y - n.at.y) * dir[1]!) / dist(m.at, n.at)
    const best = near.filter((m) => toward(m) > 0.2).sort((a, b) => toward(b) - toward(a))[0]
    if (best) spots.find((p) => p.n === best)!.el.focus({ preventScroll: true })
  }

  // --- gestos
  const fingers = new Map<number, Vec2>()
  let from: Vec2 | null = null
  /** Já virou arrasto ou teve dois dedos: soltar não escolhe nada. */
  let moved = false
  const at = (e: PointerEvent | WheelEvent): Vec2 => {
    const r = area.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  area.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || fingers.size === 2) return
    area.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, at(e))
    if (fingers.size === 1) [from, moved] = [at(e), false]
    else moved = true
  })
  area.addEventListener('pointermove', (e) => {
    const old = fingers.get(e.pointerId)
    if (!old || !view) return
    const now = at(e)
    if (!moved && dist(now, from!) < SLOP) return
    moved = true
    const before = [...fingers.values()]
    fingers.set(e.pointerId, now)
    const after = [...fingers.values()]
    place(
      fingers.size === 2
        ? pinch(view, before as [Vec2, Vec2], after as [Vec2, Vec2], size())
        : pan(view, { x: now.x - old.x, y: now.y - old.y }, size()),
    )
  })
  const lift = (e: PointerEvent, tap: boolean) => {
    if (!fingers.delete(e.pointerId) || !tap || moved || !view) return
    const p = at(e)
    const near = spots.map(({ n }) => ({ id: n.id, d: dist(toScreen(view!, n.at), p) })).sort((a, b) => a.d - b.d)[0]!
    choose(near.d <= Math.max(TOUCH, view.zoom * 0.55) ? near.id : null)
  }
  area.addEventListener('pointerup', (e) => lift(e, true))
  area.addEventListener('pointercancel', (e) => lift(e, false))
  area.addEventListener('wheel', (e) => {
    e.preventDefault()
    if (view) place(zoomAt(view, at(e), Math.exp(-e.deltaY / 500), size()))
  }, { passive: false })

  // --- cartão
  const act = (text: string, onclick: () => void, className = '') =>
    h('button', {
      type: 'button',
      className,
      onclick() {
        if (quiet.on) return
        quiet.start()
        const node = card.contains(document.activeElement) && spots.find((p) => p.n.id === selected)
        onclick()
        // O botão sumiu: o foco volta ao nó, ou ao que o cartão oferece agora.
        if (node) node.el.focus({ preventScroll: true })
        else card.querySelector<HTMLElement>('button:enabled')?.focus()
      },
    }, text)
  const costOf = (ids: string[]) => treeCost([...state.tree, ...ids]) - treeCost(state.tree)
  function offer(ids: string[]) {
    const cost = costOf(ids)
    const short = Math.ceil(cost - state.dna - 1e-9)
    const buy = act(TEXT.buy(cost), () => on.buy(ids), 'main')
    buy.disabled = short > 0
    return [
      ...(short > 0 ? [h('p', { className: 'lack' }, TEXT.needDna(short))] : []),
      h('div', { className: 'tree-actions' }, buy),
    ]
  }
  /** O que falta comprar para o objetivo, com o caminho até cada nó. */
  function toGoal(): string[] {
    const left: string[] = []
    for (const id of goal?.ids ?? []) left.push(...pathTo([...state.tree, ...left], id))
    return left
  }
  function describe(): Node[] {
    if (goal) {
      const left = toGoal()
      if (!left.length) return [h('strong', {}, TEXT.unlocked(goal.name)), h('div', { className: 'tree-actions' }, act(TEXT.goBody, on.done, 'main'))]
      return [h('strong', {}, TEXT.toUse(goal.name)), h('p', {}, TEXT.pathOf(left.length)), ...offer(left)]
    }
    const n = selected && TREE[selected]
    if (!n) {
      const traits = Object.entries(traitsOf(state.tree)) as [Trait, number][]
      return [
        h('p', {}, ...traits.flatMap(([t, v], i) => [i ? ' · ' : '', h('span', { className: t }, `${TEXT.traits[t]} ${v}`)])),
        h('p', {}, TEXT.treeHelp),
        ...(state.tree.length ? [h('div', { className: 'tree-actions' }, act(TEXT.resetTree, on.reset))] : []),
      ]
    }
    const effects = n.later ? TEXT.later : n.effects.map(effectText).join(' ')
    const top = [h('strong', {}, n.name), h('p', {}, `${TEXT.kinds[n.kind]}${effects}`)]
    if (n.later) return top
    if (!state.tree.includes(n.id)) {
      const path = pathTo(state.tree, n.id)
      return [...top, ...(path.length > 1 ? [h('p', {}, TEXT.pathOf(path.length))] : []), ...offer(path)]
    }
    const tied = dependents(state.tree, n.id)
    if (tied.length) return [...top, h('p', { className: 'lack' }, TEXT.tied(tied.length))]
    const back = treeCost(state.tree) - treeCost([...state.tree.filter((id) => id !== n.id)])
    return [...top, h('div', { className: 'tree-actions' }, act(TEXT.sell(back), () => on.sell(n.id)))]
  }

  function render() {
    const { tree, dna } = state
    const path = goal ? toGoal() : selected ? pathTo(tree, selected) : []
    const tied = selected && tree.includes(selected) ? dependents(tree, selected) : []
    const has = (id: string) => id === CENTER || tree.includes(id)
    for (const { n, i, el } of spots) {
      const own = tree.includes(n.id)
      const open = !own && !n.later && n.links.some(has)
      const now = own ? 'own' : n.later ? 'later' : open ? 'open' : 'far'
      const mark = `${n.region} ${n.kind} ${now}${path.includes(n.id) ? ' path' : ''}${tied.includes(n.id) ? ' tied' : ''}${n.id === selected ? ' on' : ''}`
      el.setAttribute('class', mark)
      const what = n.later ? '' : `${n.effects.map(effectText).join(' ')}, `
      el.setAttribute('aria-label', `${n.name} ${i + 1}: ${what}${TEXT.nodeState[now]}`)
    }
    for (const { a, b, el } of edges) {
      const reached = (id: string) => has(id) || path.includes(id)
      el.setAttribute('class', has(a) && has(b) ? 'own' : reached(a) && reached(b) ? 'path' : '')
    }
    card.replaceChildren(...describe())
    card.dataset.dna = String(Math.floor(dna))
  }

  return {
    el,
    show(next: TreeState) {
      state = next
      render()
    },
    /** Marca o caminho para usar uma peça, ou nada. */
    aim(next: Goal | null) {
      // O botão de comprar pode nascer debaixo do dedo que tocou na peça.
      if (next) quiet.start()
      goal = next
      selected = null
      render()
      const to = next?.ids.at(-1)
      if (to) look(to)
    },
    /** Botão voltar: solta a escolha. Devolve se havia uma. */
    back() {
      if (!selected && !goal) return false
      goal = null
      choose(null)
      return true
    },
    interrupt() {
      fingers.clear()
      moved = true
    },
  }
}
