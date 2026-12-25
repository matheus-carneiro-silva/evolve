export const BALANCE = {
  startRadius: 0.5,
  growthPerLevel: 1.4,
  baseSpeed: 5,
  speedExponent: 0.7,
  /** Segundos para a velocidade acompanhar a intenção. */
  acceleration: 0.4,
  /** Quantas vezes mais devagar perde velocidade quem plana. */
  glide: 3,
  /** Giro máximo, em radianos por segundo. */
  turnRate: 5,
  /** Faixa junto da borda em que a correnteza empurra de volta, como fração do raio do mapa. */
  borderBand: 0.1,
  /** Crescimento total para chegar a cada nível, a partir do 2. O 6 vem do Bolhão e recomeça do piso do 5. */
  levelThresholds: [50, 150, 310, 540, 540, 810, 1130, 1480, 1840],
  /** Parte do crescimento de comer que vira DNA. */
  dnaShare: 0.5,
  life: 100,
  /** Segundos sem dano até a vida voltar, e quanto dela volta por segundo. */
  healDelay: 5,
  healShare: 0.08,
  nestHealShare: 0.5,
  /** Tempo entre golpes do mesmo atacante no mesmo alvo. */
  strikeSeconds: 0.5,
  recoilSeconds: 0.8,
  /** Quanto o tamanho pesa no dano, no mínimo e no máximo. */
  sizeDamage: [0.5, 2] as [number, number],
  /** Nenhuma defesa segura mais do que isto. */
  maxBlock: 0.7,
  poisonSeconds: 3,
  poisonDamage: 4,
  photosynthesis: 2,
  /** Distância até onde se fere com espinho, além do corpo encostado. */
  spikeReach: 0.25,
  meatPieces: [2, 5] as [number, number],
  /** Chance de a criatura vencida soltar peça, e quanto cresce a cada vitória sem nada. */
  dropChance: 0.15,
  dropStreak: 0.1,
  dropOdds: { comum: 0.65, mutante: 0.28, aberrante: 0.07 },
  /** Rivais: parte da população, quantos no máximo e tamanho em relação ao jogador. */
  rivalShare: 0.3,
  maxRivals: 3,
  /** Quantos rivais a mais cabem perto de cada tipo de fartura. */
  crowdRivals: { algas: 1, carcaca: 3 },
  rivalRatio: [0.85, 1.15] as [number, number],
  rivalHunger: 0.6,
  /** Abaixo desta parte da vida, foge. */
  scaredShare: 0.35,
  /** Correnteza no meio da faixa, como fração da velocidade do jogador. */
  currentShare: 0.55,
  boss: { aim: 1.2, puff: 0.8, charge: 1.1, tired: 3, block: 0.9, damage: 25, puffDamage: 8, speed: 2.1, size: 1.28, dna: 100, leave: 1.7 },
  sucker: {
    /** Segundos de cada fase. */
    suck: 4, spit: 0.7, move: 2, choke: 4,
    /** Sucção: alcance em raios dele, meia abertura, giro por segundo e força em relação ao nado do jogador. */
    reach: 6, half: 0.6, turn: 0.9, pull: 0.8, rockPull: 1.1,
    /** Até onde se afasta do meio da arena, como fração dela. */
    roam: 0.55,
    damage: 25, spitDamage: 12, block: 0.9, speed: 0.9, dna: 200, leave: 1.6,
  },
  bossOdds: { comum: 0, mutante: 0, aberrante: 1 },
  /** Lama: quanto se nada nela, e quanto da visão alcança quem está dentro. */
  mudSpeed: 0.6,
  mudSight: 0.25,
  /** A quantos raios se enxerga quem está na lama. */
  mudReveal: 2.5,
  /** Veneno: raio de cada nuvem em raios do jogador, duração, dano por segundo e lentidão de quem gruda. */
  cloud: { radius: 1.2, seconds: 3, damage: 10, every: 6, sticky: 0.6 },
  /** Choque: alcance em raios, dano, paralisia e cura por atingido de quem drena. */
  shock: { reach: 2.5, damage: 15, stun: 1.2, drain: 5 },
  /** Golpe por trás de quem tem mira. */
  aimBonus: 1.5,
  /** Quanto as pedras soltas perdem de velocidade por segundo. */
  rubbleDrag: 1.6,
  engulfRatio: 0.55,
  /** O mesmo, para quem tritura. */
  crushRatio: 0.62,
  /** Sifão: alcance e velocidade com que puxa, em raios. */
  siphonReach: 1,
  siphonSpeed: 2,
  fullYieldRatio: 0.15,
  minYield: 0.05,
  /** Constante de tempo, em segundos, da transição de tamanho. */
  resizeTime: 0.3,
  /** Crescimento e DNA de uma porção inteira. */
  foodValue: { alga: 1, carne: 3 },
  /** Limites da montagem: tamanho das peças, forma do corpo e peças além do nível. */
  minPartScale: 0.7,
  maxPartScale: 1.4,
  minBody: 0.8,
  maxBody: 1.3,
  basePartLimit: 4,
  /** Meias medidas do corpo de comprimento e largura 1, em raios. */
  bodyHalfLength: 1.15,
  bodyHalfWidth: 0.68,
  /** O corpo colide como três círculos: afastamento e raio deles, em raios. */
  bodyCircleOffset: 0.55,
  bodyCircleRadius: 0.62,
  /** Até onde a boca mais distante de um corpo comprido alcança, em raios. */
  bodySpan: 2,
  /** Meia diagonal da tela, em raios do jogador. */
  viewRadii: 16,
  /** Onde a névoa começa, como fração da tela, e os limites dos bônus somados. */
  fogStart: 0.7,
  maxSpeedBonus: 1.6,
  maxTurnBonus: 1.75,
  maxVisionBonus: 2,
  /** Efeito de cada unidade a mais de comprimento do corpo. */
  lengthSpeed: 0.15,
  lengthTurn: -0.3,
  /** Jato: quantas vezes a velocidade normal. */
  jetSpeed: 3,
  /** Esguicho: alcance, em raios, e meia abertura do jorro. */
  squirtReach: 2,
  squirtSpread: Math.PI / 6,
  /** A região ativa vai até este múltiplo da tela; além dela, tudo some. */
  activeViews: 3,
  spawnViews: 2.6,
  maxCreatures: 60,
  maxFoods: 250,
  openWaterCreatures: 10,
  openWaterFoods: 45,
  /** Parte dessa comida que há na área calma: dá para começar, mas chama para sair. */
  calmFoodShare: 0.4,
  /** Começo tranquilo: tempo até o primeiro gigante, a cada vez que se abre o jogo. */
  giantGraceSeconds: 40,
  /** Miolo duro, que não se come, como fração do raio do bloco. */
  blockCore: 0.3,
  /** Tempo entre mordidas e tamanho do pedaço, em raios de quem morde. */
  biteSeconds: 0.5,
  biteSize: 0.95,
  /** Abaixo desta fração do bloco, o ponto se esgota. */
  abundanceEmpty: 0.15,
  /** Até quantos raios do ponto chegam as migalhas e o cheiro. */
  abundanceScent: 5,
  /** Parte da comida solta que cai como migalha quando há um ponto perto. */
  crumbShare: 0.35,
  /** Golpes para abrir um cisto e fração da velocidade máxima que vale como batida. */
  cystHits: 3,
  ramShare: 0.6,
  /** Preço da enésima passiva: base + n × passo, com extra para as especiais. */
  treeBase: 8,
  treeStep: 3,
  treeExtra: { notavel: 20, mutacao: 60 },
  /** Nenhuma peça pede mais do que isto de uma característica: uma região da árvore dá 20. */
  maxNeed: 18,
  /** Requisito a mais na característica principal. */
  tierNeeds: { comum: 0, mutante: 2, aberrante: 4 },
  /** DNA que uma peça desfeita devolve. */
  meltDna: { comum: 3, mutante: 8, aberrante: 20 },
  /** Quimiotaxia: até quantos raios a comida vem. */
  chemotaxisReach: 3,
  /** Jato faminto: segundos de recarga que cada mordida poupa. */
  hungryJetSeconds: 1,
  cystOdds: { comum: 0.4, mutante: 0.45, aberrante: 0.15 },
  pickupRadius: 0.6,
  bagSize: 40,
  bagWarnSeconds: 5,
  algaRadius: [0.15, 0.3] as [number, number],
  /** Tamanho das presas novas em relação ao jogador. */
  preyRatio: [0.3, 0.5] as [number, number],
  minStateSeconds: 0.6,
  hungerSeconds: 8,
  chaseSeconds: 6,
  restSeconds: 5,
  respawnSeconds: 1.2,
  protectionSeconds: 3,
  /** Par: tamanho e velocidade em relação ao jogador, e descanso até poder chamar outro. */
  mateSize: 0.9,
  mateSpeed: 1.8,
  mateRestSeconds: 3,
  /** Dança: duração total e da volta, distância em corpos encostados e giro, em radianos por segundo. */
  danceSeconds: 2.6,
  lapSeconds: 1.6,
  danceRing: 1.3,
  danceTurn: 9,
  /** Velocidade com que o ninho empurra caçadores para fora. */
  nestPush: 9,
  /** Alcance da boca em volta do ponto dela, em raios. */
  mouthReach: 0.3,
}
