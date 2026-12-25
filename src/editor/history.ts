import type { BodyPlan } from '../core/types'

const LIMIT = 50

/** Corpos por que a edição passou, para desfazer e refazer. */
export class History {
  private list: BodyPlan[]
  private now = 0

  constructor(first: BodyPlan) {
    this.list = [first]
  }

  get canUndo() {
    return this.now > 0
  }
  get canRedo() {
    return this.now < this.list.length - 1
  }

  push(body: BodyPlan) {
    this.list = [...this.list.slice(0, this.now + 1), body].slice(-LIMIT)
    this.now = this.list.length - 1
  }

  undo(): BodyPlan | null {
    return this.canUndo ? this.list[--this.now]! : null
  }

  redo(): BodyPlan | null {
    return this.canRedo ? this.list[++this.now]! : null
  }
}
