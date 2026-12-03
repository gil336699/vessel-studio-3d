// Curves prepared for MultiPipe: a spline through each vein's points, then points spaced by the tube's width.
import { describe, expect, it } from 'vitest'
import { splineCurves, SPLINE_FIT } from './splinecurves'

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
})
