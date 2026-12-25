export type Quality = 'bonito' | 'leve'

export interface QualitySettings {
  maxPixelRatio: number
  playerDetail: number
  npcDetail: number
  foodSegments: number
  scenerySegments: number
  blockSegments: number
  dust: number
  blobs: number
  /** Ondulação de luz na água. */
  caustics: boolean
}

export const QUALITY: Record<Quality, QualitySettings> = {
  bonito: { maxPixelRatio: 2, playerDetail: 1, npcDetail: 0.6, foodSegments: 8, scenerySegments: 22, blockSegments: 64, dust: 110, blobs: 34, caustics: true },
  leve: { maxPixelRatio: 1, playerDetail: 0.8, npcDetail: 0.28, foodSegments: 5, scenerySegments: 12, blockSegments: 36, dust: 50, blobs: 16, caustics: false },
}
