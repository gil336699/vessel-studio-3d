// Curves prepared for MultiPipe: a spline through each vein's points, then points spaced by the tube's width.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { splineCurves, SPLINE_FIT } from './splinecurves'
import { rhinoCurves, RHINO_PIPE } from './subd'

// Segments [a, b, ra, rb] along a path of points, all one radius.
const along = (pts: number[][], r: number) => pts.slice(1).flatMap((p, i) => [...pts[i], ...p, r, r])
const points = (segs: Float64Array) => Array.from({ length: segs.length / 8 }, (_, i) => [Array.from(segs.subarray(i * 8, i * 8 + 3)), Array.from(segs.subarray(i * 8 + 3, i * 8 + 6))])
const arc = (R: number, step: number, n: number) => Array.from({ length: n + 1 }, (_, k) => { const t = (k * step) / R; return [R * Math.sin(t), R - R * Math.cos(t), 0] })
const turn = (a: number[], b: number[], c: number[]) => {
  const u = a.map((x, k) => b[k] - x), v = b.map((x, k) => c[k] - x)
  return (Math.acos(Math.min(1, u.reduce((s, x, k) => s + x * v[k], 0) / Math.hypot(...u) / Math.hypot(...v))) * 180) / Math.PI
}

describe('Spline curves for MultiPipe', () => {
  it('runs each vein through a smooth curve through every point it grew through', () => {
    // An arc of radius 10, a point every mm: the new points lie on the circle, not on the chords between the old ones.
    const out = splineCurves(Float64Array.from(along(arc(10, 1, 20), 0.5)))
    for (const [a] of points(out)) expect(Math.abs(Math.hypot(a[0], a[1] - 10) - 10)).toBeLessThan(2e-3)
    expect(out.length / 8).toBeLessThan(20)
  })

  it('spaces the points about Ring spacing tube radii apart along a straight vein', () => {
    const out = splineCurves(Float64Array.from(along(Array.from({ length: 31 }, (_, k) => [k, 0, 0]), 0.5)))
    const lengths = points(out).map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]))
    for (const L of lengths.slice(0, -1)) { expect(L).toBeGreaterThanOrEqual(SPLINE_FIT.spacing * 0.5 - 1e-9); expect(L).toBeLessThan(SPLINE_FIT.spacing * 0.5 + 0.05) }
    expect(lengths.reduce((s, L) => s + L, 0)).toBeCloseTo(30, 6)
  })

  it('puts the points closer where a vein turns, at most about 15° a ring', () => {
    // An arc of radius 3, a point every mm: wide spacing would turn 23° a ring; the turn limit keeps it near 15°.
    const pts = points(splineCurves(Float64Array.from(along(arc(3, 1, 9), 0.5))))
    for (let i = 0; i + 1 < pts.length; i++) expect(turn(pts[i][0], pts[i][1], pts[i + 1][1])).toBeLessThan(16)
  })

  it('keeps forks, tips and kinks where they are, with their widths', () => {
    // A trunk of 6 points to a fork; one branch bends 90° (past the KinkAngle) half way along.
    const trunk = Array.from({ length: 7 }, (_, k) => [0, k, 0]), fork = trunk[6]
    const left = [fork, ...Array.from({ length: 4 }, (_, k) => [-(k + 1), 6 + (k + 1), 0])]
    const kink = [4, 6, 0], right = [fork, [1, 6, 0], [2, 6, 0], [3, 6, 0], kink, [4, 7, 0], [4, 8, 0], [4, 9, 0]]
    const segs = [...along(trunk, 0.6), ...along(left, 0.4), ...along(right, 0.4)]
    const out = points(splineCurves(Float64Array.from(segs))).flat()
    const has = (p: number[]) => out.some(q => q[0] === p[0] && q[1] === p[1] && q[2] === p[2])
    for (const p of [trunk[0], fork, left[left.length - 1], kink, right[right.length - 1]]) expect(has(p)).toBe(true)
    const radii = splineCurves(Float64Array.from(segs))
    for (let s = 0; s < radii.length; s += 8) for (const o of [0, 3]) if (radii[s + o] === fork[0] && radii[s + o + 1] === fork[1]) expect(radii[s + 6 + o / 3]).toBe(0.6)
  })

  it('leaves a vein of one segment as it is', () => {
    const segs = Float64Array.from([0, 0, 0, 1, 0, 0, 0.3, 0.2])
    expect(Array.from(splineCurves(segs))).toEqual(Array.from(segs))
  })

  // Grown networks: three pieces cut from the bean at 100 attractors, and two small saved networks.
  const grown = ['multipipe/grown-bends', 'multipipe/grown-loop', 'multipipe/grown-five', 'bean619-segs', 'join43-segs']
    .map(n => Float64Array.from((JSON.parse(readFileSync(`test-fixtures/${n}.json`, 'utf8')) as { segs: number[] }).segs))
  // The graph of segments: each point (by its numbers) with its neighbours.
  const graph = (segs: Float64Array) => {
    const nb = new Map<string, { p: number[]; n: Set<string> }>()
    const k = (p: number[]) => p.map(v => v.toFixed(6)).join()
    for (let o = 0; o < segs.length; o += 8) {
      const a = Array.from(segs.subarray(o, o + 3)), b = Array.from(segs.subarray(o + 3, o + 6))
      if (k(a) === k(b)) continue
      for (const [x, y] of [[a, b], [b, a]]) { const e = nb.get(k(x)) ?? nb.set(k(x), { p: x, n: new Set() }).get(k(x))!; e.n.add(k(y)) }
    }
    return nb
  }
  const bendAt = (g: ReturnType<typeof graph>, key: string) => { const e = g.get(key)!, [a, b] = [...e.n].map(n => g.get(n)!.p); return (turn(a, e.p, b) * Math.PI) / 180 }

  it('leaves no tiny piece at a fork, kink or tip: grown networks, and arcs whose last ring lands near the tip', () => {
    const arcs = Array.from({ length: 41 }, (_, k) => Float64Array.from(along(arc(3, 0.9 + k * 0.005, 9), 0.5)))
    for (const segs of [...grown, ...arcs]) {
      const out = splineCurves(segs)
      let shortest = Infinity
      for (let o = 0; o < out.length; o += 8) shortest = Math.min(shortest, Math.hypot(out[o + 3] - out[o], out[o + 4] - out[o + 1], out[o + 5] - out[o + 2]))
      expect(shortest).toBeGreaterThan(0.2 * SPLINE_FIT.spacing * 0.5 - 1e-9)
    }
  })

  it('makes no kinks of its own: no new point turns as much as KinkAngle', () => {
    // Also an arc of radius 8, a point every mm (7° a point, no kink at 0.15 rad), whose rings 1.44 mm apart would turn 10°.
    for (const kink of [0.15, 0.6]) for (const segs of [...grown, Float64Array.from(along(arc(8, 1, 30), 0.6))]) {
      const before = graph(segs), after = graph(splineCurves(segs, { ...SPLINE_FIT, kink }))
      for (const [key, e] of after) if (e.n.size === 2 && !(before.get(key)?.n.size === 2 && bendAt(before, key) > kink)) expect(bendAt(after, key)).toBeLessThan(kink)
    }
  })

  it('keeps each kink a kink: it turns as sharply as it grew', () => {
    let kinks = 0
    for (const kink of [0.3, 0.6]) for (const segs of grown) {
      const before = graph(segs), after = graph(splineCurves(segs, { ...SPLINE_FIT, kink }))
      for (const [key, e] of before) if (e.n.size === 2 && bendAt(before, key) > kink) { kinks++; expect(after.get(key)?.n.size).toBe(2); expect(bendAt(after, key)).toBeCloseTo(bendAt(before, key), 9) }
    }
    expect(kinks).toBeGreaterThan(5)
  })

  it('spaces the rings to the tube MultiPipe builds: NodeSize and StrutSize count', () => {
    const vein = Float64Array.from(along(Array.from({ length: 31 }, (_, k) => [k, 0, 0]), 0.5))
    const gaps = (out: Float64Array) => points(out).slice(0, -1).map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]))
    for (const g of gaps(rhinoCurves(vein, { ...RHINO_PIPE, sizes: 'one', nodeSize: 2 }))) expect(g).toBeCloseTo(SPLINE_FIT.spacing * 2, 1)
    for (const g of gaps(rhinoCurves(vein, { ...RHINO_PIPE, strutSize: 2 }))) expect(g).toBeCloseTo(SPLINE_FIT.spacing * 0.5 * 2, 1)
  })

  it('keeps two tube radii clear round a fork, where MultiPipe builds its node', () => {
    // A thick trunk (radius 1.5) to a fork of two thin branches (0.4), whose own spacing would put a point 1 mm out.
    const trunk = Array.from({ length: 11 }, (_, k) => [0, k, 0]), fork = trunk[10]
    const left = [fork, ...Array.from({ length: 10 }, (_, k) => [-(k + 1) * 0.7, 10 + (k + 1) * 0.7, 0])], right = [fork, ...Array.from({ length: 10 }, (_, k) => [(k + 1) * 0.7, 10 + (k + 1) * 0.7, 0])]
    const segs = [...along(trunk, 1.5), ...along(left, 0.4), ...along(right, 0.4)]
    const out = points(splineCurves(Float64Array.from(segs))).flat()
    for (const p of out) { const d = Math.hypot(p[0] - fork[0], p[1] - fork[1], p[2] - fork[2]); if (d > 1e-9) expect(d).toBeGreaterThanOrEqual(2 * 1.5 - 1e-9) }
  })

  it('doesn’t wrap a loop that leaves a fork and comes back to it as if it had no ends', () => {
    // A stem up to a fork, and a teardrop loop from the fork round and back to it, leaving at 45° and coming back at 135°.
    const fork = [0, 0, 0], stem = [[0, -5, 0], [0, -4, 0], [0, -3, 0], [0, -2, 0], [0, -1, 0], fork]
    const loop = [fork, [1, 1, 0], [2, 2, 0], [2.6, 3, 0], [2.6, 4, 0], [2, 5, 0], [1, 5.6, 0], [0, 5.8, 0], [-1, 5.6, 0], [-2, 5, 0], [-2.6, 4, 0], [-2.6, 3, 0], [-2, 2, 0], [-1, 1, 0], fork]
    const out = splineCurves(Float64Array.from([...along(stem, 0.3), ...along(loop, 0.3)]))
    // Each chord leaving the fork into the loop points along the loop's own first or last grown segment, within 20°.
    const away = points(out).filter(([a, b]) => Math.hypot(...a) < 1e-9 && b[1] > -0.5 || Math.hypot(...b) < 1e-9 && a[1] > -0.5)
    expect(away.length).toBe(2)
    for (const [a, b] of away) {
      const from = Math.hypot(...a) < 1e-9 ? b : a, dir = Math.atan2(from[1], from[0]) * 180 / Math.PI
      const grownDirs = [loop[1], loop[loop.length - 2]].map(p => Math.atan2(p[1], p[0]) * 180 / Math.PI)
      expect(Math.min(...grownDirs.map(g => Math.abs(g - dir)))).toBeLessThan(20)
    }
  })

  it('doesn’t multiply a thin vein’s points: never closer than 3/4 of a grown segment', () => {
    const out = splineCurves(Float64Array.from(along(Array.from({ length: 31 }, (_, k) => [k, 0, 0]), 0.05)))
    expect(out.length / 8).toBeLessThanOrEqual(Math.ceil(30 / 0.75))
    // A vein of radius 0 too: at most one point every 3/4 segment, not every sample of the spline.
    expect(splineCurves(Float64Array.from(along(Array.from({ length: 11 }, (_, k) => [k, 0, 0]), 0))).length / 8).toBeLessThanOrEqual(Math.ceil(10 / 0.75))
  })
})
