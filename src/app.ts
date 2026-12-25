import '@fontsource/baloo-2/latin-500.css'
import '@fontsource/baloo-2/latin-700.css'
import './ui/style.css'
import { runBench } from './bench'
import { GOTA } from './content/maps/gota'
import { STARTER_BODY } from './core/body'
import { FixedClock } from './core/clock'
import { step } from './core/step'
import type { GameEvent, Intent, World } from './core/types'
import { createWorld } from './core/world'
import { loadNative } from './platform/host'
import { createInput } from './platform/input'
import { createLifecycle } from './platform/lifecycle'
import type { SaveV1 } from './platform/migrate'
import { browserStorage, createSaveStore, SLOTS } from './platform/save'
import type { Slot } from './platform/save'
import { loadSettings, saveSettings } from './platform/settings'
import { createRenderer } from './render/scene'
import type { GameRenderer } from './render/scene'
import { h } from './ui/dom'
import { createHud } from './ui/hud'
import { createMenus } from './ui/menus'
import type { SlotInfo } from './ui/menus'
import { TEXT } from './ui/strings'

type Screen = 'inicio' | 'jogo' | 'pausa'

const END_HINT = 'fim-etapa-1'

async function start() {
  const root = document.querySelector<HTMLElement>('#app')!
  const canvas = h('canvas')
  root.append(canvas)

  const native = await loadNative()
  const kv = native?.storage ?? browserStorage
  const store = createSaveStore(kv)
  const settings = await loadSettings(kv)
  let renderer: GameRenderer
  try {
    renderer = createRenderer(canvas, settings.light ? 'leve' : 'bonito')
  } catch {
    root.replaceChildren(h('p', { className: 'menu' }, TEXT.noWebgl))
    return
  }
  renderer.setReducedMotion(settings.reducedMotion)
  const fit = () => renderer.resize(innerWidth, innerHeight, devicePixelRatio)
  addEventListener('resize', fit)
  fit()
  if (new URLSearchParams(location.search).get('cena') === 'fartura') {
    runBench(root, renderer, settings.light ? 'leve' : 'bonito')
    return
  }

  const apkLink = import.meta.env.VITE_APK === '1' && !native
  let screen: Screen = 'inicio'
  let world = freshWorld()
  let game: { slot: Slot; hints: string[] } | null = null
  let storageWarned = false
  const clock = new FixedClock()
  const input = createInput(canvas)
  const menus = createMenus(root, settings, {
    play: (slot, fresh) => void play(slot, fresh),
    resume,
    quit: () => void quit(),
    change(next) {
      renderer.setQuality(next.light ? 'leve' : 'bonito')
      renderer.setReducedMotion(next.reducedMotion)
      void saveSettings(kv, next)
    },
  })
  const hud = createHud(root, pause)

  function freshWorld(saved?: SaveV1): World {
    const player = saved?.player ?? { body: STARTER_BODY, growth: 0, level: 1, dnaEarned: 0 }
    return createWorld(GOTA, player, Date.now() | 0, saved?.at.nest)
  }

  async function readSlots(): Promise<SlotInfo[]> {
    return Promise.all(SLOTS.map(async (slot) => ({ slot, result: await store.load(slot) })))
  }

  async function home() {
    screen = 'inicio'
    hud.visible(false)
    try {
      const slots = await readSlots()
      menus.home(slots, apkLink)
      const broken = slots.find((s) => s.result.status === 'ilegivel')
      if (broken) hud.notice(TEXT.unreadable(broken.slot), 12)
    } catch {
      menus.home(SLOTS.map((slot) => ({ slot, result: { status: 'vazio' } })), apkLink)
      storageWarned = true
      hud.notice(TEXT.noStorage, 12)
    }
  }

  async function play(slot: Slot, fresh: boolean) {
    const loaded = fresh ? null : await store.load(slot)
    const saved = loaded && 'data' in loaded ? loaded.data : undefined
    world = freshWorld(saved)
    game = { slot, hints: saved?.hints ?? [] }
    resume()
    hud.visible(true)
    if (loaded?.status === 'recuperado') hud.notice(TEXT.recovered)
    void navigator.storage?.persist?.().catch(() => {})
    save()
  }

  function save(): Promise<void> {
    if (!game) return Promise.resolve()
    const data: SaveV1 = {
      version: 1,
      savedAt: Date.now(),
      player: { ...world.state },
      unlocked: [],
      capsules: [],
      bosses: [],
      hints: game.hints,
      visited: [world.map.id],
      at: { map: world.map.id, nest: world.lastNest },
      finished: false,
    }
    return store.save(game.slot, data).catch(() => {
      if (!storageWarned) hud.notice(TEXT.saveFailed)
      storageWarned = true
    })
  }

  function pause() {
    if (screen !== 'jogo') return
    screen = 'pausa'
    input.reset()
    menus.pause()
    void save()
  }

  function resume() {
    screen = 'jogo'
    input.reset()
    menus.hide()
  }

  async function quit() {
    await save()
    game = null
    world = freshWorld()
    await home()
  }

  function onEvents(events: GameEvent[]) {
    renderer.react(events)
    for (const e of events) {
      if (e.type === 'levelUp' || e.type === 'nest') void save()
      if (e.type === 'playerDied') hud.eaten(true)
      if (e.type === 'respawned') hud.eaten(false)
      if (e.type === 'levelUp' && e.level === 5 && game && !game.hints.includes(END_HINT)) {
        game.hints.push(END_HINT)
        hud.notice(TEXT.endOfVersion, 12)
      }
    }
  }

  /** No menu inicial, a criatura passeia sozinha atrás do texto. */
  const wander = (w: World): Intent => ({
    dir: { x: Math.cos(w.tick / 240) * 0.4, y: Math.sin(w.tick / 240) * 0.4 },
    ability: false,
  })

  /** Esc no computador e botão voltar no Android. Devolve se havia para onde voltar. */
  function goBack(): boolean {
    if (screen !== 'jogo') return menus.escape()
    pause()
    return true
  }
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape') goBack()
  })
  native?.onBack(() => {
    if (!goBack()) native.minimize()
  })
  createLifecycle({ pause, resume: () => {} })

  let last = performance.now()
  let frames = 0
  let since = last
  function frame() {
    requestAnimationFrame(frame)
    const now = performance.now()
    const { steps, alpha } = clock.advance(screen === 'pausa' ? 0 : now - last)
    last = now
    for (let i = 0; i < steps; i++) {
      if (screen === 'jogo') onEvents(step(world, input.read()))
      else step(world, wander(world))
    }
    renderer.draw(world, alpha, now / 1000)
    if (screen === 'jogo') hud.update(world)
    frames++
    if (now - since > 500) {
      hud.fps(settings.showFps ? Math.round((frames * 1000) / (now - since)) : null)
      frames = 0
      since = now
    }
  }

  if (import.meta.env.MODE === 'test')
    Object.assign(window, { __evolve: { world: () => world, screen: () => screen } })
  await home()
  frame()
}

void start()
