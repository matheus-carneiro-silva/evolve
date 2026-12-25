import { levelForGrowth } from '../core/growth'
import type { MapId, NestId, PartId, PlayerState } from '../core/types'

export interface SaveV1 {
  version: 1
  savedAt: number
  player: PlayerState
  unlocked: PartId[]
  capsules: string[]
  bosses: string[]
  hints: string[]
  visited: MapId[]
  at: { map: MapId; nest: NestId }
  finished: boolean
}

type Dict = Record<string, unknown>
const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v)

function check(ok: boolean, what: string): asserts ok {
  if (!ok) throw new Error(`Salvamento inválido: ${what}`)
}

const amount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0

/** Confere e converte qualquer salvamento conhecido para o formato atual. Lança se não reconhecer. */
export function migrate(raw: unknown): SaveV1 {
  check(isDict(raw) && raw.version === 1, 'versão desconhecida')
  const { player, at } = raw
  check(isDict(player) && amount(player.growth) && amount(player.dnaEarned), 'jogador')
  const level = player.level
  check(typeof level === 'number' && Number.isInteger(level) && level >= 1 && level <= 10, 'nível')
  check(isDict(player.body) && Array.isArray(player.body.parts) && player.body.parts.length > 0, 'corpo')
  check(isDict(at) && typeof at.map === 'string' && typeof at.nest === 'string', 'lugar')
  for (const list of ['unlocked', 'capsules', 'bosses', 'hints', 'visited'])
    check(Array.isArray(raw[list]), list)
  check(amount(raw.savedAt), 'data')
  // Se os limiares mudarem numa atualização, vale o que for melhor para quem joga.
  const fair = Math.max(level, levelForGrowth(player.growth))
  return { ...raw, player: { ...player, level: fair } } as unknown as SaveV1
}
