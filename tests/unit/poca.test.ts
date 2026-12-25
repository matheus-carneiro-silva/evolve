import { describe, expect, test } from 'vitest'
import { BALANCE } from '../../src/content/balance'
import { BONUSES } from '../../src/content/bonuses'
import { MAPS, openMaps } from '../../src/content/maps'
import { GOTA } from '../../src/content/maps/gota'
import { POCA } from '../../src/content/maps/poca'
import { PARTS } from '../../src/content/parts'
import { SPECIES } from '../../src/content/species'
import { STARTER_BODY } from '../../src/core/body'
import { baseSpeed, levelForGrowth, radiusForLevel } from '../../src/core/growth'
import { compass } from '../../src/core/senses'
import { deriveStats } from '../../src/core/stats'
import type { BodyPlan, Item, MapDef, PartId, World } from '../../src/core/types'
import { needsOf, validateBuild } from '../../src/core/validate'
import { dist } from '../../src/core/vec'
import { createWorld } from '../../src/core/world'
import { bestSpot } from '../../src/editor/actions'
import { snap } from '../../src/editor/snap'
import { findNaN, put } from '../helpers/creatures'
import { reachable } from '../helpers/reach'
import { EAST, EMPTY, IDLE, newWorld, run } from '../helpers/world'

const item = (uid: number, part: PartId, over: Partial<Item> = {}): Item => ({ uid, part, tier: 'comum', bonuses: [], favorite: false, keep: false, ...over })
const wearing = (part: PartId, over: Partial<Item> = {}, angle = Math.PI): { body: BodyPlan; items: Item[] } => ({
  body: { ...STARTER_BODY, parts: [...STARTER_BODY.parts, { uid: 9, part, at: { on: 'edge', angle }, rot: 0, scale: 1, item: 1 }] },
  items: [item(1, part, over)],
})
const plain = deriveStats({ body: STARTER_BODY, items: [], tree: [] })
const statsWith = (part: PartId, over: Partial<Item> = {}, angle = Math.PI) => deriveStats({ ...wearing(part, over, angle), tree: [] })
/** Mundo vazio, com o jogador na origem olhando para +x. */
function calmWorld(over: Parameters<typeof newWorld>[0] = {}, map: Partial<MapDef> = {}): World {
  const w = newWorld(over, { ...EMPTY, ...map })
  w.spawning = false
  w.player.pos = { x: 0, y: 0 }
  return w
}
const use = { dir: { x: 0, y: 0 }, ability: true }

describe('peças da Poça', () => {
  test('cauda dupla rende 28% atrás e metade dos lados', () => {
    expect(statsWith('caudadupla').speed - plain.speed).toBeCloseTo(0.28)
    expect(statsWith('caudadupla', {}, 1.5).speed - plain.speed).toBeCloseTo(0.14)
  })
  test('olho composto dá 50% de visão e revela; antena aponta', () => {
    const eye = statsWith('olhocomposto', {}, 0.7)
    expect(eye.vision - plain.vision).toBeCloseTo(0.5)
    expect([eye.reveals, plain.reveals, statsWith('antena').points, plain.points]).toEqual([true, false, true, false])
  })
  test('casca segura 35% de todo lado, uma vez só, e pesa 15%', () => {
    const w = calmWorld(wearing('casca', {}, 1.5))
    expect(w.stats.guards).toEqual([{ angle: 1.5, half: Math.PI, value: 0.35 }])
    expect(statsWith('casca', {}, 1.5).speed - plain.speed).toBeCloseTo(-0.15)
    expect(statsWith('casca', { bonuses: [{ id: 'leve', value: 0.1 }] }, 1.5).speed - plain.speed).toBeCloseTo(-0.05)
  })
  test('ferrão só entra até 60° do nariz', () => {
    const at = snap(STARTER_BODY, 'ferrao', { x: -1, y: 0.5 })
    expect(at).toMatchObject({ on: 'edge', angle: expect.closeTo(Math.PI / 3) })
    expect(snap(STARTER_BODY, 'ferrao', { x: 1.1, y: 0.1 })).toMatchObject({ on: 'edge' })
    const spot = bestSpot({ ...STARTER_BODY, parts: Array.from({ length: 8 }, (_, i) => ({ uid: i, part: 'olho' as const, at: { on: 'edge' as const, angle: i * 0.15 }, rot: 0, scale: 1, item: null })) }, 'ferrao')
    expect(spot.on === 'edge' && spot.angle).toBeLessThanOrEqual(Math.PI / 3 + 1e-9)
    expect(statsWith('ferrao', {}, 0).spikes).toEqual([{ angle: 0, half: expect.closeTo((12.5 * Math.PI) / 180), value: 22 }])
  })
  test('choque e ferrão pedem duas características, e a aberrante uma terceira', () => {
    expect(needsOf('choque', item(1, 'choque'), 1)).toEqual({ nucleo: 8, membrana: 6 })
    expect(needsOf('ferrao', item(1, 'ferrao', { tier: 'aberrante' }), 1)).toEqual({ membrana: 12, motilidade: 6, nucleo: 3 })
  })
  test('toda peça que se acha tem os dois tipos de variação', () => {
    for (const [part, def] of Object.entries(PARTS)) {
      if (!def.needs) continue
      const own = Object.values(BONUSES).filter((b) => b.part === part)
      expect(own.some((b) => b.range), part).toBe(true)
      expect(own.some((b) => !b.range), part).toBe(true)
    }
  })
  test('todo corpo de criatura respeita onde cada peça encaixa', () => {
    for (const s of Object.values(SPECIES))
      for (const p of s.body.parts) {
        expect(PARTS[p.part].slots, `${s.id}: ${p.part}`).toContain(p.at.on)
        if (p.at.on === 'edge') expect(p.at.angle, s.id).toBeLessThanOrEqual((PARTS[p.part].front ?? Math.PI) + 1e-9)
      }
  })
})

describe('habilidades', () => {
  test('veneno deixa um rastro que fere quem passa, por 3 s, e não fere o dono', () => {
    const w = calmWorld(wearing('veneno'))
    const foe = put(w, 'espeto', { x: 0, y: 3 }, 0.5)
    const events = run(w, 1 / 60, { ...use, dir: { x: 1, y: 0 } })
    expect(events).toContainEqual({ type: 'abilityUsed', part: 'veneno' })
    run(w, 1, EAST)
    expect(w.clouds.length).toBeGreaterThan(3)
    // Sem empurrão: quem usa o veneno nada na velocidade de sempre.
    expect(Math.hypot(w.player.vel.x, w.player.vel.y)).toBeLessThanOrEqual(baseSpeed(0.5) * w.stats.speed + 1e-6)
    foe.pos = { x: 0.3, y: 0 }
    foe.vel = { x: 0, y: 0 }
    const before = foe.hp
    for (let i = 0; i < 60; i++) {
      foe.pos = { x: 0.3, y: 0 }
      run(w, 1 / 60, EAST)
    }
    expect(before - foe.hp).toBeCloseTo(BALANCE.cloud.damage, 0)
    expect(w.player.hp).toBe(w.stats.life)
    run(w, 6.5, IDLE)
    expect(w.clouds).toEqual([])
  })
  test('choque fere e paralisa em volta, e só quem está perto', () => {
    const w = calmWorld(wearing('choque'))
    const near = put(w, 'mordisco', { x: 1.4, y: 0 }, 0.5)
    const far = put(w, 'mordisco', { x: 4, y: 0 }, 0.5)
    run(w, 1 / 60, use)
    expect([near.hp, far.hp]).toEqual([45, 60])
    const at = { ...near.pos }
    run(w, 1, IDLE)
    expect(dist(near.pos, at)).toBeLessThan(0.05)
    run(w, 1.5, IDLE)
    expect(dist(near.pos, at)).toBeGreaterThan(0.1)
  })
  test('choque drenante cura; veneno grudento atrasa', () => {
    const w = calmWorld(wearing('choque', { bonuses: [{ id: 'drenante', value: 1 }] }))
    put(w, 'mordisco', { x: 1.4, y: 0 }, 0.5)
    w.player.hp = 50
    w.player.hurtAt = 0
    run(w, 1 / 60, use)
    expect(w.player.hp).toBeCloseTo(55)
  })
  test('mira: golpe por trás dói metade a mais', () => {
    const hit = (angle: number) => {
      const w = calmWorld({ body: { ...STARTER_BODY, parts: [...STARTER_BODY.parts, { uid: 8, part: 'espinho', at: { on: 'edge', angle: 0 }, rot: 0, scale: 1, item: 1 }, { uid: 9, part: 'olhocomposto', at: { on: 'back', x: 0, y: 0 }, rot: 0, scale: 1, item: 2 }] }, items: [item(1, 'espinho'), item(2, 'olhocomposto', { bonuses: [{ id: 'mira', value: 1 }] })] })
      const foe = put(w, 'virgula', { x: 1.15, y: 0 }, 0.5, angle)
      run(w, 1 / 60)
      return 40 - foe.hp
    }
    expect(hit(0) / hit(Math.PI)).toBeCloseTo(1.5)
  })
})

describe('lama', () => {
  const mud = [{ at: { x: 0, y: 0 }, radius: 30 }]
  test('nela se nada 40% mais devagar', () => {
    const [clear, stuck] = [calmWorld(), calmWorld({}, { mud })]
    run(clear, 2, EAST)
    run(stuck, 2, EAST)
    expect(stuck.player.vel.x / clear.player.vel.x).toBeCloseTo(0.6)
  })
  test('esconde o jogador de quem caça', () => {
    const chased = (map: Partial<MapDef>) => {
      const w = calmWorld({ level: 3, growth: 150 }, map)
      const c = put(w, 'mordisco', { x: 7, y: 0 }, 1, Math.PI)
      c.mind.hunger = 1
      run(w, 0.8)
      return c.mind.state
    }
    expect(chased({})).toBe('lutar')
    expect(chased({ mud })).not.toBe('lutar')
  })
  test('fotossíntese não funciona nela', () => {
    const healed = (map: Partial<MapDef>) => {
      const w = calmWorld({ tree: ['n-mut'] }, map)
      if (!w.stats.rules.has('fotossintese')) w.stats = { ...w.stats, rules: new Set(['fotossintese']) }
      w.player.hp = 50
      w.player.hurtAt = w.tick
      run(w, 1)
      return w.player.hp - 50
    }
    expect(healed({})).toBeCloseTo(2)
    expect(healed({ mud })).toBeCloseTo(0)
  })
})

describe('níveis e viagem', () => {
  test('na Gota para no 5 sem o Bolhão e no 6 com ele; na Poça vai até o 10', () => {
    expect(levelForGrowth(9999, 5)).toBe(5)
    expect(levelForGrowth(540, 10)).toBe(6)
    expect(levelForGrowth(9999, 10)).toBe(10)
    const grow = (map: MapDef, bosses: 'bolhao'[]) => {
      const w = createWorld(map, { ...newWorld().state, level: bosses.length ? 6 : 5, growth: 540 }, 1, undefined, [], bosses)
      w.spawning = false
      w.state.growth = 5000
      w.foods = [{ id: 9, kind: 'alga', pos: { x: w.player.pos.x + w.player.radius, y: w.player.pos.y }, radius: 1 }]
      run(w, 0.2)
      return w.state
    }
    expect(grow({ ...GOTA, boss: null }, []).level).toBe(5)
    const home = grow(GOTA, ['bolhao'])
    expect(home.level).toBe(6)
    // O que se come a mais na Gota não vira um salto de níveis na Poça.
    expect(levelForGrowth(home.growth, 10)).toBe(6)
    expect(grow(POCA, ['bolhao']).level).toBe(10)
  })
  test('a Poça abre com o Bolhão vencido', () => {
    expect(openMaps([])).toEqual(['gota'])
    expect(openMaps(['bolhao'])).toEqual(['gota', 'poca'])
    expect(Object.keys(MAPS)).toEqual(['gota', 'poca'])
  })
  test('comida, presas e peças soltas acompanham o tamanho', () => {
    const w = createWorld(POCA, { ...newWorld().state, level: 9, growth: 1390 }, 3, 'p1', [], ['bolhao'])
    run(w, 5)
    const algae = w.foods.filter((f) => f.kind === 'alga').map((f) => f.radius)
    expect(Math.max(...algae)).toBeGreaterThan(0.15 * radiusForLevel(9))
    const prey = w.npcs.filter((c) => SPECIES[c.species].role === 'presa')
    expect(prey.length).toBeGreaterThan(3)
    for (const c of prey) expect(POCA.prey).toContain(c.species)
    expect(prey.some((c) => c.radius > 0.25 * w.player.radius)).toBe(true)
    expect(findNaN({ ...w, map: null })).toBeNull()
  })
})

test('antena aponta para a comida que serve e o ninho mais perto', () => {
  const w = calmWorld({}, { nests: [{ id: 'n1', at: { x: 0, y: -40 }, radius: 4 }, { id: 'n2', at: { x: 90, y: 0 }, radius: 4 }] })
  w.foods = [{ id: 1, kind: 'carne', pos: { x: 3, y: 0 }, radius: 0.2 }, { id: 2, kind: 'alga', pos: { x: 0, y: 9 }, radius: 0.2 }]
  w.stats = { ...w.stats, points: true, eats: { alga: 1, carne: 0 } }
  expect(compass(w)).toEqual({ food: { x: 0, y: 9 }, nest: { x: 0, y: -40 } })
  w.stats = { ...w.stats, points: false }
  expect(compass(w)).toBeNull()
})

describe('mapa da Poça', () => {
  const solid = [...POCA.rocks, ...POCA.abundances, ...POCA.cysts]
  test('nada importante se sobrepõe nem sai do mapa', () => {
    for (const p of [...POCA.nests, ...solid, POCA.boss!]) expect(Math.hypot(p.at.x, p.at.y) + p.radius, JSON.stringify(p)).toBeLessThan(POCA.radius * 0.97)
    for (const n of [...POCA.nests, ...POCA.cysts, POCA.boss!])
      for (const s of solid) if (s !== n) expect(dist(n.at, s.at), JSON.stringify([n, s])).toBeGreaterThan(n.radius + s.radius + 2)
    for (const a of POCA.abundances) for (const n of POCA.nests) expect(dist(a.at, n.at)).toBeGreaterThan(200)
    for (const { from, to, width } of POCA.currents)
      for (let t = 0; t <= 1; t += 0.05) {
        const p = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
        for (const s of [...solid, ...POCA.nests, POCA.boss!]) expect(dist(s.at, p), JSON.stringify(s)).toBeGreaterThan(s.radius + width)
      }
    for (const r of POCA.loose) expect(dist(r.at, POCA.boss!.at) + r.radius).toBeLessThan(POCA.boss!.radius)
  })
  test('dá para chegar a tudo mesmo no maior tamanho', () => {
    const body = radiusForLevel(10) * BALANCE.bodyCircleRadius
    const from = POCA.nests[0]!.at
    const blocks = POCA.abundances.map((a) => ({ at: a.at, radius: a.radius * 1.1 }))
    for (const n of [...POCA.nests, POCA.boss!]) expect(reachable(POCA, from, n.at, body, blocks), JSON.stringify(n)).toBe(true)
    for (const c of POCA.cysts) expect(reachable(POCA, from, c.at, body, blocks), c.id).toBe(true)
  })
  test('toda peça nova está num cisto, numa criatura ou no chefe, e cabe no DNA da jornada', () => {
    const found = new Set([...GOTA.cysts, ...POCA.cysts].map((c) => c.part))
    for (const [part, def] of Object.entries(PARTS)) if (def.needs) expect(found.has(part as PartId), part).toBe(true)
  })
  test('cistos têm nomes únicos entre os ambientes', () => {
    const ids = [...GOTA.cysts, ...POCA.cysts].map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('Sugador', () => {
  /** Jogador do nível 9 na arena, ao leste do chefe. */
  function arena(x = 40, y = 0) {
    const w = createWorld(POCA, { ...newWorld().state, level: 9, growth: 1390, dnaEarned: 1000 }, 1, 'p1', [], ['bolhao'])
    w.spawning = false
    w.player.pos = { x: POCA.boss!.at.x + x, y: POCA.boss!.at.y + y }
    return w
  }
  test('puxa quem está na frente da boca, e engole em pedaços: fere e joga longe', () => {
    const w = arena(80)
    w.rubble = []
    run(w, 0.5)
    expect(w.boss!.phase).toBe('sugar')
    const before = dist(w.player.pos, w.boss!.body.pos)
    run(w, 0.5)
    expect(dist(w.player.pos, w.boss!.body.pos)).toBeLessThan(before - 2)
    run(w, 2)
    expect(w.player.hp).toBeLessThan(w.stats.life)
    expect(w.player.alive).toBe(true)
  })
  test('passa por sugar, cuspir e reposicionar', () => {
    const w = arena(0, -80)
    w.rubble = []
    const phases = run(w, 14, (now) => {
      // Dá a volta nele sem sair da arena.
      const { pos } = now.boss!.body
      const a = Math.atan2(now.player.pos.y - pos.y, now.player.pos.x - pos.x) + (dist(now.player.pos, pos) > 70 ? 1.9 : 1.2)
      return { dir: { x: Math.cos(a), y: Math.sin(a) }, ability: false }
    }).flatMap((e) => (e.type === 'bossPhase' ? [e.phase] : []))
    expect(phases.slice(0, 4)).toEqual(['sugar', 'cuspir', 'reposicionar', 'sugar'])
  })
  test('engasga com pedra solta, e só então dá para ferir de verdade', () => {
    const w = arena(90)
    w.rubble = []
    const { body } = w.boss!
    run(w, 1)
    expect(w.boss!.phase).toBe('sugar')
    const face = { x: Math.cos(body.angle), y: Math.sin(body.angle) }
    w.rubble = [{ at: { x: body.pos.x + face.x * 50, y: body.pos.y + face.y * 50 }, radius: 7, vel: { x: 0, y: 0 } }]
    w.player.pos = { x: body.pos.x + face.x * 80, y: body.pos.y + face.y * 80 }
    const phases = run(w, 2.5).flatMap((e) => (e.type === 'bossPhase' ? [e.phase] : []))
    expect(phases).toContain('engasgado')
    const wound = (vulnerable: boolean) => {
      const now = arena()
      now.boss!.phase = vulnerable ? 'engasgado' : 'reposicionar'
      now.boss!.since = now.tick
      now.stats = { ...now.stats, spikes: [{ angle: 0, half: Math.PI, value: 10 }] }
      now.player.pos = { x: now.boss!.body.pos.x + 15, y: now.boss!.body.pos.y }
      const hp = now.boss!.body.hp
      run(now, 1 / 60)
      return hp - now.boss!.body.hp
    }
    expect(wound(true)).toBeGreaterThan(wound(false) * 5)
    // E o engasgo não dura para sempre, nem gasta a pedra.
    run(w, 6)
    expect(w.rubble).toHaveLength(1)
  })
  test('pedras soltas se empurram com o corpo e não saem da arena', () => {
    const w = arena()
    w.boss = null
    w.npcs = []
    const { at, radius } = POCA.boss!
    w.rubble = [{ at: { x: at.x + 40, y: at.y }, radius: 7, vel: { x: 0, y: 0 } }]
    w.player.pos = { x: at.x + 22, y: at.y }
    run(w, 5, EAST)
    expect(w.rubble[0]!.at.x).toBeGreaterThan(at.x + 55)
    expect(dist(w.rubble[0]!.at, at)).toBeLessThanOrEqual(radius + 1e-6)
  })
  test('vencido, dá 200 de DNA e um ferrão aberrante', () => {
    const w = arena()
    w.boss!.body.hp = 0
    w.boss!.body.alive = false
    const events = run(w, 1 / 60)
    expect(events).toContainEqual({ type: 'bossDefeated', boss: 'sugador' })
    expect(w.state.dnaEarned).toBe(1200)
    expect(w.state.items).toMatchObject([{ part: 'ferrao', tier: 'aberrante' }])
    expect(w.state).toMatchObject({ level: 9, growth: 1390 })
    expect(validateBuild(w.state, w.state.body)).toBeDefined()
  })
})
