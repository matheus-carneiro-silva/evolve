type Child = Node | string

/** Depois de uma ação, o que está debaixo do dedo muda: um toque duplo não pode valer duas vezes. */
export function createQuiet(ms = 450) {
  let until = 0
  return {
    start: () => void (until = performance.now() + ms),
    get on() {
      return performance.now() < until
    },
  }
}

/** Cria um elemento com propriedades e filhos. Texto entra sempre como texto, nunca como HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Omit<HTMLElementTagNameMap[K], 'style'>> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props)
  el.append(...children)
  return el
}
