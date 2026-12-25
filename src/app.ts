import '@fontsource/baloo-2/latin-500.css'
import '@fontsource/baloo-2/latin-700.css'
import './ui/style.css'
import { runBench } from './bench'
import { GOTA } from './content/maps/gota'
import { TANQUE } from './content/maps/tanque'
import { FixedClock } from './core/clock'
import { takenCysts } from './core/cysts'
import { itemName, newPlayer } from './core/items'
import { step } from './core/step'
import type { GameEvent, Intent, PlayerState, World } from './core/types'
import { createWorld, setBuild } from './core/world'
import { openEditor } from './editor/editor'
import { createCloud } from './platform/cloud'
import type { Conflict } from './platform/cloud'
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
import { nextHint } from './ui/hints'
import { createHud } from './ui/hud'
import { createMenus } from './ui/menus'
import type { SlotInfo } from './ui/menus'
import { TEXT } from './ui/strings'

type Screen = 'inicio' | 'carregando' | 'jogo' | 'pausa' | 'editor' | 'teste'

const BOSS_HINT = 'rumo-ao-chefe'

async function start() {
  const root = document.querySelector<HTMLElement>('#app')!
  const canvas = h('canvas')
  root.append(canvas)

  const native = await loadNative()
  const kv = native?.storage ?? browserStorage
  const local = createSaveStore(kv)
  const cloudUrl = import.meta.env.MODE === 'test' ? location.origin : import.meta.env.VITE_CLOUD_URL
  /** Jogos mudados em dois aparelhos, à espera da escolha na tela inicial. */
  let conflicts: Conflict[] = []
  const cloud = cloudUrl
    ? createCloud({ kv, local, url: cloudUrl, fetch: (url, init) => fetch(url, init), now: Date.now, onConflict: (c) => (conflicts = [...conflicts, c]) })
    : null
  const store = cloud ?? local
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
  let editor: ReturnType<typeof openEditor> | null = null
  /** Mundo de verdade, guardado enquanto se experimenta o corpo no tanque. */
  let waiting: World | null = null
  const clock = new FixedClock()
  const input = createInput(canvas, window, (stick) => hud.stick(stick))
  /** Pediu um par, e o próximo passo leva o pedido. */
  let calling = false
  const menus = createMenus(root, settings, {
    play: (slot, fresh) => void play(slot, fresh),
    resume,
    quit: () => void quit(),
    leaveUnsaved: () => void leave(),
    cloud,
    reload: () => void home(),
    bench: () => location.assign('?cena=fartura'),
    change(next) {
      renderer.setQuality(next.light ? 'leve' : 'bonito')
      renderer.setReducedMotion(next.reducedMotion)
      void saveSettings(kv, next)
    },
  })
  const hud = createHud(root, { pause, ability: () => input.press(), mate: call, endTest })

  function freshWorld(saved?: SaveV2): World {
    const player = saved?.player ?? newPlayer()
    return createWorld(GOTA, player, Date.now() | 0, saved?.at.nest, saved?.cysts, saved?.bosses)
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
    const [conflict] = conflicts
    if (conflict) {
      conflicts = conflicts.slice(1)
      menus.conflict(
        conflict,
        // Deixou para depois: pergunta de novo na próxima vez que voltar ao início.
        () => {
          conflicts = [...conflicts, conflict]
          menus.home(slots, apkLink)
        },
      )
    }
    const broken = slots.find((s) => s.result.status === 'ilegivel')
    if (broken) hud.notice(TEXT.unreadable(broken.slot), 12)
    if (blocked) {
      storageWarned = true
      hud.notice(TEXT.noStorage, 12)
    }
  }

  async function play(slot: Slot, fresh: boolean) {
    // Toques repetidos enquanto carrega não abrem o jogo de novo.
    if (screen !== 'inicio') return
    screen = 'carregando'
    cloud?.playing(slot)
    const loaded = fresh ? null : await store.load(slot).catch(() => null)
    if (!fresh && !loaded) return home()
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
      bosses: world.bosses,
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

  function call() {
    if (screen === 'jogo') calling = true
  }
  function readIntent(): Intent {
    const mate = calling
    calling = false
    return { ...input.read(), mate }
  }

  /** O encontro terminou: hora de montar a próxima geração. */
  function evolve() {
    screen = 'editor'
    void save()
    input.reset()
    hud.hush()
    hud.visible(false)
    editor = openEditor({
      root,
      renderer,
      player: world.state,
      onTest: startTest,
      onLeave(next) {
        editor = null
        setBuild(world, next)
        hud.visible(true)
        resume()
        void save()
      },
    })
  }

  function startTest(next: PlayerState) {
    waiting = world
    world = createWorld(TANQUE, next, Date.now() | 0)
    editor!.visible(false)
    hud.testing(true)
    hud.visible(true)
    input.reset()
    screen = 'teste'
  }

  function endTest() {
    if (screen !== 'teste') return
    world = waiting!
    waiting = null
    hud.testing(false)
    hud.hush()
    hud.visible(false)
    editor!.visible(true)
    screen = 'editor'
  }

  function resume() {
    screen = 'jogo'
    calling = false
    input.reset()
    menus.hide()
  }

  async function quit() {
    if (await save()) {
      void cloud?.flush()
      await leave()
    }
    else menus.quitFailed()
  }

  async function leave() {
    game = null
    cloud?.playing(null)
    world = freshWorld()
    await home()
  }

  function onEvents(events: GameEvent[]) {
    renderer.react(events)
    const beat = events.some((e) => e.type === 'bossDefeated')
    if (beat) {
      hud.notice(TEXT.beatBoss, 14)
      void save()
    }
    for (const e of events) {
      if (e.type === 'levelUp' || e.type === 'nest') void save()
      if (e.type === 'mated') evolve()
      if (e.type === 'itemFound') {
        void save()
        if (!beat) hud.notice(TEXT.found(itemName(e.item)))
      }
      if (e.type === 'bagFull') hud.notice(TEXT.bagFull)
      if (e.type === 'playerDied') hud.fallen(e.eaten)
      if (e.type === 'respawned') hud.risen()
      if (e.type === 'levelUp' && e.level === 5 && game && !game.hints.includes(BOSS_HINT)) {
        game.hints.push(BOSS_HINT)
        hud.notice(TEXT.toBoss, 10)
      }
      if (e.type === 'won' && !hud.busy) hud.notice(TEXT.won(e.dna), 2.5)
    }
  }

  /** Uma dica por vez, só uma vez em cada jogo, e nunca por cima de outro aviso. */
  function teach() {
    if (!game || hud.busy) return
    const hint = nextHint(world, game.hints)
    if (!hint) return
    game.hints.push(hint)
    hud.notice(TEXT.hints[hint], 6)
    void save()
  }

  /** No menu inicial, a criatura passeia sozinha atrás do texto. */
  const wander = (w: World): Intent => ({
    dir: { x: Math.cos(w.tick / 240) * 0.4, y: Math.sin(w.tick / 240) * 0.4 },
    ability: false,
  })

  /** Esc no computador e botão voltar no Android. Devolve se havia para onde voltar. */
  function goBack(): boolean {
    if (screen === 'carregando') return true
    if (screen === 'teste') endTest()
    else if (screen === 'editor') editor!.back()
    else if (screen === 'jogo') pause()
    else return menus.escape()
    return true
  }
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape') goBack()
    if (e.code === 'KeyE' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) call()
  })
  native?.onBack(() => {
    if (!goBack()) native.minimize()
  })
  /** O jogo saiu da frente da pessoa. */
  function away() {
    editor?.interrupt()
    endTest()
    pause()
    void save().then(() => cloud?.flush())
  }
  createLifecycle({ pause: away, resume: () => {} })

  let last = performance.now()
  let frames = 0
  let since = last
  function frame() {
    requestAnimationFrame(frame)
    const now = performance.now()
    const { steps, alpha } = clock.advance(screen === 'pausa' || screen === 'editor' ? 0 : now - last)
    last = now
    // O encontro pode abrir o editor no meio dos passos deste quadro.
    for (let i = 0; i < steps && screen !== 'editor'; i++) {
      if (screen === 'jogo') onEvents(step(world, readIntent()))
      else if (screen === 'teste') {
        renderer.react(step(world, input.read()))
        // No tanque ninguém sobe de nível.
        world.state.growth = waiting!.state.growth
      } else step(world, wander(world))
    }
    if (screen === 'editor') editor!.draw(now / 1000)
    else renderer.draw(world, alpha, now / 1000)
    if (screen === 'jogo' || screen === 'teste') hud.update(world)
    if (screen === 'jogo') teach()
    frames++
    if (now - since > 500) {
      hud.fps(settings.showFps ? Math.round((frames * 1000) / (now - since)) : null)
      frames = 0
      since = now
      void cloud?.tick()
    }
  }

  if (import.meta.env.MODE === 'test')
    Object.assign(window, { __evolve: { world: () => world, screen: () => screen } })
  await home()
  frame()
  void cloud?.open().then(() => {
    if (screen === 'inicio' && menus.atHome()) void home()
  })
}

void start()
