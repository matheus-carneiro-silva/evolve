export type Quality = 'bonito' | 'leve'

export interface QualitySettings {
  maxPixelRatio: number
  playerDetail: number
  npcDetail: number
  foodSegments: number
  scenerySegments: number
  dust: number
  blobs: number
  /** Ondulação de luz na água. */
  caustics: boolean
}

export const QUALITY: Record<Quality, QualitySettings> = {
  bonito: { maxPixelRatio: 2, playerDetail: 1, npcDetail: 0.7, foodSegments: 10, scenerySegments: 22, dust: 110, blobs: 34, caustics: true },
  leve: { maxPixelRatio: 1, playerDetail: 0.8, npcDetail: 0.45, foodSegments: 7, scenerySegments: 14, dust: 50, blobs: 16, caustics: false },
}
