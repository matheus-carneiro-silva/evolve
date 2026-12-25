import { BALANCE } from '../content/balance'
import { PARTS } from '../content/parts'
import type { Item, PartDef } from '../core/types'
import { nameOf, rulesOf } from './describe'
import { createQuiet, h } from './dom'
import { TEXT } from './strings'

export interface BagRow {
  item: Item
  needs: string
  /** O que falta para usar; vazio quando dá. */
  lack: string
  compare: string
  melts: boolean
}
interface BagActions {
  use(item: Item): void
  tree(item: Item): void
  favorite(item: Item): void
  melt(item: Item): void
}
type Group = PartDef['group'] | 'todas'
const GROUPS: Group[] = ['todas', 'boca', 'nado', 'defesa', 'habilidade']

/** As peças guardadas, com o que cada uma pede e muda. */
export function createBagPanel(on: BagActions, picture: (item: Item) => string) {
  let group: Group = 'todas'
  let rows: BagRow[] = []
  const quiet = createQuiet()
  const list = h('div', { className: 'bag-list' })
  const filters = GROUPS.map((g) => {
    const el = h('button', { type: 'button', onclick: () => ((group = g), render()) }, TEXT.groups[g])
    return { g, el }
  })
  const el = h('div', { className: 'bag' }, h('div', { className: 'bag-filters' }, ...filters.map((f) => f.el)), list)

  function row({ item, needs, lack, compare, melts }: BagRow) {
    const act = (key: string, label: string, onclick: () => void, className = '') => {
      const b = h('button', {
        type: 'button',
        className,
        onclick() {
          // Virar DNA sobe a lista, e outra peça fica debaixo do dedo. Favoritar não estraga nada.
          if (quiet.on && key !== 'favorita') return
          if (key === 'dna') quiet.start()
          onclick()
        },
      }, label)
      b.dataset.key = `${key}-${item.uid}`
      return b
    }
    const star = act('favorita', item.favorite ? '★' : '☆', () => on.favorite(item), 'icon')
    star.ariaLabel = TEXT.favorite(nameOf({ part: item.part, item }))
    star.setAttribute('aria-pressed', String(item.favorite))
    return h(
      'article',
      { className: `bag-item ${item.tier}` },
      h('img', { src: picture(item), alt: '' }),
      h(
        'div',
        {},
        h('strong', {}, nameOf({ part: item.part, item })),
        h('small', {}, ` ${TEXT.tiers[item.tier]}`),
        h('p', {}, [compare && `${compare}.`, rulesOf({ part: item.part, item }), needs].filter(Boolean).join(' ')),
        lack ? h('p', { className: 'lack' }, `${lack[0]!.toUpperCase()}${lack.slice(1)}.`) : '',
      ),
      h(
        'div',
        { className: 'bag-actions' },
        lack ? act('arvore', TEXT.seeTree, () => on.tree(item)) : act('usar', TEXT.use, () => on.use(item), 'main'),
        melts ? act('dna', TEXT.melt(BALANCE.meltDna[item.tier]), () => on.melt(item)) : '',
        star,
      ),
    )
  }

  function render() {
    for (const f of filters) f.el.setAttribute('aria-pressed', String(f.g === group))
    const shown = rows.filter((r) => group === 'todas' || PARTS[r.item.part].group === group)
    const { scrollTop } = list
    const focus = (document.activeElement as HTMLElement | null)?.dataset?.key
    list.replaceChildren(...(shown.length ? shown.map(row) : [h('p', { className: 'bag-empty' }, rows.length ? TEXT.emptyGroup : TEXT.emptyBag)]))
    list.scrollTop = scrollTop
    if (focus) list.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus({ preventScroll: true })
  }

  return {
    el,
    show(next: BagRow[]) {
      rows = next
      render()
    },
  }
}
