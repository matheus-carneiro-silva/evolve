const LIMIT = 50

/** Rascunhos por que a edição passou, para desfazer e refazer. */
export class History<T> {
  private list: T[]
  private now = 0

  constructor(first: T) {
    this.list = [first]
  }

  get canUndo() {
    return this.now > 0
  }
  get canRedo() {
    return this.now < this.list.length - 1
  }

  push(next: T) {
    this.list = [...this.list.slice(0, this.now + 1), next].slice(-LIMIT)
    this.now = this.list.length - 1
  }

  /** O que foi desfeito não volta mais. */
  forgetFuture() {
    this.list = this.list.slice(0, this.now + 1)
  }

  undo(): T | null {
    return this.canUndo ? this.list[--this.now]! : null
  }

  redo(): T | null {
    return this.canRedo ? this.list[++this.now]! : null
  }
}
