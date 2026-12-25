import { BALANCE } from '../content/balance'
import { DT } from './clock'
import { baseSpeed, radiusForLevel } from './growth'
import type { Creature, CurrentDef, Vec2, World } from './types'
import { clamp } from './vec'

/** De 0 a 1, quanto a correnteza pega neste ponto: mais forte no meio e suave nas pontas. */
export function currentAt({ from, to, width }: CurrentDef, p: Vec2): number {
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const length = Math.hypot(dx, dy)
  const along = ((p.x - from.x) * dx + (p.y - from.y) * dy) / length
  const across = Math.abs((p.x - from.x) * dy - (p.y - from.y) * dx) / length
  if (across >= width || along <= 0 || along >= length) return 0
  return (1 - (across / width) ** 2) * clamp(Math.min(along, length - along) / width, 0, 1)
}

/** Arrasta quem está na faixa. Nunca vence quem nada contra. */
export function drift(world: World, c: Creature) {
  const speed = baseSpeed(radiusForLevel(world.state.level)) * BALANCE.currentShare
  for (const current of world.map.currents) {
    const pull = currentAt(current, c.pos)
    if (!pull) continue
    const a = Math.atan2(current.to.y - current.from.y, current.to.x - current.from.x)
    c.pos.x += Math.cos(a) * speed * pull * DT
    c.pos.y += Math.sin(a) * speed * pull * DT
  }
}
