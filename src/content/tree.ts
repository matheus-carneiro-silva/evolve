import type { Trait, TreeEffect, TreeNode, Vec2 } from '../core/types'

/** Desenho de uma região: lugar de cada nó, com o centro na origem e a região para a direita, e ligações. */
const SHAPE: Record<string, { at: [number, number]; links: string[] }> = {
  c1: { at: [1.5, 0], links: ['centro'] },
  c2: { at: [2.9, 0], links: ['c1'] },
  x2: { at: [2, -1.4], links: ['c1'] },
  a1: { at: [3.8, -1.2], links: ['c2'] },
  a2: { at: [4.9, -1.7], links: ['a1'] },
  a3: { at: [6.1, -1.6], links: ['a2'] },
  A: { at: [6.7, -2.9], links: ['a3'] },
  b1: { at: [3.8, 1.2], links: ['c2'] },
  b2: { at: [4.9, 1.7], links: ['b1'] },
  b3: { at: [6.1, 1.6], links: ['b2'] },
  B: { at: [6.7, 2.9], links: ['b3'] },
  d1: { at: [2.2, 1.9], links: ['c1'] },
  d2: { at: [2.9, 3], links: ['d1'] },
  d3: { at: [3.6, 4.1], links: ['d2'] },
  C: { at: [4.9, 4.6], links: ['d3'] },
  e1: { at: [7, 0], links: ['a3', 'b3'] },
  e2: { at: [8, -0.9], links: ['e1'] },
  D: { at: [9.2, -1.3], links: ['e2'] },
  x1: { at: [8, 0.9], links: ['e1'] },
  mut: { at: [9.2, 1.3], links: ['x1'] },
  mut2: { at: [8.7, 2.3], links: ['x1'] },
}
const TRAIT_NODES = ['c1', 'c2', 'a1', 'a3', 'b1', 'b3', 'd1', 'd3', 'e1', 'e2']

type Filling = [name: string, ...effects: TreeEffect[]]
const REGIONS: { id: string; trait: Trait; angle: number; next: string; nodes: Record<string, Filling> }[] = [
  {
    id: 'm',
    trait: 'membrana',
    angle: -90,
    next: 't',
    nodes: {
      a2: ['Boca ampla', { stat: 'alcance', percent: 0.08 }],
      b2: ['Boa digestão', { stat: 'rendimento', percent: 0.06 }],
      d2: ['Corpo firme', { stat: 'velocidade', percent: 0.03 }],
      x1: ['Digestão forte', { stat: 'rendimento', percent: 0.06 }],
      x2: ['Pele grossa', { stat: 'vida', percent: 0.1 }],
      A: ['Mordida larga', { stat: 'alcance', percent: 0.4, part: 'mandibula' }],
      B: ['Goela', { rule: 'triturar' }],
      C: ['Farpas', { stat: 'dano', percent: 0.4, part: 'espinho' }],
      D: ['Couraça', { stat: 'defesa', percent: 0.4, part: 'placa' }],
      mut: ['Casca viva', { rule: 'casca-viva' }],
    },
  },
  {
    id: 't',
    trait: 'motilidade',
    angle: 30,
    next: 'n',
    nodes: {
      a2: ['Curva fechada', { stat: 'giro', percent: 0.05 }],
      b2: ['Fôlego', { stat: 'recargaJato', percent: -0.08 }],
      d2: ['Remada', { stat: 'velocidade', percent: 0.04 }],
      x1: ['Remada forte', { stat: 'velocidade', percent: 0.04 }],
      x2: ['Leme', { stat: 'giro', percent: 0.05 }],
      A: ['Barbatanas mestras', { stat: 'giro', percent: 0.5, part: 'nadadeira' }],
      B: ['Jato faminto', { rule: 'jato-faminto' }],
      C: ['Cauda livre', { rule: 'cauda-livre' }],
      D: ['Deslize', { rule: 'planar' }],
      mut: ['Nado frenético', { rule: 'frenetico' }, { stat: 'vida', percent: -0.3 }],
    },
  },
  {
    id: 'n',
    trait: 'nucleo',
    angle: 150,
    next: 'm',
    nodes: {
      a2: ['Atenção', { stat: 'visao', percent: 0.08 }],
      b2: ['Boca esperta', { stat: 'alcance', percent: 0.08 }],
      d2: ['Vigília', { stat: 'visao', percent: 0.08 }],
      x1: ['Química fina', { stat: 'rendimento', percent: 0.06 }],
      A: ['Olhar aguçado', { stat: 'visao', percent: 0.5, part: 'olho' }],
      B: ['Sucção', { rule: 'sifao', part: 'tromba' }],
      C: ['Digestão fina', { stat: 'rendimento', percent: 0.25, part: 'tromba' }],
      D: ['Toxinas', { rule: 'toxinas' }],
      mut: ['Quimiotaxia', { rule: 'quimiotaxia' }, { stat: 'velocidade', percent: -0.15 }],
      mut2: ['Fotossíntese', { rule: 'fotossintese' }],
    },
  },
]
const TRAIT_NAME: Record<Trait, string> = { membrana: 'Membrana', motilidade: 'Motilidade', nucleo: 'Núcleo' }

function turned([x, y]: [number, number], degrees: number): Vec2 {
  const a = (degrees * Math.PI) / 180
  return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) }
}

function grow(): Record<string, TreeNode> {
  const tree: Record<string, TreeNode> = {}
  for (const { id: r, trait, angle, nodes } of REGIONS)
    for (const [spot, { at, links }] of Object.entries(SHAPE)) {
      const [name, ...effects]: Filling = TRAIT_NODES.includes(spot)
        ? [TRAIT_NAME[trait], { trait, add: 2 }]
        : (nodes[spot] ?? [''])
      if (!name) continue
      tree[`${r}-${spot}`] = {
        id: `${r}-${spot}`,
        name,
        region: trait,
        kind: spot.startsWith('mut') ? 'mutacao' : /^[A-D]$/.test(spot) ? 'notavel' : 'pequeno',
        at: turned(at, angle),
        links: links.map((l) => (l === 'centro' ? l : `${r}-${l}`)),
        effects,
      }
    }
  // As pontas de duas regiões vizinhas se encontram.
  for (const { id: r, next } of REGIONS) tree[`${r}-d3`]!.links.push(`${next}-a2`)
  for (const n of Object.values(tree)) for (const l of n.links) if (tree[l] && !tree[l].links.includes(n.id)) tree[l].links.push(n.id)
  return tree
}

export const TREE: Record<string, TreeNode> = grow()
