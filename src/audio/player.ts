import type { GameEvent, World } from '../core/types'
import { beatSeconds, moodOf, notesAt, RECIPES, soundsFor, type Layer, type Mood, type Sound, type Voice } from './score'

export interface GameAudio {
  /** No primeiro toque, clique ou tecla: antes disso os navegadores não deixam tocar. Pode ser chamada sempre. */
  unlock(): void
  /** De 0 a 1 cada. */
  volumes(v: { music: number; effects: number }): void
  /** Uma vez por quadro; null nos menus: só a camada base, baixinho. */
  update(world: World | null): void
  play(events: readonly GameEvent[], playerId: number): void
  /** Sons da interface. */
  tap(kind: 'toque' | 'pronto' | 'erro'): void
  /** O jogo foi para segundo plano, ou voltou. */
  pause(): void
  resume(): void
}

const MAX_VOICES = 24
/** A música deixa lugar para os efeitos. */
const MAX_MUSIC = 16
const LOOKAHEAD = 0.25
/** No mesmo volume, a música fica atrás dos efeitos. */
const MUSIC = 0.65
const LAYERS: Layer[] = ['base', 'tensao', 'chefe']

/** O ouvido percebe o volume em proporção, não em soma. */
const loudness = (v: number) => (v > 0 ? Math.min(1, v) ** 2 : 0)

function buildGraph(ctx: AudioContext) {
  const gain = (value: number, to: AudioNode) => {
    const node = ctx.createGain()
    node.gain.value = value
    node.connect(to)
    return node
  }
  // O compressor segura o conjunto; a curva garante que nenhum pico passe de 0,87.
  const limit = ctx.createWaveShaper()
  limit.curve = Float32Array.from({ length: 1025 }, (_, i) => 0.95 * Math.tanh(1.5 * (i / 512 - 1)))
  limit.connect(ctx.destination)
  const squeeze = ctx.createDynamicsCompressor()
  squeeze.threshold.value = -14
  squeeze.ratio.value = 6
  squeeze.connect(limit)

  const effects = gain(0, squeeze)
  const music = gain(0, squeeze)
  // Um eco curto, como dentro d'água.
  const echo = ctx.createDelay(1)
  echo.delayTime.value = 0.34
  const back = gain(0.32, echo)
  echo.connect(back)
  echo.connect(squeeze)
  music.connect(back)

  const layers = { base: gain(0, music), tensao: gain(0, music), chefe: gain(0, music) }
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  return { ctx, effects, music, layers, noise, voices: 0 }
}
type Graph = ReturnType<typeof buildGraph>

function sound(g: Graph, voice: Voice, to: AudioNode, start: number, pitch = 1) {
  const { ctx } = g
  const { wave, from, lasts, gain, attack = 0.008, soft } = voice
  const end = start + lasts
  const volume = ctx.createGain()
  volume.gain.setValueAtTime(0, start)
  volume.gain.linearRampToValueAtTime(gain, start + attack)
  volume.gain.exponentialRampToValueAtTime(0.0001, end)
  volume.connect(to)

  let source: OscillatorNode | AudioBufferSourceNode
  let slide: AudioParam
  let filter: BiquadFilterNode | undefined
  if (wave === 'ruido' || soft) {
    filter = ctx.createBiquadFilter()
    filter.type = wave === 'ruido' ? 'bandpass' : 'lowpass'
    filter.frequency.value = soft ?? from
    filter.connect(volume)
  }
  if (wave === 'ruido') {
    source = ctx.createBufferSource()
    source.buffer = g.noise
    source.loop = true
    slide = filter!.frequency
  } else {
    source = ctx.createOscillator()
    source.type = wave
    slide = source.frequency
  }
  slide.setValueAtTime(from * pitch, start)
  if (voice.to) slide.exponentialRampToValueAtTime(voice.to * pitch, end)
  source.connect(filter ?? volume)
  source.onended = () => {
    g.voices--
    source.disconnect()
    filter?.disconnect()
    volume.disconnect()
  }
  source.start(start)
  source.stop(end + 0.02)
  g.voices++
}

export function createAudio(options: { context?: () => AudioContext }): GameAudio {
  let graph: Graph | null = null
  /** Este aparelho não tem som: não insiste. */
  let broken = false
  let paused = false
  let level = { music: 0.6, effects: 0.8 }
  let mood: Mood = { place: 'gota', tension: 0, boss: false }
  let beat = 0
  let nextAt = 0
  let turn = 0

  /** Som é enfeite: nenhuma falha dele pode parar o jogo. */
  const safely = (work: () => void) => {
    if (broken) return
    try {
      work()
    } catch {
      broken = true
      graph?.ctx.close?.().catch(() => {})
    }
  }

  const wake = ({ ctx }: Graph) => {
    // Pode recusar fora de um toque; o próximo toque tenta de novo.
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
  }

  const effect = (g: Graph, name: Sound, at = 0, pitch = 1) => {
    const voices: Voice[] = RECIPES[name]
    if (g.voices + voices.length > MAX_VOICES) return
    for (const v of voices) sound(g, v, g.effects, g.ctx.currentTime + at + (v.at ?? 0), pitch)
  }

  const setLayers = (g: Graph, world: World | null) => {
    mood = world ? moodOf(world) : { ...mood, tension: 0, boss: false }
    const { tension, boss } = mood
    const target: Record<Layer, number> = {
      base: world ? (boss ? 0.45 : 1) : 0.6,
      tensao: tension < 0.05 ? 0 : boss ? tension * 0.5 : tension,
      chefe: boss ? 1 : 0,
    }
    for (const layer of LAYERS) g.layers[layer].gain.setTargetAtTime(target[layer], g.ctx.currentTime, 0.6)
    return target
  }

  return {
    unlock: () =>
      safely(() => {
        // Um toque de verdade só acontece com o jogo na frente.
        paused = false
        if (!graph) {
          graph = buildGraph(options.context ? options.context() : new AudioContext({ latencyHint: 'interactive' }))
          graph.music.gain.value = MUSIC * loudness(level.music)
          graph.effects.gain.value = loudness(level.effects)
        }
        wake(graph)
      }),

    volumes: (v) =>
      safely(() => {
        level = { ...v }
        if (!graph) return
        graph.music.gain.setTargetAtTime(MUSIC * loudness(v.music), graph.ctx.currentTime, 0.05)
        graph.effects.gain.setTargetAtTime(loudness(v.effects), graph.ctx.currentTime, 0.05)
      }),

    update: (world) =>
      safely(() => {
        if (!graph || paused || !(level.music > 0) || graph.ctx.state !== 'running') return
        const now = graph.ctx.currentTime
        if (nextAt > now + LOOKAHEAD) return
        // Depois de uma pausa longa, segue daqui em vez de tocar tudo o que passou.
        if (nextAt < now) nextAt = now + 0.03
        const target = setLayers(graph, world)
        while (nextAt <= now + LOOKAHEAD) {
          // As camadas do perigo vêm por último na lista e primeiro aqui: se faltar voz, falta na melodia.
          for (const note of notesAt(beat, mood.place).reverse())
            if (target[note.layer] > 0 && graph.voices < MAX_MUSIC) sound(graph, note, graph.layers[note.layer], nextAt + (note.at ?? 0))
          beat++
          nextAt += beatSeconds(mood.place)
        }
      }),

    play: (events, playerId) =>
      safely(() => {
        if (!events.length || !graph || paused || !(level.effects > 0) || graph.ctx.state !== 'running') return
        const cues = soundsFor(events, playerId, turn)
        if (cues.length) turn++
        for (const cue of cues) effect(graph, cue.sound, cue.at, cue.pitch)
      }),

    tap: (kind) =>
      safely(() => {
        if (!graph || paused || !(level.effects > 0)) return
        // O clique que liga o som chega com ele ainda acordando: esse pode, mas só um, para não acumular.
        if (graph.ctx.state === 'running' || graph.voices === 0) effect(graph, kind)
      }),

    pause: () =>
      safely(() => {
        paused = true
        graph?.ctx.suspend().catch(() => {})
      }),

    resume: () =>
      safely(() => {
        paused = false
        if (graph) wake(graph)
      }),
  }
}
