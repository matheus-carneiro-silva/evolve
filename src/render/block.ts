import { DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, PlaneGeometry, RGFormat } from 'three'
import { BLOCK_CELLS, BLOCK_REACH, wholeBlock } from '../core/abundance'
import type { AbundanceDef, World } from '../core/types'
import { blockMaterial } from './materials'

/** Um ponto de fartura: um bloco só, com a marca de cada mordida. */
export function createBlock(spot: AbundanceDef, segments: number) {
  const whole = wholeBlock(spot)
  const reach = BLOCK_REACH * spot.radius
  const pixels = new Uint16Array(whole.length * 2)
  const map = new DataTexture(pixels, BLOCK_CELLS, BLOCK_CELLS, RGFormat, HalfFloatType)
  map.magFilter = map.minFilter = LinearFilter
  const cell = (2 * reach) / (BLOCK_CELLS - 1)
  // O centro da primeira casa fica meia casa para dentro da textura.
  const material = blockMaterial(map, reach + cell / 2, cell, spot.kind === 'carcaca', spot.radius / 9)
  const geometry = new PlaneGeometry(2 * reach, 2 * reach, segments, segments)
  const mesh = new Mesh(geometry, material)
  mesh.position.set(spot.at.x, spot.at.y, 0)
  mesh.frustumCulled = false

  let shown: number[] | null = null
  let settled = -1
  let dry = 0

  /** A mordida aparece em poucos quadros, não de uma vez. */
  function follow(depth: number[], bites: number) {
    if (settled === bites) return
    let gap = 0
    if (!shown) shown = [...depth]
    for (let i = 0; i < depth.length; i++) {
      const move = depth[i]! - shown[i]!
      gap = Math.max(gap, Math.abs(move))
      shown[i]! += gap < 0.01 ? move : move * 0.4
      pixels[i * 2] = DataUtils.toHalfFloat(shown[i]!)
      pixels[i * 2 + 1] = DataUtils.toHalfFloat(whole[i]!)
    }
    if (gap < 0.01) settled = bites
    map.needsUpdate = true
  }

  return {
    mesh,
    draw(world: World) {
      const state = world.abundances.find((a) => a.id === spot.id)!
      follow(state.depth, state.bites)
      dry += ((state.phase === 'esgotado' ? 1 : 0) - dry) * 0.05
      material.uniforms.uDry!.value = dry
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      map.dispose()
    },
  }
}
