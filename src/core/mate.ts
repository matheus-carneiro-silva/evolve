import { BALANCE } from '../content/balance'
import { DT, STEPS_PER_SECOND } from './clock'
import { baseSpeed } from './growth'
import { between } from './rng'
import type { Circle, GameEvent, Mate, Vec2, World } from './types'
import { angleDelta, clamp, dist } from './vec'
import { makeCreature } from './world'

const seconds = (n: number) => Math.round(n * STEPS_PER_SECOND)

/** Dá para chamar um par agora? */
export const canCall = (world: World) =>
  world.player.alive && !world.mate && (!world.boss || world.boss.phase === 'dorme') && world.tick >= world.mateReadyAt

/** O caminho em linha reta passa longe do obstáculo? */
function clears(from: Vec2, to: Vec2, { at, radius }: Circle, margin: number) {
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const t = clamp(((at.x - from.x) * dx + (at.y - from.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
  return dist(at, { x: from.x + dx * t, y: from.y + dy * t }) > radius + margin
}

/** Fora da tela, dentro do mapa e, se der, com o caminho livre até o jogador. */
function entrance(world: World): Vec2 {
  const { player, map } = world
  const far = player.radius * BALANCE.viewRadii * 1.1
  const first = between(world.rng, -Math.PI, Math.PI)
  const spots = Array.from({ length: 24 }, (_, i) => {
    const a = first + (i / 24) * 2 * Math.PI
    return { x: player.pos.x + Math.cos(a) * far, y: player.pos.y + Math.sin(a) * far }
  }).filter((p) => Math.hypot(p.x, p.y) < map.radius * (1 - BALANCE.borderBand / 2))
  const solid = [...map.rocks, ...map.abundances]
  // Onde o jogador encosta numa pedra, nenhum caminho é livre: vale o que esbarra em menos.
  const hits = (p: Vec2) => solid.filter((s) => !clears(p, player.pos, s, player.radius * 0.5)).length
  return spots.reduce((best, p) => (hits(p) < hits(best) ? p : best), spots[0] ?? { x: 0, y: 0 })
}

/** Traz o par, faz a dança e avisa quando ela acaba. Devolve se o jogador está preso na dança. */
export function updateMate(world: World, called: boolean, events: GameEvent[]): boolean {
  const { player } = world
  if (!player.alive) world.mate = null
  if (called && canCall(world)) {
    const body = makeCreature(-1, 'player', entrance(world), player.radius * BALANCE.mateSize)
    world.mate = { body, phase: 'vindo', since: world.tick, from: 0 }
  }
  const { mate } = world
  if (!mate) return false
  const { body } = mate
  body.prev = { ...body.pos }
  body.prevAngle = body.angle
  body.radius = player.radius * BALANCE.mateSize
  if (mate.phase === 'vindo') {
    approach(world, mate)
    return false
  }
  dance(world, mate)
  if (world.tick - mate.since < seconds(BALANCE.danceSeconds)) return true
  world.mate = null
  world.mateReadyAt = world.tick + seconds(BALANCE.mateRestSeconds)
  events.push({ type: 'mated' })
  return true
}

/** Distância entre os centros quando os narizes se encostam. */
const touching = ({ state, player }: World) =>
  BALANCE.bodyHalfLength * state.body.length * player.radius * (1 + BALANCE.mateSize)

function approach(world: World, mate: Mate) {
  const { player, stats } = world
  const { body } = mate
  const ring = touching(world) * BALANCE.danceRing
  const d = dist(body.pos, player.pos)
  const speed = baseSpeed(player.radius) * Math.max(1, stats.speed) * BALANCE.mateSpeed
  go(body, player.pos, Math.min(speed * DT, Math.max(0, d - ring)))
  if (dist(body.pos, player.pos) > ring + 1e-3) return
  mate.phase = 'danca'
  mate.since = world.tick
  mate.from = Math.atan2(body.pos.y - player.pos.y, body.pos.x - player.pos.x)
  const safe = world.tick + seconds(BALANCE.danceSeconds + BALANCE.protectionSeconds)
  world.protectedUntil = Math.max(world.protectedUntil, safe)
}

function go(body: Mate['body'], to: Vec2, by: number) {
  const a = Math.atan2(to.y - body.pos.y, to.x - body.pos.x)
  const next = { x: body.pos.x + Math.cos(a) * by, y: body.pos.y + Math.sin(a) * by }
  body.vel = { x: (next.x - body.pos.x) / DT, y: (next.y - body.pos.y) / DT }
  body.pos = next
  turn(body, a)
}

const turn = (c: Mate['body'], to: number) => {
  const limit = BALANCE.danceTurn * DT
  c.angle = angleDelta(0, c.angle + clamp(angleDelta(c.angle, to), -limit, limit))
}

/** Uma volta em torno do jogador, que o acompanha com o olhar, e depois nariz com nariz. */
function dance(world: World, mate: Mate) {
  const { player } = world
  const { body } = mate
  const t = (world.tick - mate.since) / STEPS_PER_SECOND
  const lap = clamp(t / BALANCE.lapSeconds, 0, 1)
  const smooth = lap * lap * (3 - 2 * lap)
  const near = clamp((t - BALANCE.lapSeconds) / 0.3, 0, 1)
  const ring = touching(world) * (BALANCE.danceRing + (1 - BALANCE.danceRing) * near)
  const a = mate.from + smooth * 2 * Math.PI
  const next = { x: player.pos.x + Math.cos(a) * ring, y: player.pos.y + Math.sin(a) * ring }
  body.vel = { x: (next.x - body.pos.x) / DT, y: (next.y - body.pos.y) / DT }
  body.pos = next
  turn(body, lap > 0.1 && lap < 0.85 ? a + Math.PI / 2 : a + Math.PI)
  turn(player, a)
}
