import { BALANCE } from '../content/balance'
import { PARTS } from '../content/parts'
import { levelForGrowth } from '../core/growth'
import { STARTERS } from '../core/items'
import { cleanTree } from '../core/tree'
import type { BossId, BodyPlan, Item, MapId, NestId, PartId, PlacedPart, PlayerState } from '../core/types'

export interface SaveV2 {
  version: 2
  savedAt: number
  player: PlayerState
  /** Cistos cuja peça já foi pega. */
  cysts: string[]
  bosses: BossId[]
  hints: string[]
  visited: MapId[]
  at: { map: MapId; nest: NestId }
  finished: boolean
}

const { minBody, maxBody, minPartScale, maxPartScale } = BALANCE

type Dict = Record<string, unknown>
const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v)

function check(ok: boolean, what: string): asserts ok {
  if (!ok) throw new Error(`Salvamento inválido: ${what}`)
}

const within = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && v >= min && v <= max
const amount = (v: unknown): v is number => within(v, 0, Number.MAX_VALUE)
const isUid = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0
const isTexts = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string')
const unique = (list: unknown[]) => new Set(list).size === list.length

const isPart = (v: unknown): v is PartId => typeof v === 'string' && Object.hasOwn(PARTS, v)
const isColor = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)

function isPlace(at: unknown): boolean {
  if (!isDict(at)) return false
  if (at.on === 'edge') return within(at.angle, -3.15, 3.15)
  return at.on === 'back' && within(at.x, -1, 1) && within(at.y, -1, 1)
}

/** Confere tudo o que o jogo lê do corpo, menos os itens. */
function checkBody(body: unknown): asserts body is BodyPlan {
  check(isDict(body) && within(body.length, minBody, maxBody) && within(body.width, minBody, maxBody), 'forma do corpo')
  check(isColor(body.color1) && isColor(body.color2), 'cores')
  check(['listras', 'pintas', 'liso'].includes(body.pattern as string), 'padrão')
  const { parts } = body
  check(Array.isArray(parts), 'peças')
  for (const p of parts as unknown[])
    check(
      isDict(p) && isUid(p.uid) && isPart(p.part) && isPlace(p.at) && within(p.rot, -0.8, 0.8) && within(p.scale, minPartScale, maxPartScale),
      'peça',
    )
  check(unique((parts as PlacedPart[]).map((p) => p.uid)), 'peças repetidas')
  check((parts as PlacedPart[]).some((p) => PARTS[p.part].eats), 'boca')
}

function checkItems(items: unknown, body: BodyPlan): asserts items is Item[] {
  check(Array.isArray(items), 'itens')
  for (const i of items as unknown[]) {
    check(isDict(i) && isUid(i.uid) && isPart(i.part), 'item')
    check(['comum', 'mutante', 'aberrante'].includes(i.tier as string), 'tipo do item')
    check(typeof i.favorite === 'boolean' && typeof i.keep === 'boolean', 'marcas do item')
    check(
      Array.isArray(i.bonuses) &&
        i.bonuses.every((b: unknown) => isDict(b) && typeof b.id === 'string' && Number.isFinite(b.value)),
      'bônus',
    )
  }
  const owned = items as Item[]
  check(unique(owned.map((i) => i.uid)), 'itens repetidos')
  for (const p of body.parts)
    check(
      p.item === null ? STARTERS.includes(p.part) : owned.some((i) => i.uid === p.item && i.part === p.part),
      'item da peça',
    )
  check(unique(body.parts.flatMap((p) => (p.item === null ? [] : [p.item]))), 'item usado duas vezes')
}

/** Etapa 1: tromba e nadadeira faziam parte do corpo. Agora são encontradas, então viram itens da pessoa. */
function fromV1(player: Dict): Dict {
  checkBody(player.body)
  const items: Item[] = []
  const parts = player.body.parts.map((p) => {
    if (STARTERS.includes(p.part)) return { ...p, item: null }
    const uid = items.length + 1
    items.push({ uid, part: p.part, tier: 'comum', bonuses: [], favorite: false, keep: false })
    return { ...p, item: uid }
  })
  return { ...player, body: { ...player.body, parts }, items, tree: [], dryStreak: 0 }
}

/** Confere e converte qualquer salvamento conhecido para o formato atual. Lança se não reconhecer. */
export function migrate(raw: unknown): SaveV2 {
  check(isDict(raw) && (raw.version === 1 || raw.version === 2), 'versão desconhecida')
  check(isDict(raw.player), 'jogador')
  const player = raw.version === 1 ? fromV1(raw.player) : raw.player
  const cysts = raw.version === 1 ? [] : raw.cysts
  const { body, items, tree, growth, level, dnaEarned, dryStreak } = player
  check(amount(growth) && amount(dnaEarned) && isUid(dryStreak), 'progresso')
  check(Number.isInteger(level) && within(level, 1, 10), 'nível')
  checkBody(body)
  checkItems(items, body)
  const { at, bosses, hints, visited, savedAt } = raw
  check(isDict(at) && typeof at.map === 'string' && typeof at.nest === 'string', 'lugar')
  check(isTexts(tree) && isTexts(cysts) && isTexts(bosses) && isTexts(hints) && isTexts(visited), 'listas')
  check(amount(savedAt), 'data')
  return {
    version: 2,
    savedAt,
    // Se os limiares mudarem numa atualização, vale o que for melhor para quem joga.
    player: { body, items, tree: cleanTree(tree, dnaEarned), growth, level: Math.max(level, levelForGrowth(growth, bosses.includes('bolhao') ? 10 : 5)), dnaEarned, dryStreak },
    cysts,
    bosses: bosses as BossId[],
    hints,
    visited: visited as MapId[],
    at: { map: at.map as MapId, nest: at.nest },
    finished: raw.finished === true,
  }
}
