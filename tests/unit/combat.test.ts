import { expect, test } from 'vitest'
import { BALANCE } from '../../src/content/balance'
import { SPECIES } from '../../src/content/species'
import { STARTER_BODY } from '../../src/core/body'
import { STARTERS } from '../../src/core/items'
import type { BodyPlan, Item, PartId, PlacedPart, PlayerState, World } from '../../src/core/types'
import { dist } from '../../src/core/vec'
import { findNaN, put } from '../helpers/creatures'
import { EAST, EMPTY, IDLE, newWorld, run } from '../helpers/world'

const at = (degrees: number): PlacedPart['at'] => ({ on: 'edge', angle: (degrees * Math.PI) / 180 })
const placed = (part: PartId, degrees: number, item: number | null = null): PlacedPart =>
  ({ uid: 50 + degrees, part, at: at(degrees), rot: 0, scale: 1, item })
/** Corpo do começo com mais estas peças. */
const wearing = (...parts: PlacedPart[]): BodyPlan => ({ ...STARTER_BODY, parts: [...STARTER_BODY.parts, ...parts] })

/** Jogador na origem olhando para +x, sem reposição e longe do ninho. */
function arena(over: Partial<PlayerState> = {}): World {
  const w = newWorld({ body: STARTER_BODY, ...over })
  w.spawning = false
  w.player.pos = { x: 0, y: 0 }
  return w
}
const frame = 1 / 60
const hits = (events: ReturnType<typeof run>, id: number) => events.flatMap((e) => (e.type === 'hit' && e.id === id ? [e.amount] : []))
/** Rival parado do mesmo tamanho, encostado no nariz do jogador, de costas para ele. */
const facingRival = (w: World, radius = 0.5) => put(w, 'mordisco', { x: 0.565 + 1.17 * radius, y: 0 }, radius, 0)

test('espinho fere quem encosta no setor dele, e só ali', () => {
  const front = arena({ body: wearing(placed('espinho', 0)) })
  facingRival(front)
  run(front, frame)
  expect(front.npcs[0]!.hp).toBeCloseTo(SPECIES.mordisco.life! - 10)
  const back = arena({ body: wearing(placed('espinho', 180)) })
  facingRival(back)
  run(back, frame)
  expect(back.npcs[0]!.hp).toBe(SPECIES.mordisco.life)
})

test('o tamanho pesa no dano, de metade ao dobro', () => {
  const damage = (radius: number) => {
    const w = arena({ body: wearing(placed('espinho', 0)) })
    const c = facingRival(w, radius)
    return hits(run(w, frame), c.id)[0]
  }
  expect(damage(0.4)).toBeCloseTo(12.5)
  expect(damage(0.2)).toBeCloseTo(20)
  expect(damage(2)).toBeCloseTo(5)
})

test('meio segundo entre golpes do mesmo par', () => {
  const w = arena({ body: wearing(placed('espinho', 0)) })
  const c = facingRival(w)
  c.hp = 1000
  const all = run(w, 1.4, () => {
    c.pos = { x: 1.15, y: 0 }
    w.player.pos = { x: 0, y: 0 }
    return IDLE
  })
  expect(hits(all, c.id)).toHaveLength(3)
})

test('mandíbula morde quem não cabe na boca', () => {
  const w = arena({ body: { ...STARTER_BODY, parts: [placed('mandibula', 0)] } })
  const c = facingRival(w)
  expect(hits(run(w, frame), c.id)).toEqual([expect.closeTo(12)])
  expect(c.alive).toBe(true)
})

test('placa segura metade do golpe no lado dela; nas costas, um pouco de todos', () => {
  const taken = (...parts: PlacedPart[]) => {
    const w = arena({ body: wearing(...parts) })
    put(w, 'mordisco', { x: 1.15, y: 0 }, 0.5, Math.PI)
    run(w, frame)
    return 100 - w.player.hp
  }
  expect(taken()).toBeCloseTo(12)
  expect(taken(placed('placa', 0))).toBeCloseTo(6)
  expect(taken(placed('placa', 180))).toBeCloseTo(12)
  expect(taken({ ...placed('placa', 1), at: { on: 'back', x: 0, y: 0 } })).toBeCloseTo(12 * 0.85)
})

test('nada segura mais de 70%', () => {
  const w = arena({ tree: ['m-mut', 'm-D'], body: wearing(placed('placa', 0)) })
  put(w, 'mordisco', { x: 1.15, y: 0 }, 0.5, Math.PI)
  run(w, frame)
  expect(100 - w.player.hp).toBeCloseTo(12 * 0.3)
})

test('vida zerada: o jogador morre, renasce cheio e não perde nada', () => {
  const w = arena({ growth: 40, dnaEarned: 30 })
  w.player.hp = 5
  put(w, 'mordisco', { x: 1.15, y: 0 }, 0.5, Math.PI)
  expect(run(w, frame)).toContainEqual({ type: 'playerDied', eaten: false })
  w.npcs = []
  run(w, 1.3)
  expect(w.player).toMatchObject({ alive: true, hp: 100, poison: null })
  expect(w.state).toMatchObject({ growth: 40, dnaEarned: 30 })
})

test('a vida volta depois de 5 s sem apanhar, e depressa no ninho', () => {
  const after = (seconds: number, nest = false) => {
    const w = arena()
    if (nest) w.player.pos = { ...EMPTY.nests[0]!.at }
    w.player.hp = 50
    w.player.hurtAt = 0
    run(w, seconds)
    return w.player.hp
  }
  expect(after(4.9)).toBe(50)
  expect(after(6)).toBeGreaterThan(55)
  expect(after(1.5, true)).toBe(100)
})

test('no ninho e logo depois de renascer, ninguém fere o jogador', () => {
  const w = arena()
  w.protectedUntil = 60
  put(w, 'mordisco', { x: 1.15, y: 0 }, 0.5, Math.PI)
  run(w, 0.5)
  expect(w.player.hp).toBe(100)
})

test('vencer um rival dá DNA e carne solta; presa ferida, só carne', () => {
  const win = (species: 'mordisco' | 'pingo') => {
    const w = arena({ body: wearing(placed('espinho', 0)) })
    const c = put(w, species, { x: 1.03, y: 0 }, 0.4)
    c.hp = 1
    const events = run(w, frame)
    return { w, events, id: c.id }
  }
  const { w, events, id } = win('mordisco')
  expect(events).toContainEqual({ type: 'died', id, by: 0 })
  expect(events).toContainEqual({ type: 'won', dna: 10 })
  expect(w.state).toMatchObject({ dnaEarned: 10, growth: 0 })
  expect(w.npcs).toEqual([])
  const meat = w.foods.filter((f) => f.kind === 'carne')
  expect(meat.length).toBeGreaterThanOrEqual(2)
  expect(meat.length).toBeLessThanOrEqual(5)
  const prey = win('pingo')
  expect(prey.w.state.dnaEarned).toBe(0)
  expect(prey.w.foods.length).toBeGreaterThan(0)
})

test('sem sorte, a chance de peça cresce até cair uma, e só cai o que a criatura usava', () => {
  const w = arena({ body: wearing(placed('espinho', 0)) })
  const worn = SPECIES.mordisco.body.parts.map((p) => p.part).filter((p) => !STARTERS.includes(p))
  let dry = 0
  let worst = 0
  const drops: Item[] = []
  for (let i = 0; i < 300; i++) {
    w.player.pos = { x: 0, y: 0 }
    w.player.hp = 100
    w.foods = []
    w.strikes.clear()
    put(w, 'mordisco', { x: 1.15, y: 0 }, 0.5).hp = 1
    run(w, frame)
    const found = [...w.pickups.map((p) => p.item), ...w.state.items]
    if (found.length) dry = 0
    else dry++
    worst = Math.max(worst, dry)
    expect(w.state.dryStreak).toBe(dry)
    drops.push(...found)
    w.pickups = []
    w.state.items = []
  }
  expect(worst).toBeLessThanOrEqual(9)
  expect(drops.length).toBeGreaterThan(60)
  for (const d of drops) expect(worn).toContain(d.part)
})

test('presa engolida não solta peça nem conta como vitória', () => {
  const w = newWorld()
  w.spawning = false
  w.player.pos = { x: 0, y: 0 }
  put(w, 'pingo', { x: 0.8, y: 0 }, 0.2)
  const events = run(w, frame)
  expect(events.some((e) => e.type === 'won')).toBe(false)
  expect(w.state.dryStreak).toBe(0)
})

test('comer rende um quarto do crescimento em DNA', () => {
  const w = arena()
  w.foods = [{ id: 1, kind: 'alga', pos: { x: 0.7, y: 0 }, radius: 0.15 }]
  run(w, frame)
  expect(w.state.growth).toBeCloseTo(1)
  expect(w.state.dnaEarned).toBeCloseTo(BALANCE.dnaShare)
})

test('Toxinas envenena quem apanha, e quem morre do veneno conta como vitória', () => {
  const w = arena({ tree: ['n-D'], body: wearing(placed('espinho', 0)) })
  const c = facingRival(w)
  run(w, frame)
  const hp = c.hp
  w.player.pos = { x: -40, y: 0 }
  run(w, 2)
  expect(c.hp).toBeLessThan(hp - 5)
  c.hp = 0.1
  c.poison = { until: w.tick + 120, by: 0 }
  expect(run(w, 1)).toContainEqual({ type: 'won', dna: 10 })
})

test('ricochete devolve parte do golpe seguro', () => {
  const plate: Item = { uid: 7, part: 'placa', tier: 'aberrante', bonuses: [{ id: 'ricochete', value: 1 }], favorite: false, keep: false }
  const w = arena({ items: [plate], body: wearing(placed('placa', 0, 7)) })
  const c = put(w, 'mordisco', { x: 1.15, y: 0 }, 0.5, Math.PI)
  expect(hits(run(w, frame), c.id)).toEqual([expect.closeTo(6)])
})

test('mutações: fotossíntese cura e não come carne; casca viva tira o jato; frenético tira vida e recarrega antes', () => {
  const photo = newWorld({ tree: ['n-mut2'] })
  expect(photo.stats.eats).toMatchObject({ alga: expect.closeTo(0.7), carne: 0 })
  photo.spawning = false
  photo.player.pos = { x: 0, y: 0 }
  photo.player.hp = 50
  photo.player.hurtAt = photo.tick
  run(photo, 2)
  expect(photo.player.hp).toBeCloseTo(54)
  const jet = wearing(placed('jato', 180))
  expect(newWorld({ body: jet, tree: ['m-mut'] }).stats.ability).toBeNull()
  const wild = newWorld({ body: jet, tree: ['t-mut'] })
  expect(wild.stats.ability).toMatchObject({ part: 'jato', seconds: 0.4, recharge: 2 })
  expect(wild.player.hp).toBeCloseTo(70)
})

test('dois da mesma espécie só se empurram', () => {
  const w = arena()
  w.player.pos = { x: 50, y: 50 }
  put(w, 'espeto', { x: 0, y: 0 }, 0.5, 0)
  put(w, 'espeto', { x: 1.2, y: 0 }, 0.5, Math.PI)
  expect(run(w, 1).filter((e) => e.type === 'hit')).toEqual([])
})

test('cílios trazem a comida de até 2 raios', () => {
  const eaten = (x: number) => {
    const w = arena({ body: wearing(placed('cilios', 40)) })
    w.foods = [{ id: 1, kind: 'alga', pos: { x: x * 0.5, y: 0 }, radius: 0.05 }]
    run(w, 3)
    return !w.foods.length
  }
  expect(eaten(-1.9)).toBe(true)
  expect(eaten(2.6)).toBe(false)
})

test('luta comprida no meio da multidão não gera número inválido', () => {
  const w = newWorld({ level: 4, body: wearing(placed('espinho', 0), placed('espinho', 90)) })
  for (let i = 0; i < 12; i++) put(w, i % 2 ? 'mordisco' : 'espeto', { x: Math.cos(i) * 6, y: Math.sin(i) * 6 }, 1.3)
  w.player.pos = { x: 0, y: 0 }
  run(w, 20, (s) => ({ ...EAST, dir: { x: Math.cos(s.tick / 50), y: Math.sin(s.tick / 50) } }))
  expect(findNaN(w)).toBeNull()
})

const near = (w: World, a: World['npcs'][number]) => dist(a.pos, w.player.pos)
test('Mordisco com fome vem atacar; satisfeito, não', () => {
  const chase = (hunger: number) => {
    const w = arena()
    const c = put(w, 'mordisco', { x: 6, y: 0 }, 0.5)
    c.mind.hunger = hunger
    run(w, 2.5)
    return { state: c.mind.state, d: near(w, c) }
  }
  expect(chase(1)).toMatchObject({ state: 'lutar' })
  expect(chase(1).d).toBeLessThan(5)
  expect(chase(0).state).not.toBe('lutar')
})

test('depois de morder, o rival recua antes de voltar', () => {
  const w = arena()
  const c = put(w, 'mordisco', { x: 1.3, y: 0 }, 0.5, Math.PI)
  c.mind.hunger = 1
  const all = run(w, 4)
  const n = hits(all, 0).length
  expect(n).toBeGreaterThanOrEqual(1)
  expect(n).toBeLessThanOrEqual(3)
})

test('Espeto só briga com quem o fere, e foge quando está mal', () => {
  const w = arena()
  const c = put(w, 'espeto', { x: 3, y: 0 }, 0.5)
  run(w, 1)
  expect(c.mind.state).not.toBe('lutar')
  c.mind.foe = 0
  c.mind.foeUntil = w.tick + 600
  run(w, 1)
  expect(c.mind.state).toBe('lutar')
  c.hp = 10
  const from = near(w, c)
  run(w, 1.5)
  expect(c.mind.state).toBe('fugir')
  expect(near(w, c)).toBeGreaterThan(from)
})

test('a carne solta nunca cai dentro de pedra', () => {
  const rock = { at: { x: 2.2, y: 0 }, radius: 1 }
  for (let seed = 1; seed < 20; seed++) {
    const w = newWorld({ body: wearing(placed('espinho', 0)) }, { ...EMPTY, rocks: [rock] }, seed)
    w.spawning = false
    w.player.pos = { x: 0, y: 0 }
    put(w, 'virgula', { x: 1.15, y: 0 }, 0.6).hp = 1
    run(w, frame)
    expect(w.foods.length).toBeGreaterThan(0)
    for (const f of w.foods) expect(dist(f.pos, rock.at)).toBeGreaterThan(rock.radius + f.radius - 1e-6)
  }
})
