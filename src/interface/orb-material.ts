// A single, small lighting study shared by all instances. The sphere, its
// interference bands and its milky centre are sampled only on the first mount.
// Pointer tracking moves the reflection and the face, never this pixel loop.
const side = 256
let surface: ImageData | undefined

export function paintPearl(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  if (!surface) {
    surface = ctx.createImageData(side, side)
    const rgb = surface.data
    const square = (x: number) => x * x
    const spot = (x: number, y: number, width: number, height: number) =>
      Math.exp(-square(x / width) - square(y / height))
    const mix = (from: number, to: number, weight: number) => from + (to - from) * weight
    for (let i = 0; i < side * side; i++) {
      const u = (2 * (i % side) + 1) / side - 1
      const v = (2 * Math.floor(i / side) + 1) / side - 1
      const r = Math.sqrt(u * u + v * v)
      if (r > 1) continue
      const z = Math.sqrt(1 - r * r)
      // Refract the surrounding colour through the curved surface.
      const x = u * (1.45 - 0.46 * z)
      const y = v * (1.45 - 0.46 * z)
      const depth = 0.52 + 0.28 * y + 0.15 * x
      let red = 244 - 89 * depth,
        green = 252 - 77 * depth,
        blue = 255 - 5 * depth
      function gel(a: number, b: number, c: number, coverage: number) {
        red = mix(red, a, coverage)
        green = mix(green, b, coverage)
        blue = mix(blue, c, coverage)
      }
      gel(70, 211, 254, 0.95 * spot(x - 0.55, y + 0.32 - x * 0.27, 0.68, 0.43))
      gel(96, 87, 247, 0.93 * spot(x - 0.29, y - 0.53 + x * 0.3, 0.76, 0.4))
      gel(253, 136, 213, 0.96 * spot(x + 0.25, y - 0.29 + x * 0.45, 0.55, 0.35))
      gel(255, 203, 118, spot(x + 0.52, y + 0.22 + x * 0.12, 0.49, 0.41))
      gel(255, 250, 226, 0.88 * spot(x + 0.24, y + 0.36, 0.57, 0.36))
      gel(255, 254, 249, 0.6 * spot(x - 0.06, y + 0.13 - x * 0.29, 0.55, 0.43))
      gel(0, 211, 255, 0.78 * spot(x + 0.44, y - 0.8 - x * 0.22, 0.48, 0.22))
      // Fine fluting visible mostly along the far limb.
      const groove = Math.sin(118 * (x * 0.73 + y * 0.57 + z * 0.12))
      const sheen = (1 - z) ** 1.5
      const band = Math.sin(8 * Math.atan2(v, u) + 5 * z)
      const fringe = Math.exp(-square((r - 0.94) / 0.036))
      gel(137 + 50 * band, 173 - 52 * band, 255, 0.74 * fringe)
      gel(255, 255, 255, 0.62 * sheen + 0.23 * (1 + groove) * (1 - z))
      gel(255, 255, 255, 0.94 * Math.exp(-square((r - 0.98) / 0.013)))
      gel(255, 255, 255, 0.8 * spot(u + 0.38, v + 0.72 - u * 0.17, 0.33, 0.12))
      const gleam = 0.75 * spot(u - 0.3, v - 0.74 + u * 0.12, 0.4, 0.085)
      gel(191, 247, 255, gleam)
      const index = i * 4
      rgb[index] = red
      rgb[index + 1] = green
      rgb[index + 2] = blue
      rgb[index + 3] = Math.min(1, ((1 - r) * side) / 2) * 255
    }
  }
  canvas.width = canvas.height = side
  ctx.putImageData(surface, 0, 0)
}
