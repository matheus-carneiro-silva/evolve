import { SPECIES } from '../content/species'
import { between, nextFloat } from '../core/rng'
import type { GameEvent, MapId, PartId, Rng, World } from '../core/types'
import { clamp, dist } from '../core/vec'

/** Uma voz: um som que vai da frequência `from` à `to` e some. Tempos em segundos. */
export interface Voice {
  /** `ruido` é um chiado filtrado em torno da frequência. */
  wave: 'sine' | 'triangle' | 'sawtooth' | 'ruido'
  from: number
  to?: number
  /** Espera antes de começar. */
  at?: number
  lasts: number
  gain: number
  /** Tempo até o volume máximo. Sem isto, é um estalo macio. */
  attack?: number
  /** Corta os agudos acima desta frequência. */
  soft?: number
}

const tone = (from: number, to: number, lasts: number, gain: number, at = 0, wave: Voice['wave'] = 'sine'): Voice => ({ wave, from, to, lasts, gain, at })
const hiss = (from: number, to: number, lasts: number, gain: number, at = 0, attack = 0.02): Voice => ({ wave: 'ruido', from, to, lasts, gain, at, attack })
/** Notas em sequência, como um sininho dentro d'água. */
const chime = (notes: number[], every: number, lasts: number, gain = 0.22): Voice[] =>
  notes.map((f, i) => tone(f, f, lasts, gain, i * every, 'triangle'))

const [C4, E4, G4, A4, C5, D5, E5, G5, C6] = [261.6, 329.6, 392, 440, 523.3, 587.3, 659.3, 784, 1046.5]

export const RECIPES = {
  alga: [tone(340, 760, 0.09, 0.28)],
  carne: [tone(240, 520, 0.12, 0.34), tone(190, 90, 0.14, 0.26, 0.05, 'triangle'), hiss(900, 350, 0.1, 0.16)],
  nivel: [...chime([C5, E5, G5, C6], 0.09, 0.5), tone(C4, C4, 0.9, 0.2)],
  ferida: [tone(210, 75, 0.24, 0.5, 0, 'triangle'), hiss(700, 200, 0.16, 0.35, 0, 0.005)],
  golpe: [tone(420, 180, 0.1, 0.26, 0, 'triangle'), hiss(1500, 700, 0.07, 0.18, 0, 0.005)],
  morte: [tone(E4, 82, 1.1, 0.4, 0, 'triangle'), tone(G4, 98, 1.2, 0.22, 0.12), hiss(500, 120, 0.9, 0.25)],
  volta: [tone(200, C5, 0.5, 0.25), ...chime([G4, C5], 0.16, 0.5, 0.18)],
  vitoria: chime([G4, C5, E5], 0.08, 0.35, 0.2),
  batida: [tone(260, 150, 0.09, 0.35, 0, 'triangle'), hiss(2200, 1200, 0.05, 0.2, 0, 0.004)],
  cisto: [hiss(1800, 400, 0.25, 0.32, 0, 0.004), tone(170, 80, 0.2, 0.35, 0, 'triangle'), ...chime([E5, A4 * 2, C6], 0.08, 0.5, 0.16)],
  peca: chime([D5, G5, C6, G5 * 2], 0.07, 0.55, 0.2),
  cheia: [tone(A4, 415, 0.14, 0.22, 0, 'triangle'), tone(E4, 311, 0.22, 0.22, 0.15, 'triangle')],
  jato: [hiss(400, 1900, 0.4, 0.4), tone(150, 330, 0.25, 0.2)],
  veneno: [tone(300, 190, 0.18, 0.22), tone(240, 420, 0.13, 0.2, 0.14), tone(210, 370, 0.13, 0.18, 0.27), hiss(600, 300, 0.6, 0.2, 0, 0.15)],
  choque: [{ ...tone(1300, 160, 0.22, 0.2, 0, 'sawtooth'), soft: 2600 }, { ...tone(900, 220, 0.16, 0.18, 0.09, 'sawtooth'), soft: 2200 }, hiss(4200, 1800, 0.28, 0.25, 0, 0.003)],
  ninho: chime([G4, E5], 0.14, 0.8, 0.18),
  par: chime([E4, A4, C5, E5, G5], 0.11, 0.7, 0.18),
  // Avisos do chefe: o corpo enchendo, a água sendo puxada, o bote e a hora de atacar.
  inflar: [{ ...tone(85, 260, 0.9, 0.3, 0, 'sawtooth'), attack: 0.6, soft: 700 }, tone(170, 520, 0.9, 0.25)],
  sugar: [hiss(1600, 220, 1.4, 0.55, 0, 0.8), { ...tone(320, 70, 1.4, 0.3, 0, 'triangle'), attack: 0.5 }],
  bote: [hiss(300, 1300, 0.35, 0.45), tone(130, 70, 0.35, 0.4, 0, 'triangle')],
  aberto: [tone(300, 170, 0.12, 0.35, 0, 'triangle'), tone(330, 180, 0.12, 0.35, 0.17, 'triangle'), tone(270, 90, 0.4, 0.35, 0.34, 'triangle'), tone(G5, G5, 0.5, 0.14, 0.4)],
  triunfo: [...chime([C5, G4, C5, E5, G5], 0.13, 0.9), tone(C4 / 2, C4 / 2, 1.6, 0.3, 0.26, 'triangle')],
  toque: [tone(520, 700, 0.05, 0.16)],
  pronto: chime([G4, C5], 0.07, 0.25, 0.18),
  erro: [tone(220, 170, 0.15, 0.25, 0, 'triangle')],
} satisfies Record<string, Voice[]>

export type Sound = keyof typeof RECIPES

export interface Cue {
  sound: Sound
  /** Multiplica as frequências da receita. */
  pitch: number
  at: number
}

/** Quem vem primeiro ganha a vez quando há avisos demais. */
const PRIORITY: Sound[] = [
  'morte', 'triunfo', 'inflar', 'sugar', 'bote', 'aberto', 'ferida', 'nivel', 'cisto', 'peca', 'choque', 'veneno', 'jato',
  'volta', 'vitoria', 'par', 'ninho', 'cheia', 'batida', 'golpe', 'carne', 'alga',
]
const ABILITY: Partial<Record<PartId, Sound>> = { jato: 'jato', veneno: 'veneno', choque: 'choque' }
const PHASE: Partial<Record<Extract<GameEvent, { type: 'bossPhase' }>['phase'], Sound>> = {
  inflar: 'inflar',
  sugar: 'sugar',
  investir: 'bote',
  cuspir: 'bote',
  cansado: 'aberto',
  engasgado: 'aberto',
}
const SIMPLE = {
  levelUp: 'nivel',
  playerDied: 'morte',
  respawned: 'volta',
  won: 'vitoria',
  bossDefeated: 'triunfo',
  cystHit: 'batida',
  cystOpened: 'cisto',
  itemFound: 'peca',
  bagFull: 'cheia',
  mated: 'par',
  nest: 'ninho',
} satisfies Partial<Record<GameEvent['type'], Sound>>

function soundOf(event: GameEvent, playerId: number): Sound | undefined {
  switch (event.type) {
    case 'ate':
      return event.food
    case 'hit':
      return event.id === playerId ? 'ferida' : event.by === playerId ? 'golpe' : undefined
    case 'abilityUsed':
      return ABILITY[event.part]
    case 'bossPhase':
      return PHASE[event.phase]
    case 'died':
      return undefined
    default:
      return SIMPLE[event.type]
  }
}

const BITES = [1, 1.25, 1.125, 1.5, 1.335]

/** `turn` conta as chamadas, para mordidas seguidas não soarem iguais. */
export function soundsFor(events: readonly GameEvent[], playerId: number, turn = 0): Cue[] {
  const found: Sound[] = []
  for (const event of events) {
    const sound = soundOf(event, playerId)
    if (sound && (event.type === 'ate' || !found.includes(sound))) found.push(sound)
  }
  return found
    .sort((a, b) => PRIORITY.indexOf(a) - PRIORITY.indexOf(b))
    .slice(0, 3)
    .map((sound, i) => ({ sound, pitch: sound === 'alga' || sound === 'carne' ? BITES[(turn + i) % BITES.length]! : 1, at: i * 0.07 }))
}

export interface Mood {
  place: MapId
  /** De 0 a 1. */
  tension: number
  boss: boolean
}

export function moodOf(world: World): Mood {
  const { player, npcs, boss, stats, map } = world
  let tension = clamp(1.4 - (2 * player.hp) / stats.life, 0, 1)
  for (const c of npcs) {
    const { role, sight } = SPECIES[c.species]
    const threat = (role === 'rival' && c.mind.state === 'lutar') || (role === 'gigante' && c.mind.state === 'cacar')
    // Cheia até metade da vista dele, e zero onde ele já não enxerga.
    if (threat && c.alive) tension = Math.max(tension, clamp(2 - (2 * dist(c.pos, player.pos)) / (sight + player.radius), 0, 1))
  }
  return { place: map.id, tension, boss: boss !== null && boss.phase !== 'dorme' }
}

export type Layer = 'base' | 'tensao' | 'chefe'
export type Note = Voice & { layer: Layer }

const BAR = 8

interface Song {
  beat: number
  root: number
  /** Semitons acima da tônica. */
  scale: number[]
  /** Graus da escala de cada compasso. */
  chords: number[][]
  /** Chance de haver uma nota da melodia em cada batida. */
  busy: number
  soft: number
}

const SONGS: Record<MapId, Song> = {
  gota: { beat: 0.3, root: C5, scale: [0, 2, 4, 7, 9], chords: [[0, 2, 3], [4, 0, 2], [3, 1, 4], [1, 3, 4]], busy: 0.42, soft: 2400 },
  // Menor e com a quinta diminuta: a virada para o sombrio.
  poca: { beat: 0.44, root: 293.7, scale: [0, 3, 5, 6, 10], chords: [[0, 1, 4], [2, 0, 4], [1, 3, 0], [4, 2, 1]], busy: 0.26, soft: 900 },
}
const BOSS_BASS = [0, 0, 3, 0, 1, 0, 6, 5]

export const beatSeconds = (place: MapId) => SONGS[place].beat

/** As notas que começam nesta batida, em todas as camadas. */
export function notesAt(beatIndex: number, place: MapId): Note[] {
  const { beat, root, scale, chords, busy, soft } = SONGS[place]
  const step = beatIndex % BAR
  const bar = Math.floor(beatIndex / BAR)
  const chord = chords[bar % chords.length]!
  const pitch = (degree: number, octave: number) => root * 2 ** (octave + scale[degree % scale.length]! / 12)
  const notes: Note[] = []
  const add = (layer: Layer, voice: Voice) => notes.push({ layer, ...voice })

  if (step === 0) {
    const swell = { lasts: BAR * beat * 1.1, attack: BAR * beat * 0.5, soft }
    add('base', { wave: 'triangle', from: pitch(chord[0]!, -2), gain: 0.2, ...swell })
    add('base', { wave: 'triangle', from: pitch(chord[1]!, -1), gain: 0.08, ...swell })
    add('base', { wave: 'sine', from: pitch(chord[2]!, -1), gain: 0.08, ...swell })
  }
  // Dentro de cada grupo de quatro compassos, o terceiro repete o primeiro: soa como uma frase, e não como acaso.
  const phrase = bar % 4 === 2 ? bar - 2 : bar
  const rng: Rng = { state: Math.imul(phrase * BAR + step + 1, 0x9e3779b1) }
  if (nextFloat(rng) < (step % 4 === 0 ? busy + 0.25 : busy)) {
    const degree = step % 2 === 0 ? chord[Math.floor(between(rng, 0, chord.length))]! : Math.floor(between(rng, 0, scale.length))
    add('base', { wave: 'sine', from: pitch(degree, nextFloat(rng) < 0.25 ? 1 : 0), gain: between(rng, 0.09, 0.15), lasts: beat * 3, attack: 0.015 })
  }

  // Um coração batendo, e duas notas vizinhas que não se resolvem.
  if (step % 4 === 0)
    for (const at of [0, beat * 0.7]) add('tensao', { wave: 'triangle', from: 105, to: 65, at, lasts: 0.22, gain: at ? 0.3 : 0.42 })
  if (step % 2 === 1)
    add('tensao', { wave: 'triangle', from: pitch(chord[0]!, -1) * (step % 4 === 1 ? 1 : 2 ** (1 / 12)), lasts: beat * 1.6, gain: 0.13, attack: 0.03, soft: 1200 })

  const bass = pitch(0, -2) * 2 ** (BOSS_BASS[step]! / 12)
  add('chefe', { wave: 'sawtooth', from: bass, lasts: beat * 0.95, gain: 0.45, soft: 520 })
  if (step % 4 === 2) add('chefe', { wave: 'ruido', from: 900, to: 300, lasts: 0.16, gain: 0.5 })
  if (step === 0)
    for (const semitones of [0, 6])
      add('chefe', { wave: 'sawtooth', from: pitch(0, -1) * 2 ** ((semitones + (bar % 2)) / 12), lasts: BAR * beat, gain: 0.13, attack: beat * 3, soft: 800 })
  return notes
}
