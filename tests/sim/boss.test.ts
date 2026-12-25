import { describe, expect, test } from 'vitest'
import { GOTA } from '../../src/content/maps/gota'
import { STARTER_BODY } from '../../src/core/body'
import { step } from '../../src/core/step'
import type { BodyPlan, Item, PartId } from '../../src/core/types'
import { deriveStats } from '../../src/core/stats'
import { validateBuild } from '../../src/core/validate'
import { apply, bestSpot } from '../../src/editor/actions'
import { newWorld } from '../helpers/world'
import { fightBoss } from './bot'

/** Montagens que uma pessoa teria no nível 5, só com peças comuns. */
const BUILDS: Record<string, { parts: PartId[]; tree: string[] }> = {
  'herbívoro com espinho e placa': { parts: ['espinho', 'placa'], tree: ['m-c1', 'm-c2'] },
  'carnívoro com mandíbula': { parts: ['mandibula', 'nadadeira'], tree: ['m-c1', 't-c1'] },
  'onívoro com tromba e espinho': { parts: ['tromba', 'espinho'], tree: ['n-c1'] },
}
describe.each(Object.entries(BUILDS))('%s', (_, { parts, tree }) => {
  test('vence o Bolhão em até três tentativas', () => {
    const items: Item[] = parts.map((part, i) => ({ uid: i + 1, part, tier: 'comum', bonuses: [], favorite: false, keep: false }))
    const mouth = parts.some((p) => p === 'mandibula' || p === 'tromba')
    let body: BodyPlan = mouth ? { ...STARTER_BODY, parts: STARTER_BODY.parts.slice(1) } : STARTER_BODY
    for (const item of items) body = apply(body, { do: 'pôr', part: item.part, item: item.uid, at: bestSpot(body, item.part) })
    expect(validateBuild({ items, level: 5, tree }, body)).toEqual([])
    expect(deriveStats({ body, items, tree }).life).toBe(100)
    const report = [1, 2, 3, 4, 5].map((seed) => {
      const w = newWorld({ level: 5, growth: 540, dnaEarned: 400, items, tree, body }, GOTA, seed)
      w.player.pos = { x: 92, y: 28 }
      let deaths = 0
      while (w.boss && w.tick < 60 * 240)
        for (const e of step(w, fightBoss(w)))
          if (e.type === 'respawned') {
            deaths++
            w.player.pos = { x: 92, y: 28 }
          }
      return { deaths, seconds: Math.round(w.tick / 60), won: !w.boss }
    })
    // Uma luta azarada em cinco é aceitável; duas já seria difícil demais.
    expect(report.filter((r) => r.won && r.deaths <= 2).length, JSON.stringify(report)).toBeGreaterThanOrEqual(4)
    for (const r of report) expect(r.seconds, JSON.stringify(report)).toBeGreaterThan(20)
  })
})
