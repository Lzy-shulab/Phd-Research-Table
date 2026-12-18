// Absolute jumps use the closest copy of a slot on the unwrapped dial.
// A two-item dial has stops instead of a seam.
export function nearestSlot(index: number, position: number, count: number) {
  return count < 3 ? index : index + Math.round((position - index) / count) * count
}

// A notch is one action. High-resolution pads send a burst of pixel deltas
// instead, followed by a decaying tail even after the fingers have lifted.
export class DialWheel {
  private lastAt = -Infinity
  private previous = 0
  private distance = 0
  private stepped = false

  reset() {
    this.lastAt = -Infinity
    this.previous = this.distance = 0
    this.stepped = false
  }

  read(delta: number, deltaMode: number, at: number) {
    const direction = Math.sign(delta)
    const pixels = Math.abs(delta)
    if (!direction) return 0
    if (at - this.lastAt > 110 || direction !== Math.sign(this.previous)) this.reset()
    const previous = Math.abs(this.previous)
    this.previous = delta
    this.lastAt = at
    // Chromium can deliver 50–60 CSS pixels per physical notch at 200%.
    // Repeated equal pulses are different from a variable trackpad tail.
    const repeatedNotch = pixels >= 32 && pixels === previous
    if (deltaMode !== 0 || pixels >= 64 || repeatedNotch) {
      this.stepped = true
      this.distance = 0
      return direction
    }
    if (this.stepped && (pixels < 4 || pixels < previous * .92)) {
      this.distance = 0
      return 0
    }
    this.distance += pixels
    if (this.distance < (this.stepped ? 60 : 12)) return 0
    this.stepped = true
    this.distance = 0
    return direction
  }
}
