import { describe, expect, it } from 'vitest'
import { shapeCurves, type CurveSegs, type CurveShape } from './curves'

type P = [number, number, number]
// Segments along a polyline, one radius at each point.
function polyline(points: P[], radii: number[] = points.map(() => 0.5)): number[] {
  const out: number[] = []
  for (let i = 0; i + 1 < points.length; i++) out.push(...points[i], ...points[i + 1], radii[i], radii[i + 1])
  return out
}
const net = (segs: number[], grown = segs.length / 8, roots = 0, system?: number[]): CurveSegs =>
  ({ segs: Float64Array.from(segs), system: Uint8Array.from(system ?? Array(segs.length / 8).fill(0)), count: segs.length / 8, grown, roots })
const shape = (s: Partial<CurveShape>): CurveShape => ({ spacing: 0, bevel: 0, segments: 1, ...s })
const pointsOf = (segs: Float64Array) => { const out: P[] = []; for (let o = 0; o < segs.length; o += 8) out.push([segs[o], segs[o + 1], segs[o + 2]]); return out }
// How many segments meet at each point, matched exactly.
function degrees(segs: Float64Array) {
  const d = new Map<string, number>()
  for (let o = 0; o < segs.length; o += 8) for (const at of [o, o + 3]) { const k = `${segs[at]},${segs[at + 1]},${segs[at + 2]}`; d.set(k, (d.get(k) ?? 0) + 1) }
  return d
}
const straight = (n: number, step = 1): P[] => Array.from({ length: n + 1 }, (_, i) => [i * step, 0, 0])

describe('shaping the curve network', () => {
  it('resamples a stretch into more points than a call takes arguments', () => {
    // 8 m between its end segments at 0.05 mm: 160,000 points in one stretch.
    const out = shapeCurves(net(polyline([[0, 0, 0], [1, 0, 0], [8001, 0, 0], [8002, 0, 0]])), [], shape({ spacing: 0.05 }))
    expect(out.count).toBe(160_002)
    expect(pointsOf(out.segs).at(-1)).toEqual([8001, 0, 0])
  })

  it('keeps each curve’s two ends where they were, with their widths, however near a bevel comes to them', () => {
    // A first and a last segment of 2 µm next to segments of 10 mm: each bevel starts or ends within a hair of an end.
    const pts: P[] = [[0, 0, 0], [0.002, 0, 0], [0.002, 10, 0], [10.002, 10, 0], [10.002, 10, 0.002]]
    const out = shapeCurves(net(polyline(pts, [0.2, 0.5, 0.5, 0.5, 0.3])), [], shape({ bevel: 1, segments: 3 }))
    const S = out.segs, last = (out.count - 1) * 8
    expect([S[0], S[1], S[2], S[6]]).toEqual([0, 0, 0, 0.2])
    expect([S[last + 3], S[last + 4], S[last + 5], S[last + 7]]).toEqual([10.002, 10, 0.002, 0.3])
  })

  it('spaces points evenly between each curve’s first and last segment, its ends where they were and its widths read along it', () => {
    const line = straight(10)
    const out = shapeCurves(net(polyline(line, line.map((_, i) => 1 - i * 0.05))), [], shape({ spacing: 2.5 }))
    // 0 → 1 and 9 → 10 as they grew, and 1 → 9 in three pieces.
    expect(out.count).toBe(5)
    const x = pointsOf(out.segs).map(p => p[0])
    expect(x.slice(0, 2)).toEqual([0, 1])
    expect(x[2]).toBeCloseTo(11 / 3, 12); expect(x[3]).toBeCloseTo(19 / 3, 12)
    expect(x[4]).toBe(9)
    expect(out.segs[out.segs.length - 5]).toBe(10)
    // The radius at 11/3: 1 − 11/3 × 0.05.
    expect(out.segs[2 * 8 + 6]).toBeCloseTo(1 - (11 / 3) * 0.05, 12)
    expect(out.stats.spacing).toBeCloseTo(8 / 3, 12)
    expect(out.stats.between).toBeCloseTo(8 / 3, 12)
  })

  it('keeps a corner sharper than 35° where it grew, and spaces the points evenly either side of it', () => {
    const L: P[] = [...straight(10), ...Array.from({ length: 10 }, (_, i): P => [10, i + 1, 0])]
    const out = shapeCurves(net(polyline(L)), [], shape({ spacing: 4 }))
    expect(degrees(out.segs).get('10,0,0')).toBe(2)
    // 0 → 1, two pieces to the corner, two after it, and the last segment up the second leg.
    expect(out.count).toBe(6)
    // A gentler corner, 20°, is spaced across.
    const gentle: P[] = [...straight(10), ...Array.from({ length: 10 }, (_, i): P => [10 + (i + 1) * Math.cos(0.35), (i + 1) * Math.sin(0.35), 0])]
    expect(degrees(shapeCurves(net(polyline(gentle)), [], shape({ spacing: 4 })).segs).get('10,0,0')).toBeUndefined()
  })

  it('keeps every node where it was, joined to the same curves', () => {
    const arm = (dx: number, dy: number): P[] => Array.from({ length: 7 }, (_, i) => [dx * i, dy * i + 0.1 * (i % 2), 0])
    const segs = [...polyline(arm(1, 0)), ...polyline(arm(-0.6, 0.8)), ...polyline(arm(-0.6, -0.8))]
    const out = shapeCurves(net(segs), [], shape({ spacing: 2, bevel: 0.4, segments: 3 }))
    const d = degrees(out.segs)
    expect(d.get('0,0,0')).toBe(3)
    expect([...d.values()].filter(n => n === 1)).toHaveLength(3)
    expect([...d.values()].every(n => n === 1 || n === 2 || n === 3)).toBe(true)
    expect(out.stats.curves).toBe(3)
  })

  it('cuts a corner straight with one segment, and rounds it on an arc tangent to both sides with more', () => {
    const L: P[] = [[0, 0, 0], [2, 0, 0], [2, 2, 0]]
    const cut = shapeCurves(net(polyline(L)), [], shape({ bevel: 0.5, segments: 1 }))
    expect(pointsOf(cut.segs)).toEqual([[0, 0, 0], [1.5, 0, 0], [2, 0.5, 0]])
    expect(cut.segs.slice(-5, -2)).toEqual(Float64Array.from([2, 2, 0]))
    expect(cut.stats.corners).toBe(1)
    const round = shapeCurves(net(polyline(L)), [], shape({ bevel: 0.5, segments: 4 }))
    expect(round.count).toBe(6)
    // A right angle cut back 0.5 is rounded on a 0.5 radius about (1.5, 0.5).
    for (const p of pointsOf(round.segs).slice(1)) expect(Math.hypot(p[0] - 1.5, p[1] - 0.5)).toBeCloseTo(0.5, 12)
    // A 60° turn cut back 0.5 is rounded on a radius of 0.5 / tan 30°, from where the cut starts to where it ends.
    const R = 0.5 / Math.tan(Math.PI / 6)
    const sixty = shapeCurves(net(polyline([[0, 0, 0], [2, 0, 0], [2 + 2 * Math.cos(Math.PI / 3), 2 * Math.sin(Math.PI / 3), 0]])), [], shape({ bevel: 0.5, segments: 4 }))
    expect(sixty.count).toBe(5)
    for (const p of pointsOf(sixty.segs).slice(1)) expect(Math.hypot(p[0] - 1.5, p[1] - R)).toBeCloseTo(R, 12)
  })

  it('gives a gentle corner fewer pieces, and never cuts back more than half a segment', () => {
    const gentle: P[] = [[0, 0, 0], [1, 0, 0], [1 + Math.cos(0.35), Math.sin(0.35), 0]]
    expect(shapeCurves(net(polyline(gentle)), [], shape({ bevel: 0.3, segments: 4 })).count).toBe(3)
    const long = shapeCurves(net(polyline([[0, 0, 0], [1, 0, 0], [1, 1, 0]])), [], shape({ bevel: 5, segments: 1 }))
    expect(pointsOf(long.segs)[1]).toEqual([0.5, 0, 0])
    expect(long.stats.bevelRoom).toBeCloseTo(0.5, 12)
    // Two bevels that each take half the segment between them meet at one point, not two.
    expect(shapeCurves(net(polyline([[0, 0, 0], [1, 0, 0], [1, 1, 0], [2, 1, 0]])), [], shape({ bevel: 5 })).count).toBe(4)
    // Nor does a sliver of segment stay between two bevels, where the segments beside them differ in length by a hair.
    const hair = shapeCurves(net(polyline([[0, 0, 0], [1, 0, 0], [1, 1, 0], [2 - 2e-5, 1, 0]])), [], shape({ bevel: 5 }))
    expect(hair.count).toBe(4)
    // Past a tiny last segment, the curve still ends exactly where it did.
    const tiny = shapeCurves(net(polyline([[0, 0, 0], [1, 0, 0], [1, 1e-12, 0]])), [], shape({ bevel: 0.3 }))
    expect(Array.from(tiny.segs.slice(-5, -2))).toEqual([1, 1e-12, 0])
  })

  it('never makes a segment climb less steeply than the curve it follows, so Min rise holds', () => {
    // A climbing zigzag, every segment at least 45° from level.
    const pts: P[] = [[0, 0, 0]]
    let seed = 7
    const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    for (let i = 0; i < 60; i++) {
      const a = rand() * 2 * Math.PI, up = Math.PI / 4 + rand() * 0.6, p = pts[pts.length - 1]
      pts.push([p[0] + Math.cos(up) * Math.cos(a), p[1] + Math.cos(up) * Math.sin(a), p[2] + Math.sin(up)])
    }
    const sin45 = Math.sin(Math.PI / 4)
    for (const s of [shape({ spacing: 2.7 }), shape({ bevel: 0.4, segments: 4 }), shape({ spacing: 1.6, bevel: 0.7, segments: 3 })]) {
      const out = shapeCurves(net(polyline(pts)), [], s)
      for (let o = 0; o < out.segs.length; o += 8) {
        const dz = out.segs[o + 5] - out.segs[o + 2], l = Math.hypot(out.segs[o + 3] - out.segs[o], out.segs[o + 4] - out.segs[o + 1], dz)
        expect(dz / l).toBeGreaterThanOrEqual(sin45 - 1e-9)
      }
    }
  })

  it('leaves pinned points, and points where the width or the system changes, where they are', () => {
    const line = straight(8)
    const pinned = shapeCurves(net(polyline(line)), [4, 0, 0], shape({ spacing: 2 }))
    expect(degrees(pinned.segs).get('4,0,0')).toBe(2)
    const widths = polyline(line)
    widths[3 * 8 + 7] = 0.4; widths[4 * 8 + 6] = 0.3
    expect(degrees(shapeCurves(net(widths), [], shape({ spacing: 2 })).segs).get('4,0,0')).toBe(2)
    const systems = shapeCurves(net(polyline(line), 8, 0, [0, 0, 0, 0, 1, 1, 1, 1]), [], shape({ spacing: 2 }))
    expect(degrees(systems.segs).get('4,0,0')).toBe(2)
    expect([...systems.system]).toEqual([0, 0, 0, 1, 1, 1])
    // Nothing kept there: 1 → 7 in three pieces, 1, 3, 5, 7.
    expect(degrees(shapeCurves(net(polyline(line)), [], shape({ spacing: 2 })).segs).get('4,0,0')).toBeUndefined()
  })

  it('keeps a ring a ring, and two curves between the same two nodes apart', () => {
    const ring: P[] = Array.from({ length: 13 }, (_, i) => [Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6), 0])
    ring[12] = ring[0]; ring[6] = [-1, 0, 0]
    const loop = shapeCurves(net(polyline(ring)), [], shape({ spacing: 50 }))
    expect(loop.count).toBe(3)
    expect([...degrees(loop.segs).values()].every(n => n === 2)).toBe(true)
    // Two arcs from (−1, 0) to (1, 0) with stems out of both ends: spacing longer than both arcs.
    const upper = ring.slice(0, 7).reverse(), lower: P[] = ring.slice(6, 13)
    const segs = [...polyline([[-2, 0, 0], [-1, 0, 0]]), ...polyline(upper), ...polyline(lower), ...polyline([[1, 0, 0], [2, 0, 0]])]
    const two = shapeCurves(net(segs), [], shape({ spacing: 50 }))
    // Each arc keeps the segment it leaves each node by, and the rest becomes one piece: three each.
    expect(two.count).toBe(8)
    expect(degrees(two.segs).get('-1,0,0')).toBe(3)
    const pairs = new Set<string>()
    for (let o = 0; o < two.segs.length; o += 8) pairs.add([`${two.segs[o]},${two.segs[o + 1]}`, `${two.segs[o + 3]},${two.segs[o + 4]}`].sort().join('|'))
    expect(pairs.size).toBe(8)
  })

  it('puts grown segments first and roots last, as the view keeps them', () => {
    const segs = [...polyline(straight(4)), ...polyline([[4, 0, 0], [4, 2, 0], [4, 4, 0]]), ...polyline([[0, 0, 0], [0, -2, 0], [0, -4, 0], [0, -6, 0]])]
    const out = shapeCurves(net(segs, 4, 3), [], shape({ spacing: 1 }))
    expect(out.grown).toBe(4); expect(out.roots).toBe(4); expect(out.count).toBe(10)
    expect(pointsOf(out.segs)[out.count - 4]).toEqual([0, 0, 0])
  })
})
