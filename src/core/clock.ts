export const STEPS_PER_SECOND = 60
export const DT = 1 / STEPS_PER_SECOND
const MAX_STEPS = 5

/** Transforma o tempo irregular da tela em passos fixos da simulação. */
export class FixedClock {
  private pending = 0

  advance(elapsedMs: number): { steps: number; alpha: number } {
    if (elapsedMs > 0) this.pending += (elapsedMs / 1000) * STEPS_PER_SECOND
    const steps = Math.min(MAX_STEPS, Math.floor(this.pending + 1e-9))
    this.pending = steps === MAX_STEPS ? 0 : Math.max(0, this.pending - steps)
    return { steps, alpha: this.pending }
  }
}
