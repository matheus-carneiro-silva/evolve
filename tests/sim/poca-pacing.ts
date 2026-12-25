import { describe, expect, test } from 'vitest'
import { isFull } from '../../src/core/abundance'
import { canEngulf, viewRadius } from '../../src/core/growth'
import { step } from '../../src/core/step'
import type { World } from '../../src/core/types'
import { dist } from '../../src/core/vec'
import { findNaN } from '../helpers/creatures'
import type { Diet } from './bot'
import { arrivedAt, evolvePoca, pocaIntent } from './poca-bot'

/** Há o que esta dieta come à vista? */
function foodInView(world: World): boolean {
  const { state, stats, player, foods, npcs, map } = world
  const near = (p: { x: number; y: number }, extra = 0) => dist(p, player.pos) < viewRadius(state.level) + extra
  return (
    foods.some((f) => stats.eats[f.kind] > 0 && near(f.pos)) ||
    (stats.eats.carne > 0 && npcs.some((c) => canEngulf(player.radius, c.radius, stats.engulf) && near(c.pos))) ||
    map.abundances.some((a) => stats.eats[a.kind === 'algas' ? 'alga' : 'carne'] > 0 && isFull(world, a) && near(a.at, a.radius))
  )
}

/** Joga do fim da Gota até o nível 10 com o Sugador vencido, e anota os marcos em minutos. */
function play(seed: number, diet: Diet) {
  const w = arrivedAt(diet, seed)
  const reached: number[] = []
  let [wins, deaths, hungry, longest, met, won, npcs, foods] = [0, 0, 0, 0, 0, 0, 0, 0]
  let bad: string | null = null
  const start = performance.now()
  while (!(won && w.state.level >= 10) && w.tick < 60 * 3600) {
    if (w.tick % 1800 === 0) bad ??= findNaN({ ...w, map: null })
    npcs = Math.max(npcs, w.npcs.length)
    foods = Math.max(foods, w.foods.length)
    hungry = foodInView(w) ? 0 : hungry + 0.1
    longest = Math.max(longest, hungry)
    const intent = pocaIntent(w, diet)
    for (let i = 0; i < 6; i++)
      for (const e of step(w, i ? { ...intent, mate: false } : intent)) {
        if (e.type === 'levelUp') reached.push(w.tick / 3600)
        if (e.type === 'playerDied') deaths++
        if (e.type === 'won') wins++
        if (e.type === 'mated') evolvePoca(w, diet)
        if (e.type === 'bossPhase' && e.phase !== 'dorme' && !met) met = w.tick
        if (e.type === 'bossDefeated') won = w.tick
      }
  }
  const { state } = w
  return {
    diet, seed, reached, end: w.tick / 3600, wins, deaths, longest, npcs, foods, bad, fight: won ? (won - met) / 60 : Infinity,
    level: state.level, dna: state.dnaEarned, passives: state.tree.length, ms: (performance.now() - start) / w.tick,
  }
}

/** Cada boca num arquivo, para rodarem ao mesmo tempo. */
export const pocaPacing = (diet: Diet, seeds: number[]) =>
  describe(`Poça com ${diet}`, () => {
    const runs = seeds.map((seed) => play(seed, diet))
    const table = runs
      .map((r) => `${r.seed}: níveis ${r.reached.map((m) => m.toFixed(1)).join(' / ')}; fim ${r.end.toFixed(1)} min; ${r.dna.toFixed(0)} DNA; ${r.passives} passivas; ${r.wins} vitórias; ${r.deaths} mortes; chefe ${r.fight.toFixed(0)} s; ${r.longest.toFixed(0)} s sem comida; ${r.npcs} criaturas; ${r.foods} comidas; ${r.ms.toFixed(2)} ms`)
      .join('\n')

    // O robô não hesita nem se perde: uma pessoa leva perto de metade a mais.
    test('chega ao 10 e vence o Sugador entre 12 e 45 minutos', () => {
      for (const r of runs) {
        expect(r.level, table).toBe(10)
        expect(r.end, table).toBeGreaterThan(12)
        expect(r.end, table).toBeLessThan(45)
        expect(r.fight, table).toBeLessThan(600)
      }
    })
    test('junta perto de 1.550 de DNA e morre pouco', () => {
      for (const r of runs) {
        expect(r.dna, table).toBeGreaterThan(1250)
        expect(r.dna, table).toBeLessThan(1900)
        expect(r.passives, table).toBeGreaterThanOrEqual(24)
        expect(r.deaths, table).toBeLessThanOrEqual(9)
      }
    })
    test('nunca fica 60 s sem comida à vista, e nada passa dos limites', () => {
      for (const r of runs) {
        expect(r.longest, table).toBeLessThan(60)
        expect(r.bad, table).toBeNull()
        expect(r.npcs, table).toBeLessThanOrEqual(60)
        expect(r.foods, table).toBeLessThanOrEqual(250)
        // Folgado de propósito: a máquina pode estar ocupada. O quadro tem 16 ms.
        expect(r.ms, table).toBeLessThan(3)
      }
    })
  })
