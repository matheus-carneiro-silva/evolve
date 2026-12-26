import '@fontsource/baloo-2/latin-500.css'
import '@fontsource/baloo-2/latin-700.css'
import './ui/style.css'
import { createAudio } from './audio/player'
import { runBench } from './bench'
import { MAPS, openMaps } from './content/maps'
import { TANQUE } from './content/maps/tanque'
import { FixedClock } from './core/clock'
import { takenCysts } from './core/cysts'
import { radiusForLevel } from './core/growth'
import { itemName, newPlayer } from './core/items'
import { step } from './core/step'
import { STARTER_BODY } from './core/body'
import type { BossId, GameEvent, Intent, MapId, PlayerState, World } from './core/types'
import { createWorld, setBuild } from './core/world'
import { openEditor } from './editor/editor'
import { createCloud } from './platform/cloud'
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

const BOSS_CALL = {
  bolhao: { level: 5, id: 'rumo-ao-chefe', text: TEXT.toBoss },
  sugador: { level: 9, id: 'rumo-ao-sugador', text: TEXT.toSucker },
}

async function start() {
  const root = document.querySelector<HTMLElement>('#app')!
  const canvas = h('canvas')
  root.append(canvas)

  const native = await loadNative()
  const kv = native?.storage ?? browserStorage
  const local = createSaveStore(kv)
  const cloudUrl = import.meta.env.MODE === 'test' ? location.origin : import.meta.env.VITE_CLOUD_URL
  const cloud = cloudUrl
    ? createCloud({ kv, local, url: cloudUrl, fetch: (url, init) => fetch(url, init), now: Date.now })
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
  const audio = createAudio({})
  audio.volumes(settings)
  // O navegador só deixa tocar depois de um toque, e às vezes pede outro ao voltar do segundo plano.
  for (const touch of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) addEventListener(touch, () => audio.unlock(), { capture: true, passive: true })
  const fit = () => renderer.resize(innerWidth, innerHeight, devicePixelRatio)
  addEventListener('resize', fit)
  fit()
  if (new URLSearchParams(location.search).get('cena') === 'fartura') {
    runBench(root, renderer, settings.light ? 'leve' : 'bonito')
    return
  }

  const apkLink = import.meta.env.VITE_APK === '1' && !native
  let screen: Screen = 'inicio'
  /** Cistos já abertos nos outros ambientes. */
  let elsewhere: string[] = []
  /** Passo em que a cena final aparece. */
  let finaleAt = 180
  let world = freshWorld()
  let game: { slot: Slot; hints: string[]; visited: MapId[]; finished: boolean } | null = null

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
    reload: () => void (screen === 'inicio' && home()),
    tap: () => audio.tap('toque'),
    bench: () => location.assign('?cena=fartura'),
    change(next) {
      renderer.setQuality(next.light ? 'leve' : 'bonito')
      renderer.setReducedMotion(next.reducedMotion)
      audio.volumes(next)
      void saveSettings(kv, next)
    },
  })
  const hud = createHud(root, { pause, ability: () => input.press(), mate: call, endTest, travel })

  function freshWorld(saved?: SaveV2): World {
    const player = saved?.player ?? newPlayer()
    const bosses = saved?.bosses ?? []
    const place = openMaps(bosses).find((id) => id === saved?.at.map) ?? 'gota'
    return enter(place, player, bosses, saved?.cysts ?? [], saved?.at.nest)
  }

  /** Abre um ambiente. Cada um guarda os cistos que já foram abertos nele. */
  function enter(place: MapId, player: PlayerState, bosses: readonly BossId[], taken: readonly string[], nest?: string): World {
    const map = MAPS[place]
    elsewhere = taken.filter((id) => !map.cysts.some((c) => c.id === id))
    finaleAt = 180
    return createWorld(map, player, Date.now() | 0, nest, taken, bosses)
  }

  function travel() {
    if (screen !== 'jogo' || !world.inNest) return
    screen = 'pausa'
    input.reset()
    hud.hush()
    menus.travel(world.map.id, openMaps(world.bosses), (to) => {
      world = enter(to, world.state, world.bosses, [...elsewhere, ...takenCysts(world)], MAPS[to].arrival)
      if (game && !game.visited.includes(to)) game.visited.push(to)
      resume()
      hud.notice(TEXT.arrived[to], 8)
      void save()
    })
  }

  /** Um espaço que falha ao ler não esconde os outros, e nunca passa por vazio. */
  async function readSlots(): Promise<SlotInfo[]> {
    const results = await Promise.allSettled(SLOTS.map((slot) => store.load(slot)))
    return results.map((r, i) => ({
      slot: SLOTS[i]!,
      result: r.status === 'fulfilled' ? r.value : { status: 'indisponivel' },
    }))
  }

  /** `again` só atualiza a tela inicial, se a pessoa ainda estiver nela. */
  async function home(again = false) {
    screen = 'inicio'
    hud.visible(false)
    let slots = await readSlots()
    if (screen !== 'inicio' || (again && !menus.atHome())) return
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
    const [conflict] = (await cloud?.pending().catch(() => [])) ?? []
    // Voltar deixa para depois: pergunta de novo na próxima vez que chegar ao início.
    if (conflict && screen === 'inicio' && menus.atHome()) menus.conflict(conflict, () => menus.home(slots, apkLink))
  }

  /** A última procura na nuvem pelo que mudou em outro aparelho: a primeira acontece ao abrir. */
  let looking: Promise<unknown> = Promise.resolve()
  let lookedAt = -Infinity
  const look = (how: 'open' | 'refresh' = 'refresh') => {
    lookedAt = performance.now()
    return (looking = cloud?.[how]().catch(() => {}) ?? looking)
  }

  /** Uns 2,5 s, em pedaços: um aparelho travado preparando os gráficos não gasta a espera toda de uma vez. */
  async function enough() {
    for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 250))
  }

  async function play(slot: Slot, fresh: boolean) {
    // Toques repetidos enquanto carrega não abrem o jogo de novo.
    if (screen !== 'inicio') return
    screen = 'carregando'
    // Quem jogou em outro aparelho continua de lá, se a nuvem responder logo.
    if (!fresh && cloud) {
      if (cloud.code() && performance.now() - lookedAt > 20_000) void look()
      const patience = setTimeout(() => hud.notice(TEXT.cloudWait, 2), 300)
      await Promise.race([looking, enough()])
      clearTimeout(patience)
    }
    // Só agora: um espaço aberto não recebe o que vem da nuvem.
    cloud?.playing(slot)
    const loaded = fresh ? null : await store.load(slot).catch(() => null)
    if (!fresh && !loaded) {
      cloud?.playing(null)
      return home()
    }
    const saved = loaded && 'data' in loaded ? loaded.data : undefined
    world = freshWorld(saved)
    game = { slot, hints: saved?.hints ?? [], visited: saved?.visited ?? [world.map.id], finished: saved?.finished ?? false }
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
      cysts: [...elsewhere, ...takenCysts(world)],
      bosses: world.bosses,
      hints: game.hints,
      visited: game.visited,
      at: { map: world.map.id, nest: world.lastNest },
      finished: game.finished,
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

  function finale() {
    game!.finished = true
    void save()
    screen = 'pausa'
    input.reset()
    hud.hush()
    const { body, items, level, dnaEarned, tree } = world.state
    menus.finale({
      now: renderer.portrait(body, items),
      then: renderer.portrait(STARTER_BODY, []),
      scale: radiusForLevel(1) / radiusForLevel(level),
      sum: TEXT.finaleSum(level, Math.floor(dnaEarned), tree.length, items.length),
    })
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
    const beat = events.find((e) => e.type === 'bossDefeated')
    if (beat) {
      hud.notice(TEXT.beatBoss[beat.boss], 14)
      finaleAt = world.tick + 180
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
      const call = e.type === 'levelUp' && world.boss && BOSS_CALL[world.boss.id]
      if (call && e.level === call.level && game && !game.hints.includes(call.id)) {
        game.hints.push(call.id)
        hud.notice(call.text, 10)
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
    audio.pause()
    editor?.interrupt()
    endTest()
    pause()
    void save().then(() => cloud?.flush())
  }
  createLifecycle({ pause: away, resume: () => {
    audio.resume()
    if (screen === 'inicio') void look().then(() => void (screen === 'inicio' && menus.atHome() && home(true)))
  } })

  let last = performance.now()
  let frames = 0
  let since = last
  function frame() {
    requestAnimationFrame(frame)
    const now = performance.now()
    const { steps, alpha } = clock.advance(screen === 'pausa' || screen === 'editor' ? 0 : now - last)
    last = now
    // O encontro pode abrir o editor no meio dos passos deste quadro.
    const heard: GameEvent[] = []
    const { id } = world.player
    for (let i = 0; i < steps && screen !== 'editor'; i++) {
      if (screen === 'jogo') {
        const events = step(world, readIntent())
        heard.push(...events)
        onEvents(events)
      }
      else if (screen === 'teste') {
        const events = step(world, input.read())
        heard.push(...events)
        renderer.react(events)
        // No tanque ninguém sobe de nível.
        world.state.growth = waiting!.state.growth
      } else step(world, wander(world))
    }
    audio.play(heard, id)
    audio.update(screen === 'jogo' || screen === 'teste' ? world : null)
    if (screen === 'editor') editor!.draw(now / 1000)
    else renderer.draw(world, alpha, now / 1000)
    if (screen === 'jogo' || screen === 'teste') hud.update(world)
    if (screen === 'jogo') teach()
    // Quem saiu antes de ver o final o encontra ao voltar.
    if (screen === 'jogo' && game && !game.finished && world.bosses.includes('sugador') && world.tick >= finaleAt) finale()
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
  // Antes da tela inicial: quem toca em Continuar na hora já espera por esta procura.
  const opened = look('open')
  void home()
  frame()
  void opened.then(() => {
    if (screen === 'inicio' && menus.atHome()) void home(true)
  })
}

void start()
