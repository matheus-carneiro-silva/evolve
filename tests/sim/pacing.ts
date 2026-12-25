import { describe, expect, test } from 'vitest'
import { GOTA } from '../../src/content/maps/gota'
import { STARTER_BODY } from '../../src/core/body'
import { viewRadius } from '../../src/core/growth'
import { step } from '../../src/core/step'
import { dist } from '../../src/core/vec'
import { newWorld } from '../helpers/world'
import { botIntent, evolveBot } from './bot'
import type { Diet } from './bot'

/** Joga do começo à vitória sobre o Bolhão, com o corpo inicial, e anota os marcos em minutos. */
function play(seed: number, diet: Diet) {
  const w = newWorld({ body: STARTER_BODY }, GOTA, seed)
  const reached: number[] = []
  let [wins, deaths, out, evolved, hungry, longest] = [0, 0, Infinity, Infinity, 0, 0]
  while (reached.length < 5 && w.tick < 40 * 3600) {
    if (evolved === Infinity && w.state.body.parts.some((p) => p.item !== null)) evolved = w.tick / 3600
    const intent = botIntent(w, diet)
    const sight = viewRadius(w.state.level)
    const fed = w.foods.some((f) => dist(f.pos, w.player.pos) < sight) || w.abundances.some((a) => a.phase === 'cheio' && dist({ x: 45, y: 35 }, w.player.pos) < sight + 9)
    hungry = fed ? 0 : hungry + 0.1
    longest = Math.max(longest, hungry)
    for (let i = 0; i < 6; i++)
      for (const e of step(w, intent)) {
        if (e.type === 'levelUp') reached.push(w.tick / 3600)
        if (e.type === 'playerDied') deaths++
        if (e.type === 'won') wins++
        if (e.type === 'mated') evolveBot(w, diet)
        if (e.type === 'cystOpened' && e.cyst === 'passagem') out = w.tick / 3600
      }
  }
  return { reached, wins, dna: w.state.dnaEarned, deaths, out, evolved, longest, items: w.state.items.length, passives: w.state.tree.length, mouth: w.state.body.parts.some((p) => p.part === diet) }
}

/** Cada boca num arquivo, para rodarem ao mesmo tempo. */
export const pacing = (diet: Diet) =>
  describe(`ritmo com ${diet}`, () => {
    const runs = [1, 2, 3, 4, 5].map((seed) => play(seed, diet))
    const table = runs
      .map((r) => `${r.reached.map((m) => m.toFixed(1)).join(' / ')} min; saiu ${r.out.toFixed(1)}; peça em uso ${r.evolved.toFixed(1)}; ${r.items} peças; ${r.passives} passivas; ${r.deaths} mortes; ${r.wins} vitórias; ${r.dna.toFixed(0)} DNA; ${r.longest.toFixed(0)} s sem comida; ${r.mouth}`)
      .join('\n')

    test('vence o Bolhão entre 10 e 24 minutos, e ninguém passa de 35', () => {
      const finish = runs.map((r) => r.reached[4] ?? Infinity).sort((a, b) => a - b)
      expect(finish[2], table).toBeGreaterThan(10)
      expect(finish[2], table).toBeLessThan(24)
      expect(finish[4], table).toBeLessThan(35)
    })
    test('sai do estreito, usa peça achada antes de 6 minutos e junta DNA para umas dez passivas', () => {
      for (const r of runs) {
        expect(r.out, table).toBeLessThan(15)
        expect(r.evolved, table).toBeLessThan(6)
        expect(r.items, table).toBeGreaterThanOrEqual(4)
        expect(r.dna, table).toBeGreaterThan(300)
        expect(r.dna, table).toBeLessThan(700)
        expect(r.passives, table).toBeGreaterThanOrEqual(6)
      }
    })
    test('nunca fica 40 s sem comida à vista', () => {
      for (const r of runs) expect(r.longest, table).toBeLessThan(40)
    })
  })
