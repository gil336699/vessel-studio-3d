// How a grown design prints: the flattest climb of its veins and how many climb less than 45°, where its weight sits
// against its roots, and its size. It measures the view's round cones, so it reports what the exports hold. The scoring
// comes from the contest QA's jewelry tree (local/contest/grow-tree.ts), which printed with no supports.

// Degrees: the usual rule for an overhang a printer builds without supports.
export const OVERHANG = 45

export type PrintReport = {
  // Degrees from level: the flattest grown step, parent to child (negative grows down), and how many of the grown steps
  // climb less than OVERHANG.
  flattest: number; under: number; steps: number
  // mm: how far the centre of mass sits from the upright line through the roots' middle, each tube weighing its length
  // × its radius².
  offset: number
  // mm: the tubes' box, width (x) × depth (y) × height (z); with a flat base, from the floor up.
  width: number; depth: number; height: number
}

/** How many segments have next to no width left (under a tenth of a tip's), as interwoven tubes have where the Gap was
 *  widened past the room between them after they grew. */
export function pinched(segs: ArrayLike<number>, count: number, tip: number): number {
  let n = 0
  for (let o = 0; o < count * 8; o += 8) if (Math.max(segs[o + 6], segs[o + 7]) < 0.05 * tip) n++
  return n
}

/** The length of every vein drawn and exported, joins and all, mm. */
export function drawnLength(segs: ArrayLike<number>, count: number): number {
  let length = 0
  for (let o = 0; o < count * 8; o += 8) length += Math.hypot(segs[o + 3] - segs[o], segs[o + 4] - segs[o + 1], segs[o + 5] - segs[o + 2])
  return length
}

// segs: round cones, [ax, ay, az, bx, by, bz, ra, rb] each; the first `grown` run from a vein point's parent to it, the
// rest are joins. roots: the roots' x and y, two numbers each. floor: the flat base's height, if any. flatEnds: points where
// the tubes end flat instead of round, three numbers each: the roots' entry points, with Smooth tubes.
export function printReport(segs: ArrayLike<number>, grown: number, roots: ArrayLike<number>, floor: number | null = null, flatEnds: ArrayLike<number> = []): PrintReport | null {
  const n = Math.floor(segs.length / 8)
  if (!n) return null
  const sinOver = Math.sin((OVERHANG * Math.PI) / 180)
  let low = 1, under = 0, steps = 0
  for (let i = 0; i < Math.min(grown, n); i++) {
    const o = i * 8, dz = segs[o + 5] - segs[o + 2], L = Math.hypot(segs[o + 3] - segs[o], segs[o + 4] - segs[o + 1], dz)
    if (!(L > 1e-9)) continue
    const rise = dz / L
    steps++
    if (rise < low) low = rise
    if (rise < sinOver - 1e-9) under++
  }
  const flat = new Set<string>()
  for (let i = 0; i + 2 < flatEnds.length; i += 3) flat.add(`${flatEnds[i]},${flatEnds[i + 1]},${flatEnds[i + 2]}`)
  let mass = 0, cx = 0, cy = 0
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < n; i++) {
    const o = i * 8, L = Math.hypot(segs[o + 3] - segs[o], segs[o + 4] - segs[o + 1], segs[o + 5] - segs[o + 2])
    const r = (segs[o + 6] + segs[o + 7]) / 2, m = L * r * r
    mass += m; cx += (m * (segs[o] + segs[o + 3])) / 2; cy += (m * (segs[o + 1] + segs[o + 4])) / 2
    for (const [at, r] of [[o, segs[o + 6]], [o + 3, segs[o + 7]]]) {
      const disc = L > 1e-9 && flat.has(`${segs[at]},${segs[at + 1]},${segs[at + 2]}`)
      for (let a = 0; a < 3; a++) {
        // A round end reaches its radius every way; a flat one only across the tube.
        const reach = disc ? r * Math.sqrt(Math.max(0, 1 - ((segs[o + 3 + a] - segs[o + a]) / L) ** 2)) : r
        lo[a] = Math.min(lo[a], segs[at + a] - reach); hi[a] = Math.max(hi[a], segs[at + a] + reach)
      }
    }
  }
  let rx = 0, ry = 0
  const k = Math.floor(roots.length / 2)
  for (let i = 0; i < k; i++) { rx += roots[i * 2] / k; ry += roots[i * 2 + 1] / k }
  if (!k) { rx = segs[0]; ry = segs[1] }
  const bottom = floor !== null ? Math.max(lo[2], floor) : lo[2]
  return {
    flattest: steps ? (Math.asin(Math.max(-1, Math.min(1, low))) * 180) / Math.PI : 90, under, steps,
    offset: mass > 0 ? Math.hypot(cx / mass - rx, cy / mass - ry) : 0,
    width: hi[0] - lo[0], depth: hi[1] - lo[1], height: hi[2] - bottom,
  }
}

// The flat base's height: the lowest point of any vein's centre line, so the veins lying lowest are cut through their
// middle and sit on the bed along their whole width.
export function floorOf(segs: ArrayLike<number>): number | null {
  let z = Infinity
  for (let o = 0; o + 7 < segs.length; o += 8) z = Math.min(z, segs[o + 2], segs[o + 5])
  return Number.isFinite(z) ? z : null
}
