import { expect, test } from 'vitest'
import { POCA } from '../../src/content/maps/poca'
import { SPECIES } from '../../src/content/species'
import { deriveStats } from '../../src/core/stats'
import type { SpeciesId } from '../../src/core/types'
import { dist } from '../../src/core/vec'
import { createWorld } from '../../src/core/world'
import { newWorld, run } from '../helpers/world'

test('o Sugador não se encosta na borda da arena, onde a luta recomeçaria a cada tranco', () => {
  const w = createWorld(POCA, { ...newWorld().state, level: 9, growth: 1480 }, 1, 'p1', [], ['bolhao'])
  w.spawning = false
  w.rubble = []
  const { at, radius } = POCA.boss!
  let far = 0
  run(w, 30, (now) => {
    now.player.hp = now.stats.life
    now.player.pos = { x: at.x, y: at.y - radius * 0.95 }
    far = Math.max(far, dist(now.boss!.body.pos, at))
    return { dir: { x: 0, y: 0 }, ability: false }
  })
  expect(far).toBeGreaterThan(20)
  expect(far).toBeLessThan(radius * 0.6)
})

test('rivais e gigante da Poça nadam menos que o jogador com a cauda do começo', () => {
  const swim = (id: SpeciesId) => SPECIES[id].speedFactor * deriveStats({ body: SPECIES[id].body, items: [], tree: [] }).speed
  for (const id of [...POCA.rivals, POCA.giant]) expect(swim(id), id).toBeLessThan(1)
})
