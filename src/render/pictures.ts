import { PerspectiveCamera, Scene, WebGLRenderTarget } from 'three'
import type { BufferGeometry, WebGLRenderer } from 'three'
import type { BodyPlan, Item, PartId, Tier } from '../core/types'
import { Batch } from './batch'
import { buildCreatureGeometry, buildPartGeometry } from './creature-mesh'
import { creatureMaterial, shared } from './materials'

/** Fotografa cada peça uma vez, com a mesma luz do jogo. */
export function createPictures(gl: WebGLRenderer) {
  const taken = new Map<string, string>()

  const once = (key: string, take: () => string) => {
    if (!taken.has(key)) taken.set(key, take())
    return taken.get(key)!
  }

  return {
    part: (part: PartId, tier: Tier) => once(`${part} ${tier}`, () => shoot(buildPartGeometry(part, tier, 1), 112, Math.PI / 3)),
    /** A criatura inteira, sempre com a mesma margem em volta. */
    body: (body: BodyPlan, items: readonly Item[]) => shoot(buildCreatureGeometry(body, 1, items), 420, Math.PI / 2),
  }

  function shoot(geometry: BufferGeometry, size: number, angle: number): string {
    geometry.computeBoundingSphere()
    const reach = geometry.boundingSphere!.radius
    const batch = new Batch(geometry, creatureMaterial(), 1, { mood: 4, look: 2 })
    batch.begin()
    batch.add(0, 0, 0, angle, 1, 1, 1, { mood: [0, 0, 0, 0], look: [1, 0] })
    batch.end()
    const scene = new Scene()
    scene.add(batch.mesh)
    const camera = new PerspectiveCamera(30, 1, 0.1, 50)
    camera.position.set(0, 0, (reach * 1.05) / Math.sin((15 * Math.PI) / 180))
    shared.uEye.value.set(0, 0, 0)
    shared.uSee.value = 50

    const target = new WebGLRenderTarget(size, size, { samples: 4 })
    gl.setRenderTarget(target)
    gl.setClearColor(0, 0)
    gl.clear()
    gl.render(scene, camera)
    const pixels = new Uint8Array(size * size * 4)
    gl.readRenderTargetPixels(target, 0, 0, size, size, pixels)
    gl.setRenderTarget(null)
    target.dispose()
    batch.dispose()

    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const paper = canvas.getContext('2d')!
    const image = paper.createImageData(size, size)
    // A placa de vídeo entrega as linhas de baixo para cima.
    for (let y = 0; y < size; y++) image.data.set(pixels.subarray(y * size * 4, (y + 1) * size * 4), (size - 1 - y) * size * 4)
    paper.putImageData(image, 0, 0)
    return canvas.toDataURL()
  }
}
