import { expect, test } from 'vitest'
import { beatSeconds, moodOf, notesAt, RECIPES, soundsFor, type Cue } from '../../src/audio/score'
import { POCA } from '../../src/content/maps/poca'
import type { GameEvent, MapId, PartId } from '../../src/core/types'
import { put } from '../helpers/creatures'
import { newWorld } from '../helpers/world'

const ME = 0
const alga: GameEvent = { type: 'ate', food: 'alga', dna: 1, growth: 1 }
const names = (events: GameEvent[]) => soundsFor(events, ME).map((c) => c.sound)
const one = (event: GameEvent) => names([event])[0]
const notes = (place: MapId, beats = 512) => Array.from({ length: beats }, (_, i) => notesAt(i, place)).flat()

test.each<[GameEvent, Cue['sound']]>([
  [alga, 'alga'],
  [{ ...alga, food: 'carne' }, 'carne'],
  [{ type: 'levelUp', level: 2 }, 'nivel'],
  [{ type: 'playerDied', eaten: true }, 'morte'],
  [{ type: 'respawned' }, 'volta'],
  [{ type: 'won', dna: 5 }, 'vitoria'],
  [{ type: 'cystHit', cyst: 'c' }, 'batida'],
  [{ type: 'cystOpened', cyst: 'c' }, 'cisto'],
  [{ type: 'nest', nest: 'n' }, 'ninho'],
  [{ type: 'mated' }, 'par'],
  [{ type: 'bagFull' }, 'cheia'],
  [{ type: 'bossDefeated', boss: 'bolhao' }, 'triunfo'],
])('%o faz o som %s', (event, sound) => {
  expect(names([event])).toEqual([sound])
})

test('golpe levado e golpe dado soam diferentes, e briga dos outros é muda', () => {
  const hit = (id: number, by: number): GameEvent => ({ type: 'hit', id, by, amount: 2 })
  expect(one(hit(ME, 7))).toBe('ferida')
  expect(one(hit(7, ME))).toBe('golpe')
  expect(names([hit(7, 8), { type: 'died', id: 7, by: 8 }])).toEqual([])
})

test('cada habilidade e cada aviso do chefe tem o seu som', () => {
  const abilities = (['jato', 'veneno', 'choque'] as PartId[]).map((part) => one({ type: 'abilityUsed', part }))
  const phases = (['inflar', 'sugar', 'engasgado'] as const).map((phase) => one({ type: 'bossPhase', boss: 'sugador', phase }))
  expect(new Set([...abilities, ...phases]).size).toBe(6)
  expect([...abilities, ...phases]).not.toContain(undefined)
  expect(names([{ type: 'bossPhase', boss: 'bolhao', phase: 'dorme' }])).toEqual([])
})

test('muitos avisos no mesmo passo viram três sons, os mais importantes primeiro', () => {
  const cues = soundsFor([alga, alga, { type: 'hit', id: 7, by: ME, amount: 1 }, { type: 'nest', nest: 'n' }, { type: 'levelUp', level: 3 }, { type: 'playerDied', eaten: true }], ME)
  expect(cues.map((c) => c.sound)).toEqual(['morte', 'nivel', 'ninho'])
  // Um depois do outro, para não somarem.
  expect(cues[0]!.at).toBe(0)
  expect(cues[2]!.at).toBeGreaterThan(cues[1]!.at)
})

test('comer várias vezes varia a altura; o resto não se repete', () => {
  expect(new Set(soundsFor([alga, alga, alga], ME).map((c) => c.pitch)).size).toBe(3)
  const turns = Array.from({ length: 10 }, (_, turn) => soundsFor([alga], ME, turn)[0]!.pitch)
  expect(new Set(turns).size).toBeGreaterThan(3)
  for (let i = 1; i < turns.length; i++) expect(turns[i]).not.toBe(turns[i - 1])
  const hit: GameEvent = { type: 'hit', id: 7, by: ME, amount: 1 }
  expect(names([hit, hit, hit])).toEqual(['golpe'])
})

test('receitas curtas, audíveis e com poucas vozes', () => {
  for (const [name, voices] of Object.entries(RECIPES)) {
    expect(voices.length, name).toBeGreaterThan(0)
    expect(voices.length, name).toBeLessThanOrEqual(6)
    for (const v of voices) {
      expect(v.from, name).toBeGreaterThan(40)
      expect(v.to ?? v.from, name).toBeGreaterThan(40)
      expect((v.at ?? 0) + v.lasts, name).toBeLessThan(2.5)
    }
  }
})

test('o clima fica tenso perto de rival bravo, de gigante caçando ou com pouca vida', () => {
  const calm = newWorld()
  calm.npcs = []
  expect(moodOf(calm)).toEqual({ place: 'gota', tension: 0, boss: false })

  const tense = (species: 'espeto' | 'bocarra', state: 'lutar' | 'cacar' | 'passear', x: number) => {
    const w = newWorld()
    w.npcs = []
    put(w, species, { x: w.player.pos.x + x, y: w.player.pos.y }, 1).mind.state = state
    return moodOf(w).tension
  }
  expect(tense('espeto', 'lutar', 4)).toBeGreaterThan(0.6)
  expect(tense('bocarra', 'cacar', 6)).toBeGreaterThan(0.6)
  expect(tense('bocarra', 'cacar', 12)).toBeLessThan(tense('bocarra', 'cacar', 9))
  expect(tense('bocarra', 'cacar', 100)).toBe(0)
  expect(tense('bocarra', 'passear', 4)).toBe(0)

  calm.player.hp = calm.stats.life * 0.15
  expect(moodOf(calm).tension).toBeGreaterThan(0.5)
  expect(moodOf(calm).tension).toBeLessThanOrEqual(1)
})

test('a música do chefe só toca com ele acordado', () => {
  const w = newWorld({}, POCA)
  expect(w.boss).not.toBeNull()
  expect(moodOf(w)).toMatchObject({ place: 'poca', boss: false })
  w.boss!.phase = 'sugar'
  expect(moodOf(w).boss).toBe(true)
})

test('a música é sempre a mesma para a mesma batida, e não é um laço curto', () => {
  expect(notesAt(77, 'gota')).toEqual(notesAt(77, 'gota'))
  const melody = (from: number) => JSON.stringify(Array.from({ length: 32 }, (_, i) => notesAt(from + i, 'gota')))
  expect(melody(0)).not.toBe(melody(32))
})

test('a Gota é pentatônica e clara; a Poça, mais grave e lenta', () => {
  const base = (place: MapId) => notes(place).filter((n) => n.layer === 'base')
  const semitone = (f: number) => ((Math.round(12 * Math.log2(f / 261.63)) % 12) + 12) % 12
  for (const n of base('gota')) expect([0, 2, 4, 7, 9]).toContain(semitone(n.from))
  const mean = (place: MapId) => base(place).reduce((s, n) => s + Math.log2(n.from), 0) / base(place).length
  expect(mean('poca')).toBeLessThan(mean('gota') - 0.5)
  expect(beatSeconds('poca')).toBeGreaterThan(beatSeconds('gota'))
})

test.each<MapId>(['gota', 'poca'])('em %s há três camadas, com poucas notas ao mesmo tempo', (place) => {
  const all = notes(place)
  expect(new Set(all.map((n) => n.layer))).toEqual(new Set(['base', 'tensao', 'chefe']))
  const playing = all.reduce((s, n) => s + n.lasts, 0) / (512 * beatSeconds(place))
  expect(playing).toBeLessThan(10)
  // Alto-falante de celular não toca abaixo disto.
  for (const n of all) expect(n.from).toBeGreaterThan(60)
})
