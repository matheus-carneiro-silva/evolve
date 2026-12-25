import { PlaneGeometry, Scene } from 'three'
import type { PerspectiveCamera } from 'three'
import type { BodyPlan, Item, PartId, Tier, Vec2 } from '../core/types'
import { Batch } from './batch'
import { FOV } from './camera'
import { buildCreatureGeometry, buildPartGeometry } from './creature-mesh'
import { creatureMaterial, shadowMaterial, shared } from './materials'
import type { QualitySettings } from './quality'
import { createWater } from './water'

export interface Area {
  x: number
  y: number
  w: number
  h: number
}

export interface EditorView {
  body: BodyPlan
  items: readonly Item[]
  /** Peça no dedo, longe do corpo. */
  loose: { part: PartId; tier: Tier; point: Vec2 } | null
  /** Parte livre da tela, em pixels. */
  area: Area
}

/** Tamanho mostrado, em raios da criatura: cabe a maior possível. */
const TALL = 6.6
const WIDE = 6.4
/** A cauda é comprida, então o meio da tela fica atrás do meio do corpo. */
const MIDDLE = -0.75

/** Converte entre pixels da tela e raios no espaço do corpo, com o nariz para cima. */
export function editorCamera(area: Area) {
  const scale = Math.min(area.w / WIDE, area.h / TALL)
  const [cx, cy] = [area.x + area.w / 2, area.y + area.h / 2]
  return {
    scale,
    toBody: (px: Vec2): Vec2 => ({ x: (cy - px.y) / scale + MIDDLE, y: (cx - px.x) / scale }),
    toScreen: (p: Vec2): Vec2 => ({ x: cx - p.y * scale, y: cy - (p.x - MIDDLE) * scale }),
  }
}

const MOOD = { mood: 4, look: 2 }
const CALM = { mood: [0, 0, 0.1, 0], look: [1, 0] }

/** A criatura parada no meio da água, para montar. */
export function createEditorStage(quality: QualitySettings) {
  const scene = new Scene()
  const water = createWater(quality.caustics)
  const shadow = new Batch(new PlaneGeometry(1, 1), shadowMaterial(), 1, {})
  scene.add(water, shadow.mesh)
  const skin = creatureMaterial()
  let creature: { key: unknown; batch: Batch } | null = null
  let held: { key: string; batch: Batch } | null = null

  /** Refaz a malha só quando o que ela mostra muda. */
  function keep<K, T extends { key: K; batch: Batch } | null>(old: T, key: K, make: () => Batch) {
    if (old?.key === key) return old
    if (old) {
      scene.remove(old.batch.mesh)
      old.batch.mesh.geometry.dispose()
      old.batch.mesh.dispose()
    }
    const batch = make()
    scene.add(batch.mesh)
    return { key, batch }
  }

  return {
    scene,
    draw(view: EditorView, camera: PerspectiveCamera, screen: { width: number; height: number }, seconds: number) {
      const { scale, toBody } = editorCamera(view.area)
      const middle = toBody({ x: screen.width / 2, y: screen.height / 2 })
      const tall = screen.height / scale
      const height = tall / 2 / Math.tan(((FOV / 2) * Math.PI) / 180)
      // No mundo, o corpo está girado para o nariz apontar para cima.
      camera.position.set(-middle.y, middle.x, height)
      camera.near = height * 0.05
      camera.far = height * 8
      camera.updateProjectionMatrix()
      camera.lookAt(-middle.y, middle.x, 0)
      shared.uTime.value = seconds
      shared.uEye.value.set(0, 0, 0)
      shared.uSee.value = 14
      water.material.uniforms.uView!.value = [tall * camera.aspect, tall]

      creature = keep(creature, view.body as unknown, () => new Batch(buildCreatureGeometry(view.body, quality.playerDetail, view.items), skin, 1, MOOD))
      creature.batch.begin()
      creature.batch.add(0, 0, 0, Math.PI / 2, 1, 1, 1, CALM)
      creature.batch.end()
      shadow.begin()
      shadow.add(0.4, -0.5, -0.9, Math.PI / 2, 3.4, 2.4)
      shadow.end()
      const { loose } = view
      if (loose) {
        held = keep(held, `${loose.part} ${loose.tier}`, () => new Batch(buildPartGeometry(loose.part, loose.tier, quality.playerDetail), skin, 1, MOOD))
        held.batch.begin()
        held.batch.add(-loose.point.y, loose.point.x, 1, Math.PI / 2, 1, 1, 1, CALM)
      } else held?.batch.begin()
      held?.batch.end()
    },
    dispose() {
      for (const b of [creature?.batch, held?.batch, shadow]) b?.dispose()
      water.geometry.dispose()
      water.material.dispose()
    },
  }
}
