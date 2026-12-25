import { Color, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, SphereGeometry, Vector3 } from 'three'
import type { BufferGeometry, Material } from 'three'

const Z = new Vector3(0, 0, 1)
const matrix = new Matrix4()
const turn = new Quaternion()
const place = new Vector3()
const size = new Vector3()

/** Muitas cópias da mesma forma numa única chamada de desenho. */
export class Batch {
  readonly mesh: InstancedMesh
  private count = 0

  constructor(
    geometry: BufferGeometry,
    material: Material,
    readonly capacity: number,
    extras: Record<string, number>,
  ) {
    this.mesh = new InstancedMesh(geometry, material, capacity)
    this.mesh.frustumCulled = false
    for (const [name, width] of Object.entries(extras))
      geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(capacity * width), width))
  }

  begin() {
    this.count = 0
  }

  add(x: number, y: number, z: number, angle: number, sx: number, sy = sx, sz = sx, extras: Record<string, number[]> = {}) {
    if (this.count >= this.capacity) return
    matrix.compose(place.set(x, y, z), turn.setFromAxisAngle(Z, angle), size.set(sx, sy, sz))
    this.mesh.setMatrixAt(this.count, matrix)
    for (const [name, values] of Object.entries(extras))
      (this.mesh.geometry.getAttribute(name) as InstancedBufferAttribute).set(values, this.count * values.length)
    this.count++
  }

  end() {
    this.mesh.count = this.count
    this.mesh.visible = this.count > 0
    this.mesh.instanceMatrix.needsUpdate = true
    for (const attribute of Object.values(this.mesh.geometry.attributes))
      if (attribute instanceof InstancedBufferAttribute) attribute.needsUpdate = true
  }

  dispose() {
    this.mesh.geometry.dispose()
    ;(this.mesh.material as Material).dispose()
    this.mesh.dispose()
  }
}

export const rgb = (hex: string): number[] => new Color(hex).toArray()

export const blobBatch = (material: Material, capacity: number, segments: number) =>
  new Batch(new SphereGeometry(1, segments, Math.round(segments * 0.8)), material, capacity, {
    tint: 3,
    tint2: 3,
    phase: 1,
  })
