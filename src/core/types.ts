export type Vec2 = { x: number; y: number }
export type Id = number

export type PartId = 'filtro' | 'mandibula' | 'tromba' | 'olho' | 'cauda' | 'nadadeira'
export type SpeciesId = 'pingo' | 'virgula' | 'bocarra'
export type MapId = 'gota'
export type NestId = string

export interface PlacedPart {
  uid: number
  part: PartId
  /** Ângulo no contorno (0 = nariz, π = traseira) ou ponto nas costas, de -1 a 1. */
  at: { on: 'edge'; angle: number } | { on: 'back'; x: number; y: number }
  rot: number
  scale: number
}

export interface BodyPlan {
  length: number
  width: number
  color1: string
  color2: string
  pattern: 'listras' | 'pintas' | 'liso'
  parts: PlacedPart[]
}

export interface NestDef {
  id: NestId
  at: Vec2
  radius: number
}

export interface AbundanceDef {
  id: string
  at: Vec2
  radius: number
  kind: 'algas' | 'carcaca'
  capacity: number
  crowd: number
  regrowSeconds: number
}

export interface MapDef {
  id: MapId
  radius: number
  nests: NestDef[]
  abundances: AbundanceDef[]
}

export interface PlayerState {
  body: BodyPlan
  growth: number
  level: number
  dnaEarned: number
}

export interface Rng {
  state: number
}

export interface Creature {
  id: Id
  species: SpeciesId | 'player'
  pos: Vec2
  /** Posição e ângulo do passo anterior, para o desenho interpolar. */
  prev: Vec2
  vel: Vec2
  angle: number
  prevAngle: number
  radius: number
  alive: boolean
}

export interface World {
  map: MapDef
  rng: Rng
  /** Passos desde o início. */
  tick: number
  nextId: Id
  player: Creature
  state: PlayerState
}

export interface Intent {
  dir: Vec2
  ability: boolean
}

export type GameEvent = { type: 'levelUp'; level: number }
