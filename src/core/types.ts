import type { Grid } from './grid'

export type Vec2 = { x: number; y: number }
export type Id = number

export type PartId = 'filtro' | 'mandibula' | 'tromba' | 'olho' | 'cauda' | 'nadadeira' | 'jato' | 'espinho' | 'placa' | 'cilios'
  | 'caudadupla' | 'olhocomposto' | 'antena' | 'veneno' | 'choque' | 'ferrao' | 'casca'
export type SpeciesId = 'pingo' | 'virgula' | 'bocarra' | 'espeto' | 'mordisco' | 'bolhao'
  | 'girino' | 'bolota' | 'fiapo' | 'ferroz' | 'cascudo' | 'lodeiro' | 'papatudo' | 'sugador'
export type BossId = 'bolhao' | 'sugador'
export type MapId = 'gota' | 'poca'
export type NestId = string

export interface PlacedPart {
  uid: number
  part: PartId
  /** Ângulo no contorno (0 = nariz, π = traseira) ou ponto nas costas, de -1 a 1. */
  at: { on: 'edge'; angle: number } | { on: 'back'; x: number; y: number }
  rot: number
  scale: number
  /** Item da pessoa usado aqui, ou null para peça inicial ou de espécie. */
  item: number | null
}

export type Tier = 'comum' | 'mutante' | 'aberrante'
export type BonusId = string

/** Uma peça encontrada, com as suas variações. */
export interface Item {
  uid: number
  part: PartId
  tier: Tier
  bonuses: { id: BonusId; value: number }[]
  favorite: boolean
  /** Nunca pode ser desfeita. */
  keep: boolean
}

export interface BodyPlan {
  length: number
  width: number
  color1: string
  color2: string
  pattern: 'listras' | 'pintas' | 'liso'
  parts: PlacedPart[]
}

/** Os três primeiros valem para o corpo todo; os outros, só para a peça que os traz. */
export type StatId =
  | 'velocidade'
  | 'giro'
  | 'visao'
  | 'rendimento'
  | 'alcance'
  | 'duracaoJato'
  | 'recargaJato'
  | 'vida'
  | 'dano'
  | 'defesa'
export type RuleId =
  | 'planar'
  | 'triturar'
  | 'sifao'
  | 'esguicho'
  | 'jato-faminto'
  | 'cauda-livre'
  | 'quimiotaxia'
  | 'venenoso'
  | 'ricochete'
  | 'ima'
  | 'toxinas'
  | 'casca-viva'
  | 'fotossintese'
  | 'frenetico'
  | 'mira'
  | 'grudento'
  | 'dreno'

/** O que uma célula tem de corpo, movimento e controle. Vem só da árvore. */
export type Trait = 'membrana' | 'motilidade' | 'nucleo'
export type Needs = Partial<Record<Trait, number>>
/** Com `part`, melhora só o que essa peça faz; sem, vale para o corpo todo. */
export type TreeEffect =
  | { trait: Trait; add: number }
  | { stat: StatId; percent: number; part?: PartId }
  | { rule: RuleId; part?: PartId }

export interface TreeNode {
  id: string
  name: string
  region: Trait
  kind: 'pequeno' | 'notavel' | 'mutacao'
  at: Vec2
  /** Vizinhos, nos dois sentidos, ou 'centro'. */
  links: string[]
  effects: TreeEffect[]
}
export type Effect = { stat: 'velocidade' | 'giro' | 'visao'; percent: number }

export interface BonusDef {
  part: PartId
  name: string
  /** Faixa do valor, que é a porcentagem somada. */
  range?: [number, number]
  effect: { stat: StatId } | { rule: RuleId }
}

export interface PartDef {
  name: string
  group: 'boca' | 'nado' | 'defesa' | 'sentido' | 'habilidade'
  /** Onde a peça pode ir: no contorno, nas costas ou nos dois. */
  slots: ('edge' | 'back')[]
  effects: Effect[]
  /** Quanto aproveita de cada alimento. */
  eats?: Record<FoodKind, number>
  /** Dano da mordida. */
  bite?: number
  /** Fere quem encosta neste setor: dano e meia abertura. */
  spike?: { damage: number; half: number }
  /** Parte do dano que segura neste setor; nas costas, segura um pouco em tudo. */
  guard?: { block: number; half: number; back?: number }
  /** Atrai a comida solta até tantos raios do corpo. */
  lure?: number
  /** Duração e recarga, em segundos. */
  power?: { seconds: number; recharge: number }
  /** Rende inteira só no terço de trás. */
  bestBehind?: boolean
  /** O que a peça achada pede: a característica principal e a que a aberrante pede a mais. */
  needs?: { main: [Trait, number]; also?: [Trait, number]; wild: [Trait, number] }
  /** Só entra no contorno até este ângulo do nariz. */
  front?: number
  /** Mostra quem se esconde na lama. */
  reveals?: true
  /** Aponta para a comida e o ninho mais próximos. */
  points?: true
}

export interface Mouth {
  /** Lugar no corpo e alcance em volta dele, em raios. */
  at: Vec2
  reach: number
  eats: Record<FoodKind, number>
  /** Puxa a comida solta que estiver perto. */
  pulls: boolean
  bite: number
}

/** Pedaço do contorno que fere ou protege, em ângulos do corpo. */
export interface Sector {
  angle: number
  half: number
  /** Dano que causa ou parte do dano que segura. */
  value: number
}

/** O que a build faz: multiplicadores sobre o valor básico. */
export interface Stats {
  speed: number
  turn: number
  vision: number
  /** O melhor aproveitamento de cada alimento entre as bocas. */
  eats: Record<FoodKind, number>
  /** Maior alvo que engole, em fração do próprio raio. */
  engulf: number
  mouths: Mouth[]
  rules: ReadonlySet<RuleId>
  /** `force` e `reach` multiplicam o dano e o alcance; sem eles, 1. */
  ability: { part: PartId; seconds: number; recharge: number; force?: number; reach?: number } | null
  life: number
  spikes: Sector[]
  guards: Sector[]
  /** Golpes que envenenam. */
  venom: boolean
  /** De quantos raios a comida vem. */
  lure: number
  reveals: boolean
  points: boolean
}

export interface Circle {
  at: Vec2
  radius: number
}

export type CystId = string

/** Bolha com uma peça à vista, aberta a mordidas. */
export interface CystDef extends Circle {
  id: CystId
  part: PartId
  /** Sempre comum, e nunca vira DNA. */
  fixed?: true
  /** Criatura que não sai de perto. */
  guard?: SpeciesId
}

/** Faixa de água que arrasta quem passa. */
export interface CurrentDef {
  from: Vec2
  to: Vec2
  /** Meia largura. */
  width: number
}

export interface NestDef {
  id: NestId
  at: Vec2
  radius: number
}

export interface AbundanceDef {
  id: string
  at: Vec2
  /** Raio médio do bloco. */
  radius: number
  kind: 'algas' | 'carcaca'
  crowd: number
  regrowSeconds: number
}

export interface MapDef {
  id: MapId
  radius: number
  /** Quanto as medidas fixas crescem em relação à Gota. */
  scale: number
  /** Maior nível a que se chega comendo aqui. */
  top: number
  winDna: number
  prey: SpeciesId[]
  rivals: SpeciesId[]
  giant: SpeciesId
  /** Onde se chega vindo de outro ambiente. */
  arrival: NestId
  look: { deep: string; shallow: string; shapes: [string, string]; rock: [string, string]; sun: number }
  /** Lama: nada-se devagar, e quem está nela se esconde. */
  mud: Circle[]
  /** Pedras que se empurram. */
  loose: Circle[]
  nests: NestDef[]
  /** Pedras sólidas. */
  rocks: Circle[]
  cysts: CystDef[]
  /** Onde o gigante não entra. */
  calm: Circle | null
  abundances: AbundanceDef[]
  currents: CurrentDef[]
  /** Raio da arena em volta do chefe. */
  boss: ({ id: BossId } & Circle) | null
}

export interface PlayerState {
  body: BodyPlan
  items: Item[]
  /** Passivas compradas. */
  tree: string[]
  growth: number
  level: number
  dnaEarned: number
  /** Vitórias seguidas sem achar peça. */
  dryStreak: number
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
  /** Passo até o qual mastiga a última mordida no bloco. */
  chewUntil: number
  hp: number
  /** Passo do último dano sofrido. */
  hurtAt: number
  poison: { until: number; by: Id } | null
  /** Passo até o qual fica paralisado. */
  stunUntil: number
}

export type AiState = 'passear' | 'comer' | 'fartura' | 'cacar' | 'lutar' | 'fugir'

export interface Mind {
  state: AiState
  /** Passo em que entrou no estado atual. */
  since: number
  heading: number
  goal: Vec2 | null
  /** 0 = satisfeito, 1 = faminto. */
  hunger: number
  /** Passo até o qual o caçador descansa. */
  tiredUntil: number
  /** Quem feriu esta criatura, e até quando ela se lembra. */
  foe: Id | null
  foeUntil: number
  /** Passo até o qual se afasta depois de um golpe. */
  recoilUntil: number
  /** Cisto que protege. */
  guard: CystId | null
}

export interface Boss {
  id: BossId
  body: Npc
  /** Bolhão: mirar, inflar, investir, cansado. Sugador: sugar, cuspir, reposicionar, engasgado. */
  phase: 'dorme' | 'mirar' | 'inflar' | 'investir' | 'cansado' | 'sugar' | 'cuspir' | 'reposicionar' | 'engasgado'
  since: number
  /** Direção da investida. */
  aim: number
}

export interface AbundanceState {
  id: string
  /** Grade do bloco: distância de cada casa até a superfície, positiva dentro. */
  depth: number[]
  /** Casas sólidas do bloco inteiro e as que ainda restam. */
  whole: number
  solid: number
  /** Mordidas desde que cresceu. */
  bites: number
  phase: 'cheio' | 'esgotado'
  /** Segundos seguidos com o jogador longe. */
  awayFor: number
}

/** Outro da mesma espécie, que vem quando é chamado. */
export interface Mate {
  body: Creature
  phase: 'vindo' | 'danca'
  /** Passo em que a fase começou. */
  since: number
  /** Lado do jogador em que a dança começou. */
  from: number
}

export type Npc = Creature & { species: SpeciesId; mind: Mind }

export interface SpeciesDef {
  id: SpeciesId
  role: 'presa' | 'rival' | 'gigante' | 'chefe'
  life?: number
  body: BodyPlan
  radius: [number, number]
  /** Fração da velocidade base do jogador no nível atual. */
  speedFactor: number
  /** Quem é enorme vira devagar. Sem isto, 1. */
  turnFactor?: number
  diet: 'algas' | 'carne'
  sight: number
  /** Seus golpes envenenam. */
  venom?: true
  /** Espera na lama. */
  lurks?: true
}

export type FoodKind = 'alga' | 'carne'

export interface Food {
  id: Id
  kind: FoodKind
  pos: Vec2
  radius: number
}

export interface World {
  map: MapDef
  rng: Rng
  /** Passos desde o início. */
  tick: number
  nextId: Id
  player: Creature
  npcs: Npc[]
  mate: Mate | null
  /** Passo a partir do qual dá para chamar outro par. */
  mateReadyAt: number
  /** Passos em que a habilidade fica pronta de novo e em que o efeito acaba. */
  ability: { readyAt: number; until: number }
  state: PlayerState
  /** Calculado do corpo; mude o corpo só com setBuild. */
  stats: Stats
  foods: Food[]
  abundances: AbundanceState[]
  cysts: { id: CystId; hits: number; open: boolean }[]
  /** Peças soltas na água, esperando alguém pegar. */
  pickups: { item: Item; pos: Vec2; cyst: CystId | null }[]
  boss: Boss | null
  /** Chefes já vencidos. */
  bosses: BossId[]
  /** Pedras soltas do mapa, onde estão agora. */
  rubble: (Circle & { vel: Vec2 })[]
  /** Nuvens de veneno deixadas pelo jogador. */
  clouds: { pos: Vec2; radius: number; until: number }[]
  /** Passo do último golpe de cada atacante em cada alvo. */
  strikes: Map<string, number>
  /** Passo a partir do qual avisa de novo que a bolsa está cheia. */
  bagWarnAt: number
  creatureGrid: Grid<Creature>
  foodGrid: Grid<Food>
  /** Repõe criaturas e comida em volta do jogador. */
  spawning: boolean
  lastNest: NestId
  /** Ninho em que o jogador está agora. */
  inNest: NestId | null
  respawnAt: number
  protectedUntil: number
}

export interface Intent {
  dir: Vec2
  ability: boolean
  /** Chama um par. */
  mate?: boolean
}

export type GameEvent =
  | { type: 'ate'; food: FoodKind; dna: number; growth: number }
  | { type: 'levelUp'; level: number }
  | { type: 'died'; id: Id; by: Id }
  | { type: 'playerDied'; eaten: boolean }
  | { type: 'hit'; id: Id; by: Id; amount: number }
  | { type: 'won'; dna: number }
  | { type: 'bossPhase'; boss: BossId; phase: Boss['phase'] }
  | { type: 'bossDefeated'; boss: BossId }
  | { type: 'cystHit' | 'cystOpened'; cyst: CystId }
  | { type: 'itemFound'; item: Item }
  | { type: 'bagFull' }
  | { type: 'abilityUsed'; part: PartId }
  | { type: 'mated' }
  | { type: 'respawned' }
  | { type: 'nest'; nest: NestId }
