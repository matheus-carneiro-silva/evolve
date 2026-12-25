import { describe, expect, test } from 'vitest'
import { POCA } from '../../src/content/maps/poca'
import { STARTER_BODY } from '../../src/core/body'
import { newPlayer } from '../../src/core/items'
import { step } from '../../src/core/step'
import type { BodyPlan, Item, PartId } from '../../src/core/types'
import { buyFor, needsOf, validateBuild } from '../../src/core/validate'
import { createWorld } from '../../src/core/world'
import { apply, bestSpot } from '../../src/editor/actions'
import { fightSucker } from './poca-bot'

/** Montagens bem diferentes que uma pessoa teria no nível 9, só com peças comuns. */
const BUILDS: Record<string, PartId[]> = {
  'herbívoro com espinho e casca': ['espinho', 'casca', 'cilios'],
  'carnívoro com mandíbula e nadadeira': ['mandibula', 'nadadeira'],
  'onívoro com tromba e ferrão': ['tromba', 'ferrao'],
  'herbívoro só com veneno': ['veneno', 'antena'],
  'herbívoro só com choque': ['choque', 'antena'],
}

describe.each(Object.entries(BUILDS))('%s', (_, parts) => {
  test('vence o Sugador em até três tentativas', () => {
    const items: Item[] = parts.map((part, i) => ({ uid: i + 1, part, tier: 'comum', bonuses: [], favorite: false, keep: false }))
    const mouth = parts.some((p) => p === 'mandibula' || p === 'tromba')
    let body: BodyPlan = mouth ? { ...STARTER_BODY, parts: STARTER_BODY.parts.slice(1) } : STARTER_BODY
    let tree: string[] = []
    for (const item of items) {
      body = apply(body, { do: 'pôr', part: item.part, item: item.uid, at: bestSpot(body, item.part) })
      tree = [...tree, ...buyFor(tree, needsOf(item.part, item, 1))]
    }
    expect(validateBuild({ items, level: 9, tree }, body)).toEqual([])
    const report = [1, 2, 3, 4, 5].map((seed) => {
      const w = createWorld(POCA, { ...newPlayer(), level: 9, growth: 1480, dnaEarned: 1000, items, tree, body }, seed, 'p1', [], ['bolhao'])
      // Rivais não entram na arena: sem eles, a conta é a mesma e muito mais rápida.
      w.spawning = false
      const back = () => (w.player.pos = { x: POCA.boss!.at.x + 115 * Math.cos(seed + 2), y: POCA.boss!.at.y + 115 * Math.sin(seed + 2) })
      back()
      let deaths = 0
      while (w.boss && w.tick < 60 * 420) {
        for (const e of step(w, fightSucker(w))) {
          if (e.type !== 'respawned') continue
          deaths++
          back()
        }
      }
      return { deaths, seconds: Math.round(w.tick / 60), won: !w.boss }
    })
    const text = JSON.stringify(report)
    // Uma luta azarada em cinco é aceitável; duas já seria difícil demais.
    expect(report.filter((r) => r.won && r.deaths <= 2).length, text).toBeGreaterThanOrEqual(4)
    for (const r of report) expect(r.seconds, text).toBeGreaterThan(25)
  })
})
