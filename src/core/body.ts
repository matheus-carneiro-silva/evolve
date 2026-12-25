import type { BodyPlan } from './types'

/** Corpo fixo da etapa 1: tromba para comer algas e presas, dois olhos e uma cauda. */
export const STARTER_BODY: BodyPlan = {
  length: 1,
  width: 1,
  color1: '#ff8a5c',
  color2: '#ffd98a',
  pattern: 'listras',
  parts: [
    { uid: 1, part: 'tromba', at: { on: 'edge', angle: 0 }, rot: 0, scale: 1 },
    { uid: 2, part: 'olho', at: { on: 'back', x: 0.5, y: 0.38 }, rot: 0, scale: 1 },
    { uid: 3, part: 'cauda', at: { on: 'edge', angle: Math.PI }, rot: 0, scale: 1 },
    { uid: 4, part: 'nadadeira', at: { on: 'edge', angle: 1.35 }, rot: 0, scale: 1 },
  ],
}
