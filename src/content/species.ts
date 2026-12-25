import type { SpeciesDef, SpeciesId } from '../core/types'

export const SPECIES: Record<SpeciesId, SpeciesDef> = {
  pingo: {
    id: 'pingo',
    role: 'presa',
    radius: [0.15, 0.45],
    speedFactor: 0.7,
    diet: 'algas',
    sight: 3.5,
    body: {
      length: 0.8,
      width: 1.2,
      color1: '#5fc8f2',
      color2: '#c9f1ff',
      pattern: 'liso',
      parts: [
        { uid: 1, part: 'filtro', at: { on: 'edge', angle: 0 }, rot: 0, scale: 1, item: null },
        { uid: 2, part: 'olho', at: { on: 'back', x: 0.45, y: 0.4 }, rot: 0, scale: 1.3, item: null },
        { uid: 3, part: 'cauda', at: { on: 'edge', angle: Math.PI }, rot: 0, scale: 0.8, item: null },
      ],
    },
  },
  virgula: {
    id: 'virgula',
    role: 'presa',
    radius: [0.3, 0.9],
    speedFactor: 0.7,
    diet: 'algas',
    sight: 6,
    body: {
      length: 1.2,
      width: 0.85,
      color1: '#a87cf0',
      color2: '#e6d2ff',
      pattern: 'listras',
      parts: [
        { uid: 1, part: 'filtro', at: { on: 'edge', angle: 0 }, rot: 0, scale: 1, item: null },
        { uid: 2, part: 'olho', at: { on: 'back', x: 0.55, y: 0.42 }, rot: 0, scale: 1, item: null },
        { uid: 3, part: 'cauda', at: { on: 'edge', angle: Math.PI }, rot: 0, scale: 1.3, item: null },
        { uid: 4, part: 'nadadeira', at: { on: 'edge', angle: 1.5 }, rot: 0, scale: 0.9, item: null },
      ],
    },
  },
  bocarra: {
    id: 'bocarra',
    role: 'gigante',
    radius: [3.6, 3.6],
    speedFactor: 0.8,
    turnFactor: 0.2,
    diet: 'carne',
    sight: 13,
    body: {
      length: 1.1,
      width: 1.15,
      color1: '#2f7f78',
      color2: '#9fd8a0',
      pattern: 'pintas',
      parts: [
        { uid: 1, part: 'mandibula', at: { on: 'edge', angle: 0 }, rot: 0, scale: 1.4, item: null },
        { uid: 2, part: 'olho', at: { on: 'back', x: 0.55, y: 0.5 }, rot: 0, scale: 0.7, item: null },
        { uid: 3, part: 'cauda', at: { on: 'edge', angle: Math.PI }, rot: 0, scale: 1.1, item: null },
        { uid: 4, part: 'nadadeira', at: { on: 'edge', angle: 1.2 }, rot: 0, scale: 1.2, item: null },
        { uid: 5, part: 'nadadeira', at: { on: 'edge', angle: 1.9 }, rot: 0, scale: 1, item: null },
      ],
    },
  },
}
