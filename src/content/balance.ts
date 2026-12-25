export const BALANCE = {
  startRadius: 0.5,
  growthPerLevel: 1.4,
  baseSpeed: 5,
  speedExponent: 0.7,
  /** Segundos para a velocidade acompanhar a intenção. */
  acceleration: 0.4,
  /** Giro máximo, em radianos por segundo. */
  turnRate: 5,
  /** Faixa junto da borda em que a correnteza empurra de volta, como fração do raio do mapa. */
  borderBand: 0.1,
  /** Crescimento total para chegar aos níveis 2, 3, 4 e 5. */
  levelThresholds: [25, 60, 105, 160],
  engulfRatio: 0.55,
  fullYieldRatio: 0.15,
  minYield: 0.05,
  /** Constante de tempo, em segundos, da transição de tamanho. */
  resizeTime: 0.3,
  /** Crescimento e DNA de uma porção inteira. */
  foodValue: { alga: 1, carne: 3 },
  /** Meias medidas do corpo de comprimento e largura 1, em raios. */
  bodyHalfLength: 1.15,
  bodyHalfWidth: 0.68,
  /** Alcance da boca em volta do ponto dela, em raios. */
  mouthReach: 0.3,
}

/** O que cada boca come e quanto aproveita. */
export const MOUTHS = {
  filtro: { alga: 1, carne: 0 },
  mandibula: { alga: 0, carne: 1 },
  tromba: { alga: 0.7, carne: 0.7 },
}
