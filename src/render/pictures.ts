import { PerspectiveCamera, Scene, WebGLRenderTarget } from 'three'
import type { WebGLRenderer } from 'three'
import type { PartId, Tier } from '../core/types'
import { Batch } from './batch'
import { buildPartGeometry } from './creature-mesh'
import { creatureMaterial, shared } from './materials'

const SIZE = 112

/** Fotografa cada peça uma vez, com a mesma luz do jogo. */
export function createPictures(gl: WebGLRenderer) {
  const taken = new Map<string, string>()

  return (part: PartId, tier: Tier): string => {
    const key = `${part} ${tier}`
    const old = taken.get(key)
    if (old) return old
    const geometry = buildPartGeometry(part, tier, 1)
    geometry.computeBoundingSphere()
    const reach = geometry.boundingSphere!.radius
    const batch = new Batch(geometry, creatureMaterial(), 1, { mood: 4, look: 2 })
    batch.begin()
    batch.add(0, 0, 0, Math.PI / 3, 1, 1, 1, { mood: [0, 0, 0, 0], look: [1, 0] })
    batch.end()
    const scene = new Scene()
    scene.add(batch.mesh)
    const camera = new PerspectiveCamera(30, 1, 0.1, 50)
    camera.position.set(0, 0, (reach * 1.05) / Math.sin((15 * Math.PI) / 180))
    shared.uEye.value.set(0, 0, 0)
    shared.uSee.value = 50

    const target = new WebGLRenderTarget(SIZE, SIZE, { samples: 4 })
    gl.setRenderTarget(target)
    gl.setClearColor(0, 0)
    gl.clear()
    gl.render(scene, camera)
    const pixels = new Uint8Array(SIZE * SIZE * 4)
    gl.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels)
    gl.setRenderTarget(null)
    target.dispose()
    batch.dispose()

    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIZE
    const paper = canvas.getContext('2d')!
    const image = paper.createImageData(SIZE, SIZE)
    // A placa de vídeo entrega as linhas de baixo para cima.
    for (let y = 0; y < SIZE; y++) image.data.set(pixels.subarray(y * SIZE * 4, (y + 1) * SIZE * 4), (SIZE - 1 - y) * SIZE * 4)
    paper.putImageData(image, 0, 0)
    const url = canvas.toDataURL()
    taken.set(key, url)
    return url
  }
}
