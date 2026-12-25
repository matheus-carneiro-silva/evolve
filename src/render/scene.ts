import './color-setup'
import { LinearSRGBColorSpace, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer } from 'three'
import { SPECIES } from '../content/species'
import { lifeOf } from '../core/combat'
import { visionRadius } from '../core/stats'
import { canEngulf } from '../core/growth'
import { isHidden } from '../core/senses'
import type { BodyPlan, Creature, GameEvent, Item, Npc, PartId, MapDef, SpeciesId, Tier, World } from '../core/types'
import { angleDelta, clamp } from '../core/vec'
import { Batch } from './batch'
import { createBlock } from './block'
import { cameraDistance, easeZoom, FOV, TILT, viewSize } from './camera'
import { buildCreatureGeometry } from './creature-mesh'
import { createEditorStage } from './editor-view'
import type { EditorView } from './editor-view'
import { createFinds } from './finds'
import { creatureMaterial, lifeMaterial, shadowMaterial, shared } from './materials'
import { createPictures } from './pictures'
import { createProps } from './props'
import { QUALITY } from './quality'
import type { Quality } from './quality'
import { createWater } from './water'

export interface GameRenderer {
  draw(world: World, alpha: number, seconds: number): void
  /** A tela de montar a criatura, no lugar do mundo. */
  drawEditor(view: EditorView, seconds: number): void
  /** Reações visuais curtas, como a mordida. */
  react(events: readonly GameEvent[]): void
  /** Retrato de uma peça, para os botões. */
  picture(part: PartId, tier: Tier): string
  /** Retrato da criatura inteira. */
  portrait(body: BodyPlan, items: readonly Item[]): string
  resize(width: number, height: number, pixelRatio: number): void
  setQuality(quality: Quality): void
  setReducedMotion(on: boolean): void
  stats(): { calls: number; triangles: number }
  dispose(): void
}

const MOOD = { mood: 4, look: 2 }
/** Quem pode aparecer neste ambiente. */
const residents = ({ prey, rivals, giant, boss }: MapDef) => [...prey, ...rivals, giant, ...(boss ? [boss.id] : [])].map((id) => SPECIES[id])

const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Lança se o aparelho não tiver WebGL 2. */
export function createRenderer(canvas: HTMLCanvasElement, initial: Quality): GameRenderer {
  const gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  gl.outputColorSpace = LinearSRGBColorSpace
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 2000)
  let quality = initial
  let screen = { width: 1, height: 1, pixelRatio: 1 }
  let stage: ReturnType<typeof build> | null = null
  let bite = 0
  let gentle = false
  /** Raio que a câmera enquadra agora, e quando foi calculado. */
  let zoom = { radius: 0, at: 0 }
  let studio: ReturnType<typeof createEditorStage> | null = null

  function build(world: World) {
    const settings = QUALITY[quality]
    const scene = new Scene()
    const water = createWater(settings.caustics)
    const props = createProps(world.map, settings)
    const finds = createFinds(world, settings)
    const blocks = world.map.abundances.map((a) => createBlock(a, settings.blockSegments))
    const skin = creatureMaterial()
    const player = new Batch(buildCreatureGeometry(world.state.body, settings.playerDetail, world.state.items), skin, 2, MOOD)
    // Gigante e chefe enchem a tela: aparecem com mais lados.
    const species = new Map<SpeciesId, Batch>(
      residents(world.map).map((s) => [
        s.id,
        new Batch(buildCreatureGeometry(s.body, settings.npcDetail * (s.role === 'gigante' || s.role === 'chefe' ? 1.6 : 1)), skin, s.role === 'gigante' ? 4 : s.role === 'chefe' ? 1 : 60, MOOD),
      ]),
    )
    const shadows = new Batch(new PlaneGeometry(1, 1), shadowMaterial(), 64, {})
    shadows.mesh.renderOrder = -1
    const bars = new Batch(new PlaneGeometry(1, 1), lifeMaterial(), 24, { share: 1 })
    bars.mesh.renderOrder = 4
    scene.add(water, ...props.meshes, ...finds.meshes, ...blocks.map((b) => b.mesh), shadows.mesh, bars.mesh, player.mesh, ...[...species.values()].map((b) => b.mesh))
    return {
      world,
      body: world.state.body,
      scene,
      water,
      props,
      finds,
      blocks,
      player,
      species,
      shadows,
      bars,
      dispose() {
        props.dispose()
        finds.dispose()
        for (const b of blocks) b.dispose()
        for (const b of [player, shadows, bars, ...species.values()]) b.dispose()
        water.geometry.dispose()
        water.material.dispose()
      },
    }
  }

  function discard() {
    stage?.dispose()
    stage = null
    studio?.dispose()
    studio = null
  }

  function addCreature(s: NonNullable<typeof stage>, c: Creature, alpha: number, scale: number, batch: Batch) {
    const { player } = s.world
    const x = mix(c.prev.x, c.pos.x, alpha)
    const y = mix(c.prev.y, c.pos.y, alpha)
    const angle = c.prevAngle + angleDelta(c.prevAngle, c.angle) * alpha
    const size = c.radius * scale
    const menace =
      c.species !== 'player' &&
      ((canEngulf(c.radius, player.radius) && SPECIES[c.species].diet === 'carne') ||
        (c as Npc).mind.state === 'lutar' ||
        (s.world.boss?.body === c && !['cansado', 'dorme', 'engasgado'].includes(s.world.boss.phase)))
    const hurt = clamp(1 - (s.world.tick - c.hurtAt) / 14, 0, 1)
    // Quem ameaça encara o jogador; os outros olham para onde vão.
    const gaze = menace ? Math.atan2(player.pos.y - y, player.pos.x - x) - angle : 0
    const pace = clamp(Math.hypot(c.vel.x, c.vel.y) / (6 * c.radius), 0, 1)
    batch.add(x, y, 0, angle, size, size, size, {
      mood: [c.id * 1.3, menace ? 1 : 0, pace, hurt],
      look: [Math.cos(gaze), Math.sin(gaze)],
    })
    const share = c.hp / lifeOf(s.world, c)
    if (c !== player && share < 1 && c !== s.world.mate?.body) {
      const wide = Math.max(c.radius * 1.9, player.radius * 0.9)
      s.bars.add(x, y + c.radius * 1.35, c.radius, 0, wide, player.radius * 0.16, 1, { share: [Math.max(0, share)] })
    }
    s.shadows.add(x + size * 0.45, y - size * 0.55, -size * 0.9, angle, size * 3.4, size * 2.3, 1)
  }

  function resize(width: number, height: number, pixelRatio: number) {
    screen = { width, height, pixelRatio }
    gl.setPixelRatio(Math.min(pixelRatio, QUALITY[quality].maxPixelRatio))
    gl.setSize(width, height, false)
    camera.aspect = width / Math.max(1, height)
    camera.updateProjectionMatrix()
  }

  const pictures = createPictures(gl)

  return {
    picture: pictures.part,
    portrait: pictures.body,
    draw(world, alpha, seconds) {
      // Mundo, corpo ou qualidade novos pedem malhas novas.
      if (stage?.world !== world || stage.body !== world.state.body) {
        if (stage?.world !== world) zoom.radius = 0
        discard()
        stage = build(world)
      }
      const s = stage!
      const { player } = world
      const x = mix(player.prev.x, player.pos.x, alpha)
      const y = mix(player.prev.y, player.pos.y, alpha)
      const radius = easeZoom(zoom.radius || player.radius, player.radius, seconds - zoom.at, gentle)
      zoom = { radius, at: seconds }
      const view = viewSize(radius, camera.aspect)
      const height = cameraDistance(radius, camera.aspect)
      camera.position.set(x, y - height * TILT, height)
      camera.near = height * 0.05
      camera.far = height * 8
      camera.updateProjectionMatrix()
      camera.lookAt(x, y, 0)

      const { deep, shallow, sun } = world.map.look
      shared.uDeep.value.set(deep)
      shared.uShallow.value.set(shallow)
      shared.uSun.value = sun
      shared.uTime.value = seconds
      shared.uEye.value.set(x, y, 0)
      shared.uSee.value = visionRadius(world.stats, player.radius)
      s.water.material.uniforms.uView!.value = [view.w, view.h]

      s.shadows.begin()
      s.bars.begin()
      s.player.begin()
      bite *= 0.86
      if (player.alive) addCreature(s, player, alpha, 1 + bite * 0.16, s.player)
      if (world.mate) addCreature(s, world.mate.body, alpha, 1, s.player)
      s.player.end()
      for (const batch of s.species.values()) batch.begin()
      for (const c of world.npcs) if (!isHidden(world, c)) addCreature(s, c, alpha, 1, s.species.get(c.species)!)
      for (const batch of s.species.values()) batch.end()
      for (const b of s.blocks) b.draw(world)
      for (const { at, radius } of world.map.abundances)
        s.shadows.add(at.x + radius * 0.13, at.y - radius * 0.17, -radius / 3, 0, radius * 3.1, radius * 3.1, 1)
      s.shadows.end()
      s.bars.end()
      s.props.draw(world, { x, y }, Math.hypot(view.w, view.h) / 2, seconds)
      s.finds.draw({ x, y }, Math.hypot(view.w, view.h) / 2, seconds)
      gl.render(s.scene, camera)
    },
    drawEditor(view, seconds) {
      studio ??= createEditorStage(QUALITY[quality])
      studio.draw(view, camera, screen, seconds)
      gl.render(studio.scene, camera)
    },
    react(events) {
      stage?.finds.react(events)
      if (events.some((e) => e.type === 'ate' || e.type === 'levelUp' || e.type === 'cystHit') && !gentle) bite = 1
    },
    resize,
    setQuality(next) {
      if (next === quality) return
      quality = next
      discard()
      resize(screen.width, screen.height, screen.pixelRatio)
    },
    setReducedMotion(on) {
      shared.uSway.value = on ? 0.25 : 1
      gentle = on
    },
    stats: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles }),
    dispose() {
      discard()
      gl.dispose()
    },
  }
}
