import type { Vec2 } from './types'

interface Item {
  pos: Vec2
  radius: number
}

const key = (cx: number, cy: number) => (cx + 32768) * 65536 + (cy + 32768)

/** Grade espacial: acha vizinhos sem comparar todos com todos. */
export class Grid<T extends Item> {
  private cells = new Map<number, T[]>()
  /** Maior raio guardado na última montagem. */
  maxRadius = 0

  constructor(private readonly cell: number) {}

  rebuild(items: readonly T[]) {
    this.cells.clear()
    this.maxRadius = 0
    for (const item of items) {
      const at = key(Math.floor(item.pos.x / this.cell), Math.floor(item.pos.y / this.cell))
      const bucket = this.cells.get(at)
      if (bucket) bucket.push(item)
      else this.cells.set(at, [item])
      this.maxRadius = Math.max(this.maxRadius, item.radius)
    }
  }

  /** Itens cujo círculo toca o círculo de centro p e raio r. */
  near(p: Vec2, r: number): T[] {
    const reach = r + this.maxRadius
    const found: T[] = []
    const x1 = Math.floor((p.x + reach) / this.cell)
    const y1 = Math.floor((p.y + reach) / this.cell)
    for (let x = Math.floor((p.x - reach) / this.cell); x <= x1; x++)
      for (let y = Math.floor((p.y - reach) / this.cell); y <= y1; y++)
        for (const item of this.cells.get(key(x, y)) ?? [])
          if (Math.hypot(item.pos.x - p.x, item.pos.y - p.y) <= r + item.radius) found.push(item)
    return found
  }
}
