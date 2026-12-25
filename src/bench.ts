import { GOTA } from './content/maps/gota'
import { SPECIES } from './content/species'
import { BALANCE } from './content/balance'
import { STARTER_BODY } from './core/body'
import { FixedClock } from './core/clock'
import { viewRadius } from './core/growth'
import { between } from './core/rng'
import { makeNpc } from './core/spawner'
import { step } from './core/step'
import type { World } from './core/types'
import { createWorld } from './core/world'
import type { Quality } from './render/quality'
import type { GameRenderer } from './render/scene'
import { h } from './ui/dom'
import { TEXT } from './ui/strings'

const LEVEL = 3

/** Completa a cena até o limite do jogo, com tudo dentro da tela: o pior caso possível. */
function crowd(world: World) {
  const reach = viewRadius(LEVEL) * 0.8
  const near = () => ({
    x: world.player.pos.x + between(world.rng, -reach, reach),
    y: world.player.pos.y + between(world.rng, -reach, reach),
  })
  while (world.npcs.length < BALANCE.maxCreatures) {
    const species = world.npcs.length === 0 ? 'bocarra' : world.npcs.length % 2 ? 'pingo' : 'virgula'
    const radius = Math.max(0.35, SPECIES[species].radius[0])
    world.npcs.push(makeNpc(world, species, near(), radius))
  }
  while (world.foods.length < BALANCE.maxFoods)
    world.foods.push({
      id: world.nextId++,
      kind: 'alga',
      pos: near(),
      radius: between(world.rng, ...BALANCE.algaRadius),
      source: null,
    })
}

/** Cena de medição, aberta com ?cena=fartura. */
export function runBench(root: HTMLElement, renderer: GameRenderer, start: Quality) {
  const spot = GOTA.abundances[0]!.at
  const world = createWorld(GOTA, { body: STARTER_BODY, growth: 0, level: LEVEL, dnaEarned: 0 }, 1)
  world.spawning = false
  world.protectedUntil = Number.MAX_SAFE_INTEGER
  world.player.pos = { ...spot }
  world.player.prev = { ...spot }

  let quality = start
  let times: number[] = []
  const readout = h('pre', { className: 'bench' })
  readout.dataset.testid = 'medidas'
  const toggle = h('button', { type: 'button', className: 'bench-toggle' })
  const label = () => (toggle.textContent = quality === 'leve' ? TEXT.benchPretty : TEXT.benchLight)
  toggle.onclick = () => {
    quality = quality === 'leve' ? 'bonito' : 'leve'
    renderer.setQuality(quality)
    times = []
    label()
  }
  label()
  root.append(readout, toggle)

  const clock = new FixedClock()
  let last = performance.now()
  let shown = last
  const frame = () => {
    requestAnimationFrame(frame)
    const now = performance.now()
    const elapsed = now - last
    last = now
    times.push(elapsed)
    if (times.length > 900) times.shift()
    const { steps, alpha } = clock.advance(elapsed)
    for (let i = 0; i < steps; i++) {
      const a = world.tick / 200
      step(world, { dir: { x: Math.cos(a) * 0.5, y: Math.sin(a) * 0.5 }, ability: false })
    }
    crowd(world)
    renderer.draw(world, alpha, now / 1000)
    if (now - shown < 500 || times.length < 5) return
    shown = now
    const mean = times.reduce((a, b) => a + b, 0) / times.length
    const slow = [...times].sort((a, b) => b - a)[Math.floor(times.length / 100)]!
    const { calls, triangles } = renderer.stats()
    readout.textContent = TEXT.bench({
      light: quality === 'leve',
      fps: Math.round(1000 / mean),
      worst: Math.round(1000 / slow),
      calls,
      triangles,
      creatures: world.npcs.length,
      foods: world.foods.length,
      screen: `${innerWidth}×${innerHeight} @${devicePixelRatio.toFixed(1)}`,
    })
  }
  frame()
}
