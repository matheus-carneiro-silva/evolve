import { expect, test } from 'vitest'
import { GOTA } from '../../src/content/maps/gota'
import { canCall } from '../../src/core/mate'
import { killPlayer } from '../../src/core/nest'
import { step } from '../../src/core/step'
import type { GameEvent, Intent, World } from '../../src/core/types'
import { dist } from '../../src/core/vec'
import { put } from '../helpers/creatures'
import { EAST, IDLE, newWorld, run } from '../helpers/world'

const CALL: Intent = { ...IDLE, mate: true }

/** Chama e espera o encontro terminar. Devolve quantos segundos levou. */
function meet(w: World, intent: Intent = IDLE, limit = 12) {
  const events: GameEvent[] = [...step(w, { ...intent, mate: true })]
  let steps = 1
  while (!events.some((e) => e.type === 'mated') && steps < limit * 60) {
    events.push(...step(w, intent))
    steps++
  }
  return { events, seconds: steps / 60 }
}

test('chamar traz um par de fora da tela, e o encontro termina em mated', () => {
  const w = newWorld()
  step(w, CALL)
  expect(dist(w.mate!.body.pos, w.player.pos)).toBeGreaterThan(w.player.radius * 14)
  const { events, seconds } = meet(w)
  expect(events.filter((e) => e.type === 'mated')).toHaveLength(1)
  expect(seconds).toBeGreaterThan(2)
  expect(seconds).toBeLessThan(7)
  expect(w.mate).toBeNull()
})

test.each([1, 3, 5])('no nível %i ele alcança até quem foge a toda', (level) => {
  const w = newWorld({ level }, GOTA)
  w.player.pos = { x: 0, y: -20 }
  const { events } = meet(w, EAST)
  expect(events.some((e) => e.type === 'mated')).toBe(true)
})

test('funciona longe de qualquer ninho, até junto da borda do mapa', () => {
  for (const at of [{ x: 0, y: 0 }, { x: 0, y: GOTA.radius * 0.97 }, { x: -92, y: 0 }]) {
    const w = newWorld({}, GOTA)
    w.player.pos = { ...at }
    step(w, CALL)
    expect(Math.hypot(w.mate!.body.pos.x, w.mate!.body.pos.y)).toBeLessThan(GOTA.radius)
    expect(meet(w).events.some((e) => e.type === 'mated')).toBe(true)
  }
})

test('chamar de novo enquanto ele vem não traz outro, e depois há um descanso curto', () => {
  const w = newWorld()
  step(w, CALL)
  const first = w.mate
  step(w, CALL)
  expect(w.mate).toBe(first)
  meet(w)
  step(w, CALL)
  expect(w.mate).toBeNull()
  run(w, 4)
  step(w, CALL)
  expect(w.mate).not.toBeNull()
})

test('durante a dança o jogador fica parado, de frente para o par', () => {
  const w = newWorld()
  step(w, CALL)
  for (let i = 0; i < 600 && w.mate?.phase !== 'danca'; i++) step(w, IDLE)
  run(w, 0.8, EAST)
  const from = { ...w.player.pos }
  run(w, 0.5, EAST)
  expect(dist(w.player.pos, from)).toBeLessThan(w.player.radius * 0.2)
  const { body } = w.mate!
  const to = Math.atan2(body.pos.y - w.player.pos.y, body.pos.x - w.player.pos.x)
  expect(Math.cos(to - w.player.angle)).toBeGreaterThan(0.8)
})

test('um gigante não engole quem está na dança nem quem acabou de sair do editor', () => {
  const w = newWorld()
  w.player.pos = { x: 0, y: 0 }
  step(w, CALL)
  for (let i = 0; i < 600 && w.mate?.phase !== 'danca'; i++) step(w, IDLE)
  put(w, 'bocarra', { x: 3, y: 0 }, 3.6)
  const { events } = meet(w)
  expect(events.some((e) => e.type === 'playerDied')).toBe(false)
  expect(run(w, 2).some((e) => e.type === 'playerDied')).toBe(false)
})

test('se o jogador morre, o par vai embora e o editor não abre', () => {
  const w = newWorld()
  step(w, CALL)
  killPlayer(w, [])
  expect(run(w, 1).some((e) => e.type === 'mated')).toBe(false)
  expect(w.mate).toBeNull()
  step(w, CALL)
  expect(w.mate).toBeNull()
})

test('o par não atravessa pedra quando há caminho livre', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const w = newWorld({}, GOTA, seed)
    w.player.pos = { x: -88, y: 0 }
    step(w, CALL)
    for (let i = 0; i < 600 && w.mate?.phase === 'vindo'; i++) {
      const { pos } = w.mate.body
      for (const r of GOTA.rocks) expect(dist(r.at, pos)).toBeGreaterThan(r.radius)
      step(w, IDLE)
    }
  }
})

test('com o chefe acordado não dá para chamar um par', () => {
  const w = newWorld({ level: 5, growth: 540 }, GOTA)
  w.spawning = false
  expect(canCall(w)).toBe(true)
  w.boss!.phase = 'cansado'
  w.boss!.since = w.tick
  expect(canCall(w)).toBe(false)
})
