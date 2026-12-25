import { expect, test, vi } from 'vitest'
import { createAudio } from '../../src/audio/player'
import type { GameEvent } from '../../src/core/types'
import { newWorld } from '../helpers/world'

class Param {
  value = 0
  targets: number[] = []
  setValueAtTime(v: number) { this.value = v }
  linearRampToValueAtTime() {}
  exponentialRampToValueAtTime(v: number) { if (v <= 0) throw new RangeError('rampa até zero') }
  setTargetAtTime(v: number) { this.targets.push(v) }
}

/** O bastante do Web Audio para contar vozes e andar com o relógio à mão. */
class FakeContext {
  state = 'suspended'
  currentTime = 0
  sampleRate = 100
  destination = {}
  started: number[] = []
  live = new Set<object>()
  peak = 0
  gains: Param[] = []
  resume = vi.fn(async () => void (this.state = 'running'))
  suspend = vi.fn(async () => void (this.state = 'suspended'))
  private ends: { at: number; done: () => void }[] = []

  private node = () => ({ connect: (to: unknown) => to, disconnect() {}, gain: this.gain(), frequency: new Param(), Q: new Param(), delayTime: new Param(), threshold: new Param(), ratio: new Param(), knee: new Param(), attack: new Param(), release: new Param() })
  private gain() { const p = new Param(); this.gains.push(p); return p }
  private source = () => {
    const node = {
      ...this.node(),
      onended: null as (() => void) | null,
      start: (at: number) => {
        if (at < this.currentTime) throw new Error('nota no passado')
        this.started.push(at)
        this.live.add(node)
        this.peak = Math.max(this.peak, this.live.size)
      },
      stop: (at: number) => void this.ends.push({ at, done: () => { this.live.delete(node); node.onended?.() } }),
    }
    return node
  }
  createGain = this.node
  createBiquadFilter = this.node
  createDelay = this.node
  createDynamicsCompressor = this.node
  createWaveShaper = this.node
  createOscillator = this.source
  createBufferSource = this.source
  createBuffer = (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) })

  advance(seconds: number) {
    if (this.state !== 'running') return
    this.currentTime += seconds
    const due = this.ends.filter((e) => e.at <= this.currentTime)
    this.ends = this.ends.filter((e) => e.at > this.currentTime)
    for (const e of due) e.done()
  }
}

const ate: GameEvent = { type: 'ate', food: 'alga', dna: 1, growth: 1 }

function setup() {
  const ctx = new FakeContext()
  const context = vi.fn(() => ctx as unknown as AudioContext)
  const audio = createAudio({ context })
  const frames = (seconds: number, world: Parameters<typeof audio.update>[0] = null) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      audio.update(world)
      ctx.advance(1 / 60)
    }
  }
  return { ctx, context, audio, frames }
}
const awake = async () => {
  const s = setup()
  s.audio.unlock()
  await Promise.resolve()
  return s
}

test('nada é criado antes do primeiro toque', async () => {
  const { audio, context, ctx } = setup()
  audio.volumes({ music: 1, effects: 1 })
  audio.update(null)
  audio.play([ate], 0)
  audio.tap('toque')
  audio.pause()
  audio.resume()
  expect(context).not.toHaveBeenCalled()
  audio.unlock()
  audio.unlock()
  await Promise.resolve()
  expect(context).toHaveBeenCalledTimes(1)
  expect(ctx.state).toBe('running')
})

test('sem Web Audio, ou se ele falha, tudo segue mudo e sem erro', () => {
  const broken = { get state(): string { throw new Error('quebrado') } } as unknown as AudioContext
  for (const options of [{}, { context: () => { throw new Error('não') } }, { context: () => broken }]) {
    const audio = createAudio(options)
    audio.unlock()
    audio.volumes({ music: 1, effects: 1 })
    audio.update(newWorld())
    audio.play([ate], 0)
    audio.tap('erro')
    audio.pause()
    audio.resume()
  }
})

test('se o navegador recusa ligar o som, não sobra promessa rejeitada', async () => {
  const { audio, ctx } = setup()
  ctx.resume.mockRejectedValue(new Error('NotAllowed'))
  audio.unlock()
  await new Promise((r) => setTimeout(r))
  audio.play([ate], 0)
  expect(ctx.started).toHaveLength(0)
  // O próximo toque tenta de novo.
  audio.unlock()
  expect(ctx.resume).toHaveBeenCalledTimes(2)
})

test('a música é marcada um pouco à frente, sem buraco nem enxurrada', async () => {
  const { audio, ctx, frames } = await awake()
  frames(8)
  const beats = [...new Set(ctx.started)]
  expect(beats.length).toBeGreaterThan(6)
  expect(Math.max(...beats)).toBeLessThan(ctx.currentTime + 0.6)

  const before = ctx.started.length
  ctx.advance(60)
  audio.update(null)
  expect(ctx.started.length - before).toBeLessThan(8)
})

test('um engasgo de 150 ms não atrasa nenhuma nota', async () => {
  const notes = async (hiccup: number) => {
    const { audio, ctx } = await awake()
    for (let t = 0; t < 5; t += hiccup) {
      audio.update(null)
      ctx.advance(hiccup)
    }
    return ctx.started.filter((t) => t < 4.5).map((t) => t.toFixed(3))
  }
  expect(await notes(0.15)).toEqual(await notes(1 / 60))
})

test('com volume zero nada é marcado', async () => {
  const { audio, ctx, frames } = await awake()
  audio.volumes({ music: 0, effects: 1 })
  frames(4)
  expect(ctx.started).toHaveLength(0)
  audio.play([ate], 0)
  expect(ctx.started.length).toBeGreaterThan(0)

  const count = ctx.started.length
  audio.volumes({ music: 0, effects: 0 })
  audio.play([ate], 0)
  audio.tap('toque')
  expect(ctx.started).toHaveLength(count)
})

test('nunca passa de 24 vozes, e todas terminam', async () => {
  const { audio, ctx } = await awake()
  const w = newWorld()
  w.player.hp = 0.1
  for (let i = 0; i < 600; i++) {
    audio.update(w)
    audio.play([ate, { type: 'levelUp', level: 2 }, { type: 'playerDied', eaten: true }], w.player.id)
    ctx.advance(1 / 60)
  }
  expect(ctx.peak).toBeGreaterThan(12)
  expect(ctx.peak).toBeLessThanOrEqual(24)
  ctx.advance(10)
  expect(ctx.live.size).toBe(0)
})

test('em segundo plano para de vez, e volta só se já estava ligado', async () => {
  const { audio, ctx, frames } = await awake()
  frames(1)
  audio.pause()
  await Promise.resolve()
  expect(ctx.state).toBe('suspended')
  const count = ctx.started.length
  frames(5)
  audio.play([ate], 0)
  audio.tap('toque')
  expect(ctx.started).toHaveLength(count)
  audio.resume()
  await Promise.resolve()
  expect(ctx.state).toBe('running')
  frames(1)
  expect(ctx.started.length).toBeGreaterThan(count)
})

test('pausar antes do primeiro toque não impede o som depois', async () => {
  const { audio, ctx, frames } = setup()
  audio.pause()
  audio.unlock()
  await Promise.resolve()
  frames(1)
  expect(ctx.started.length).toBeGreaterThan(0)
})

test('o clique que liga o som também se ouve', () => {
  const { audio, ctx } = setup()
  // Aqui o contexto ainda está acordando.
  audio.unlock()
  ctx.state = 'suspended'
  audio.tap('toque')
  audio.tap('toque')
  expect(ctx.started).toHaveLength(1)
})

test('camadas e volumes mudam aos poucos', async () => {
  const { audio, ctx, frames } = await awake()
  const w = newWorld()
  w.npcs = []
  frames(1, w)
  const before = ctx.gains.flatMap((g) => g.targets).length
  audio.volumes({ music: 0.5, effects: 0.5 })
  expect(ctx.gains.flatMap((g) => g.targets).length).toBe(before + 2)
  const calm = ctx.started.length
  frames(10, w)
  const base = ctx.started.length - calm
  w.player.hp = w.stats.life * 0.05
  const tense = ctx.started.length
  frames(10, w)
  expect(ctx.started.length - tense).toBeGreaterThan(base * 1.3)
})
