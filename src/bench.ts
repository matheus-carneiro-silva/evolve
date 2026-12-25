import { MAPS } from './content/maps'
import { SPECIES } from './content/species'
import { BALANCE } from './content/balance'
import { FixedClock } from './core/clock'
import { viewRadius } from './core/growth'
import { STARTER_BODY } from './core/body'
import { newPlayer } from './core/items'
import { between } from './core/rng'
import { makeNpc } from './core/spawner'
import { step } from './core/step'
import type { World } from './core/types'
import type { Item } from './core/types'
import { createWorld } from './core/world'
import { apply, bestSpot } from './editor/actions'
import type { Quality } from './render/quality'
import type { GameRenderer } from './render/scene'
import { h } from './ui/dom'
import { TEXT } from './ui/strings'

/** O pior caso de cada ambiente: gente do tamanho da tela em volta da fartura. */
const [MAP, LEVEL] = new URLSearchParams(globalThis.location?.search).get('mapa') === 'poca' ? ([MAPS.poca, 8] as const) : ([MAPS.gota, 3] as const)

/** Completa a cena até o limite do jogo, com tudo dentro da tela: o pior caso possível. */
function crowd(world: World) {
  const reach = viewRadius(LEVEL) * 0.8
  const near = () => ({
    x: world.player.pos.x + between(world.rng, -reach, reach),
    y: world.player.pos.y + between(world.rng, -reach, reach),
  })
  while (world.npcs.length < BALANCE.maxCreatures) {
    const n = world.npcs.length
    const { giant, rivals, prey } = MAP
    const species = n <= 1 ? giant : n % 5 === 0 ? rivals[(n / 5) % rivals.length]! : prey[n % prey.length]!
    const radius = Math.max(0.35, SPECIES[species].role === 'rival' ? world.player.radius : SPECIES[species].radius[0])
    world.npcs.push(makeNpc(world, species, near(), radius))
  }
  while (world.foods.length < BALANCE.maxFoods)
    world.foods.push({
      id: world.nextId++,
      kind: 'alga',
      pos: near(),
      radius: between(world.rng, ...BALANCE.algaRadius),
    })
}

/** O corpo mais pesado que o nível 5 permite. */
const BUILD = (['mandibula', 'cilios', 'nadadeira', 'placa', 'espinho'] as const).reduce(
  ({ items, body }, part, i) => ({
    items: [...items, { uid: i + 1, part, tier: 'aberrante' as const, bonuses: [], favorite: false, keep: false }],
    body: apply(body, { do: 'pôr', part, item: i + 1, at: bestSpot(body, part) }),
  }),
  { items: [] as Item[], body: apply(STARTER_BODY, { do: 'pôr', part: 'olho', item: null, at: bestSpot(STARTER_BODY, 'olho') }) },
)

/** Cena de medição, aberta com ?cena=fartura. */
export function runBench(root: HTMLElement, renderer: GameRenderer, start: Quality) {
  const block = MAP.abundances[0]!
  const spot = { x: block.at.x - block.radius * 1.6, y: block.at.y }
  const world = createWorld(MAP, { ...newPlayer(), level: LEVEL, items: BUILD.items, body: BUILD.body }, 1)
  world.spawning = false
  world.protectedUntil = Number.MAX_SAFE_INTEGER
  world.player.pos = { ...spot }
  world.player.prev = { ...spot }

  let quality = start
  let times: number[] = []
  const readout = h('pre', { className: 'bench' })
  readout.dataset.testid = 'medidas'
  const toggle = h('button', { type: 'button' })
  const label = () => (toggle.textContent = quality === 'leve' ? TEXT.benchPretty : TEXT.benchLight)
  toggle.onclick = () => {
    quality = quality === 'leve' ? 'bonito' : 'leve'
    renderer.setQuality(quality)
    times = []
    label()
  }
  label()
  const leave = h('button', { type: 'button', onclick: () => location.assign(location.pathname) }, TEXT.benchQuit)
  root.append(readout, h('div', { className: 'bench-actions' }, leave, toggle))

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
      // Dá voltas no bloco, sem encostar, para ele ficar sempre na tela.
      const { pos } = world.player
      const out = Math.atan2(pos.y - block.at.y, pos.x - block.at.x)
      const pull = (block.radius * 1.7 - Math.hypot(pos.x - block.at.x, pos.y - block.at.y)) * 0.2
      const dir = { x: Math.cos(out) * pull - Math.sin(out) * 0.4, y: Math.sin(out) * pull + Math.cos(out) * 0.4 }
      step(world, { dir, ability: false })
    }
    crowd(world)
    renderer.draw(world, alpha, now / 1000)
    if (now - shown < 500 || times.length < 5) return
    shown = now
    const mean = times.reduce((a, b) => a + b, 0) / times.length
    const slow = [...times].sort((a, b) => b - a)[Math.floor(times.length / 100)]!
    const { calls, triangles } = renderer.stats()
    readout.textContent = TEXT.benchReport({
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
