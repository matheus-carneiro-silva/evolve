import { describe, expect, test } from 'vitest'
import { TREE } from '../../src/content/tree'
import { nextFloat } from '../../src/core/rng'
import { cleanTree, dependents, dnaLeft, pathTo, priceOf, traitsOf, treeCost } from '../../src/core/tree'
import { dist } from '../../src/core/vec'

const nodes = Object.values(TREE)
const traits = nodes.filter((n) => n.effects.some((e) => 'trait' in e))

describe('os nós', () => {
  test('quantidades combinadas', () => {
    const of = (kind: string) => nodes.filter((n) => n.kind === kind).length
    expect([nodes.length, of('pequeno'), of('notavel'), of('mutacao')]).toEqual([60, 44, 12, 4])
    expect(traits).toHaveLength(30)
    expect(nodes.filter((n) => n.later).map((n) => n.id).sort()).toEqual(['m-C', 'm-D', 'm-mut', 'm-x2', 'n-D', 'n-mut2', 't-mut'])
  })
  test('ligações valem nos dois sentidos e só apontam para nós que existem', () => {
    for (const n of nodes)
      for (const l of n.links) if (l !== 'centro') expect(TREE[l]!.links, `${n.id}–${l}`).toContain(n.id)
  })
  test('notáveis, mutações e os que esperam as lutas são pontas', () => {
    for (const n of nodes) if (n.kind !== 'pequeno' || n.later) expect(n.links, n.id).toHaveLength(1)
  })
  test('todo nó liberado é alcançável, e nenhum fica em cima do outro', () => {
    for (const n of nodes) expect(pathTo([], n.id).at(-1), n.id).toBe(n.later ? undefined : n.id)
    for (const a of nodes) for (const b of nodes) if (a !== b) expect(dist(a.at, b.at), `${a.id} ${b.id}`).toBeGreaterThan(1)
  })
  test('todo nó liberado faz alguma coisa e tem nome', () => {
    for (const n of nodes) {
      expect(n.name).not.toBe('')
      expect(n.effects.length > 0, n.id).toBe(!n.later)
    }
  })
})

describe('preço e caminho', () => {
  test('a enésima custa 8 + 3n, com extra de notável e mutação', () => {
    expect([priceOf(0, 'pequeno'), priceOf(1, 'pequeno'), priceOf(0, 'notavel'), priceOf(0, 'mutacao')]).toEqual([11, 14, 31, 71])
  })
  test('a ordem não muda o custo', () => {
    const small = nodes.filter((n) => n.kind === 'pequeno').slice(0, 16).map((n) => n.id)
    expect(treeCost(small)).toBe(536)
    expect(treeCost(small.reverse())).toBe(536)
    expect(treeCost(['m-A', 'm-c1'])).toBe(treeCost(['m-c1', 'm-A']))
  })
  test('caminho só com o que falta comprar', () => {
    expect(pathTo([], 't-c2')).toEqual(['t-c1', 't-c2'])
    expect(pathTo(['t-c1'], 't-c2')).toEqual(['t-c2'])
    expect(pathTo(['t-c1'], 't-c1')).toEqual([])
    expect(pathTo([], 'm-mut')).toEqual([])
    expect(pathTo([], 'nao-existe')).toEqual([])
  })
  test('quem depende de um nó', () => {
    expect(dependents(['t-c1', 't-c2'], 't-c1')).toEqual(['t-c2'])
    expect(dependents(['t-c1', 't-c2'], 't-c2')).toEqual([])
    const loop = ['t-c1', 't-c2', 't-a1', 't-a2', 't-a3', 't-e1', 't-b3', 't-b2', 't-b1']
    expect(dependents(loop, 't-a1')).toEqual([])
  })
  test('características somadas', () => {
    expect(traitsOf(['t-c1', 't-c2', 'n-c1', 't-d2'])).toEqual({ membrana: 0, motilidade: 4, nucleo: 2 })
  })
})

describe('árvore guardada', () => {
  test('tira o que não existe, repete, está solto ou ainda não chegou', () => {
    expect(cleanTree(['nao-existe', 't-a3', 't-c2', 't-c1', 't-c1', 'm-c1', 'm-x2'], 999)).toEqual(['t-c1', 'm-c1', 't-c2'])
  })
  test('sem DNA para tudo, corta até caber e continua ligada', () => {
    const kept = cleanTree(['t-c1', 't-c2', 't-a1'], 30)
    expect(kept).toEqual(['t-c1', 't-c2'])
  })
  test('nenhuma sequência de compras e devoluções cria ou perde DNA', () => {
    const rng = { state: 5 }
    const ids = nodes.map((n) => n.id)
    let tree: string[] = []
    for (let i = 0; i < 2000; i++) {
      const id = ids[Math.floor(nextFloat(rng) * ids.length)]!
      if (tree.includes(id)) {
        if (!dependents(tree, id).length) tree = tree.filter((n) => n !== id)
      } else {
        const next = [...tree, ...pathTo(tree, id)]
        if (treeCost(next) <= 540) tree = next
      }
      expect(dnaLeft({ dnaEarned: 540, tree })).toBeGreaterThanOrEqual(0)
      expect(cleanTree(tree, 540).toSorted()).toEqual(tree.toSorted())
    }
    expect(dnaLeft({ dnaEarned: 540, tree: [] })).toBe(540)
  })
})

test('centavo de arredondamento não impede a compra nem mostra DNA negativo', () => {
  const dnaEarned = 10.999999999999998
  expect(dnaLeft({ dnaEarned, tree: ['t-c1'] })).toBe(0)
  expect(cleanTree(['t-c1'], dnaEarned)).toEqual(['t-c1'])
})
