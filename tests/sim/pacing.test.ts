import { expect, test } from 'vitest'
import { GOTA } from '../../src/content/maps/gota'
import { step } from '../../src/core/step'
import { newWorld } from '../helpers/world'
import { botIntent } from './bot'

/** Minutos simulados até cada nível, e quantas vezes morreu. */
function play(seed: number) {
  const w = newWorld({}, GOTA, seed)
  const reached: number[] = []
  let deaths = 0
  while (reached.length < 4 && w.tick < 40 * 3600) {
    const intent = botIntent(w)
    for (let i = 0; i < 6; i++)
      for (const e of step(w, intent)) {
        if (e.type === 'levelUp') reached.push(w.tick / 3600)
        if (e.type === 'playerDied') deaths++
      }
  }
  return { reached, deaths }
}

test('um robô distraído chega ao nível 5 entre 8 e 20 minutos', () => {
  const runs = [1, 2, 3, 4, 5].map(play)
  const table = runs.map((r) => `${r.reached.map((m) => m.toFixed(1)).join(' / ')} min, ${r.deaths} mortes`)
  const finish = runs.map((r) => r.reached[3] ?? Infinity).sort((a, b) => a - b)[2]!
  expect(finish, table.join('\n')).toBeGreaterThan(8)
  expect(finish, table.join('\n')).toBeLessThan(20)
}, 60_000)
