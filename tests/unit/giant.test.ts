import { expect, test } from 'vitest'
import { STARTER_BODY } from '../../src/core/body'
import { angleDelta } from '../../src/core/vec'
import { put } from '../helpers/creatures'
import { EMPTY, IDLE, newWorld, run } from '../helpers/world'

function meet(level: number) {
  const w = newWorld({ body: STARTER_BODY, level, growth: [0, 50, 150, 310, 540][level - 1]! }, EMPTY)
  w.spawning = false
  w.player.pos = { x: 0, y: 0 }
  run(w, 1 / 60)
  return w
}

test('o gigante leva de 1,5 a 3 segundos para dar meia-volta', () => {
  const w = meet(5)
  const giant = put(w, 'bocarra', { x: 12, y: 0 }, 3.6, 0)
  let seconds = 0
  // O jogador está bem atrás dele, à vista.
  for (; seconds < 6 && Math.abs(angleDelta(giant.angle, Math.PI)) > 0.5; seconds += 1 / 60) {
    w.player.pos = { x: giant.pos.x - 11, y: 0 }
    run(w, 1 / 60, IDLE)
  }
  expect(seconds).toBeGreaterThan(1.5)
  expect(seconds).toBeLessThan(3)
})

test.each([3, 4, 5])('no nível %i, dá para ficar perto dele, pelas costas, sem ser engolido', (level) => {
  const w = meet(level)
  const giant = put(w, 'bocarra', { x: 0, y: 0 }, 3.6, 0)
  w.player.pos = { x: -7, y: 0 }
  // Conta o tempo colado nele; o resto é ele nadando para longe.
  let near = 0
  for (let i = 0; i < 480; i++) {
    const back = giant.angle + Math.PI
    const goal = { x: giant.pos.x + Math.cos(back) * 6.5, y: giant.pos.y + Math.sin(back) * 6.5 }
    const [dx, dy] = [goal.x - w.player.pos.x, goal.y - w.player.pos.y]
    const d = Math.hypot(dx, dy) || 1
    run(w, 1 / 60, { ...IDLE, dir: { x: dx / Math.max(1, d), y: dy / Math.max(1, d) } })
    expect(w.player.alive, `passo ${i}`).toBe(true)
    if (Math.hypot(giant.pos.x - w.player.pos.x, giant.pos.y - w.player.pos.y) < 9) near++
  }
  expect(near).toBeGreaterThan(60)
})
