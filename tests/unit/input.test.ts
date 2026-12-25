import { beforeEach, expect, test } from 'vitest'
import { createInput } from '../../src/platform/input'

class Surface extends EventTarget {
  getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 800 }) as DOMRect
}
let el: Surface
let win: EventTarget
let input: ReturnType<typeof createInput>

const fire = (target: EventTarget, type: string, props: object = {}) =>
  target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), props))
const touch = (type: string, pointerId: number, clientX: number, clientY: number) =>
  fire(el, type, { pointerId, clientX, clientY, pointerType: 'touch', button: 0 })
const mouse = (type: string, clientX: number, clientY: number) =>
  fire(el, type, { pointerId: 1, clientX, clientY, pointerType: 'mouse', button: 0 })
const size = () => Math.hypot(input.read().dir.x, input.read().dir.y)

beforeEach(() => {
  el = new Surface()
  win = new EventTarget()
  input = createInput(el as unknown as HTMLElement, win as unknown as Window)
})

test('o dedo aponta para onde nadar, a partir do centro da tela', () => {
  touch('pointerdown', 1, 390, 400)
  expect(input.read().dir).toEqual({ x: 1, y: 0 })
  touch('pointermove', 1, 200, 100)
  expect(input.read().dir.x).toBeCloseTo(0)
  expect(input.read().dir.y).toBeCloseTo(1)
  touch('pointerup', 1, 200, 100)
  expect(size()).toBe(0)
})

test('muito perto do centro fica parado; no meio do caminho nada devagar', () => {
  touch('pointerdown', 1, 220, 400)
  expect(size()).toBe(0)
  touch('pointermove', 1, 272, 400)
  expect(size()).toBeGreaterThan(0.2)
  expect(size()).toBeLessThan(0.8)
})

test('segundo dedo usa a habilidade uma vez e não atrapalha o nado', () => {
  touch('pointerdown', 1, 390, 400)
  touch('pointerdown', 2, 10, 400)
  const first = input.read()
  expect(first).toEqual({ dir: { x: 1, y: 0 }, ability: true })
  expect(input.read().ability).toBe(false)
  touch('pointerup', 2, 10, 400)
  expect(input.read().dir).toEqual({ x: 1, y: 0 })
})

test('toque cancelado pelo sistema para a criatura', () => {
  touch('pointerdown', 1, 390, 400)
  touch('pointercancel', 1, 390, 400)
  expect(size()).toBe(0)
})

test('mouse guia sem clicar, clique usa a habilidade e sair da tela para', () => {
  mouse('pointermove', 390, 400)
  expect(input.read()).toEqual({ dir: { x: 1, y: 0 }, ability: false })
  mouse('pointerdown', 390, 400)
  expect(input.read().ability).toBe(true)
  mouse('pointerup', 390, 400)
  expect(size()).toBe(1)
  mouse('pointerleave', 401, 400)
  expect(size()).toBe(0)
})

test('teclado: setas e WASD, com diagonal do mesmo tamanho', () => {
  fire(win, 'keydown', { code: 'ArrowRight' })
  fire(win, 'keydown', { code: 'KeyW' })
  expect(input.read().dir.x).toBeCloseTo(Math.SQRT1_2)
  expect(input.read().dir.y).toBeCloseTo(Math.SQRT1_2)
  fire(win, 'keyup', { code: 'ArrowRight' })
  expect(input.read().dir).toEqual({ x: 0, y: 1 })
})

test('perder o foco com tecla ou dedo pressionado para tudo', () => {
  fire(win, 'keydown', { code: 'KeyD' })
  touch('pointerdown', 1, 390, 400)
  fire(win, 'blur')
  expect(size()).toBe(0)
})

test('soltar as teclas para a criatura, mesmo com o mouse parado na tela', () => {
  mouse('pointermove', 390, 400)
  fire(win, 'keydown', { code: 'ArrowLeft' })
  expect(input.read().dir.x).toBe(-1)
  fire(win, 'keyup', { code: 'ArrowLeft' })
  expect(size()).toBe(0)
  mouse('pointermove', 380, 400)
  expect(input.read().dir.x).toBe(1)
})

test('o botão da tela usa a habilidade uma vez, sem parar o nado', () => {
  touch('pointerdown', 1, 390, 400)
  input.press()
  expect(input.read()).toEqual({ dir: { x: 1, y: 0 }, ability: true })
  expect(input.read().ability).toBe(false)
})

test.each([{ metaKey: true }, { ctrlKey: true }])('atalho do navegador (%o) não faz nadar', (mod) => {
  fire(win, 'keydown', { code: 'KeyS', ...mod })
  expect(size()).toBe(0)
})

test('soltar o Cmd limpa as teclas que o sistema engoliu', () => {
  fire(win, 'keydown', { code: 'KeyD' })
  expect(size()).toBe(1)
  fire(win, 'keyup', { code: 'MetaLeft', key: 'Meta' })
  expect(size()).toBe(0)
})
