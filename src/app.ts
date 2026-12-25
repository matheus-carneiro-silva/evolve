import '@fontsource/baloo-2/latin-500.css'
import '@fontsource/baloo-2/latin-700.css'
import './ui/style.css'
import { runBench } from './bench'
import { GOTA } from './content/maps/gota'
import { FixedClock } from './core/clock'
import { takenCysts } from './core/cysts'
import { itemName, newPlayer } from './core/items'
import { step } from './core/step'
import type { GameEvent, Intent, World } from './core/types'
import { createWorld } from './core/world'
import { loadNative } from './platform/host'
import { createInput } from './platform/input'
import { createLifecycle } from './platform/lifecycle'
import type { SaveV2 } from './platform/migrate'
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
    leaveUnsaved: () => void leave(),
    bench: () => location.assign('?cena=fartura'),
    change(next) {
      renderer.setQuality(next.light ? 'leve' : 'bonito')
      renderer.setReducedMotion(next.reducedMotion)
      void saveSettings(kv, next)
    },
  })
  const hud = createHud(root, pause, () => input.press())

  function freshWorld(saved?: SaveV2): World {
    const player = saved?.player ?? newPlayer()
    return createWorld(GOTA, player, Date.now() | 0, saved?.at.nest, saved?.cysts)
  }

  /** Um espaço que falha ao ler não esconde os outros, e nunca passa por vazio. */
  async function readSlots(): Promise<SlotInfo[]> {
    const results = await Promise.allSettled(SLOTS.map((slot) => store.load(slot)))
    return results.map((r, i) => ({
      slot: SLOTS[i]!,
      result: r.status === 'fulfilled' ? r.value : { status: 'indisponivel' },
    }))
  }

  async function home() {
    screen = 'inicio'
    hud.visible(false)
    let slots = await readSlots()
    const blocked = slots.every((s) => s.result.status === 'indisponivel')
    // Sem armazenamento nenhum, não há jogo guardado para proteger.
    if (blocked) slots = slots.map(({ slot }) => ({ slot, result: { status: 'vazio' } }))
    menus.home(slots, apkLink)
    const broken = slots.find((s) => s.result.status === 'ilegivel')
    if (broken) hud.notice(TEXT.unreadable(broken.slot), 12)
    if (blocked) {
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
    void save()
  }

  /** Devolve se o progresso ficou guardado. Avisa só na primeira de várias falhas seguidas. */
  async function save(): Promise<boolean> {
    if (!game) return true
    const data: SaveV2 = {
      version: 2,
      savedAt: Date.now(),
      player: { ...world.state },
      cysts: takenCysts(world),
      bosses: [],
      hints: game.hints,
      visited: [world.map.id],
      at: { map: world.map.id, nest: world.lastNest },
      finished: false,
    }
    try {
      await store.save(game.slot, data)
      storageWarned = false
      return true
    } catch {
      if (!storageWarned) hud.notice(TEXT.saveFailed)
      storageWarned = true
      return false
    }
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
    if (await save()) await leave()
    else menus.quitFailed()
  }

  async function leave() {
    game = null
    world = freshWorld()
    await home()
  }

  function onEvents(events: GameEvent[]) {
    renderer.react(events)
    for (const e of events) {
      if (e.type === 'levelUp' || e.type === 'nest') void save()
      if (e.type === 'itemFound') {
        void save()
        hud.notice(TEXT.found(itemName(e.item)))
      }
      if (e.type === 'bagFull') hud.notice(TEXT.bagFull)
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
