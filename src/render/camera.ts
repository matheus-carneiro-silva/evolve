import { BALANCE } from '../content/balance'

export const FOV = 42
/** Quanto a câmera recua para baixo, como fração da altura. */
export const TILT = 0.13
/** Área mostrada, em raios do jogador ao quadrado. */
const AREA = 380

/** Largura e altura visíveis no plano do jogo: mesma área em qualquer proporção de tela. */
export function viewSize(radius: number, aspect: number): { w: number; h: number } {
  const widest = (4 * BALANCE.viewRadii ** 2) / (aspect + 1 / aspect)
  const area = Math.min(AREA, widest) * radius ** 2
  return { w: Math.sqrt(area * aspect), h: Math.sqrt(area / aspect) }
}

export const cameraDistance = (radius: number, aspect: number) =>
  viewSize(radius, aspect).h / 2 / Math.tan(((FOV / 2) * Math.PI) / 180)

/** Tamanho que a câmera enquadra. Com movimento reduzido, muda aos poucos, sem tranco. */
export const easeZoom = (now: number, target: number, seconds: number, gentle: boolean) =>
  gentle ? now + (target - now) * (1 - Math.exp(-Math.min(seconds, 0.1) / 1.5)) : target
