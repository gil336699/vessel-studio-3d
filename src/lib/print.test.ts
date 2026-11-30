import { describe, expect, it } from 'vitest'
import { Engine, type GrowthParams } from '../veins/engine'
import { buildSdf, InsideDomain, scatterInside } from '../veins/inside'
import { sphere } from './models'
import { floorOf, printReport } from './print'
import { DEFAULTS } from './settings'
import { veinView } from './view'

// The contest QA's own scoring (local/contest/grow-tree.ts), over every segment, with the root axis at x = y = 0: the
// readout must agree with it for an open tree, which has no joins.
function contestScore(segs: Float64Array) {
  let minRise = 1, under45 = 0, mass = 0, cx = 0, cy = 0
  for (let i = 0; i < segs.length; i += 8) {
    const dx = segs[i + 3] - segs[i], dy = segs[i + 4] - segs[i + 1], dz = segs[i + 5] - segs[i + 2], L = Math.hypot(dx, dy, dz)
    if (L < 1e-9) continue
    const rise = dz / L
    minRise = Math.min(minRise, rise)
    if (rise < Math.sin(45 * Math.PI / 180)) under45++
    const r = (segs[i + 6] + segs[i + 7]) / 2, m = L * r * r
    mass += m; cx += m * (segs[i] + segs[i + 3]) / 2; cy += m * (segs[i + 1] + segs[i + 4]) / 2
  }
  return { minRiseDeg: Math.asin(minRise) * 180 / Math.PI, under45, offCentre: Math.hypot(cx / mass, cy / mass) }
}

describe('print readout', () => {
  it('finds the flattest grown step and counts those under 45°, leaving out the joins after them', () => {
    const s30 = Math.tan(30 * Math.PI / 180)
    const segs = Float64Array.from([
      0, 0, 0, 0, 0, 10, 2, 1.5, // trunk, straight up
      0, 0, 10, 5, 0, 15, 1, 1, // 45° exactly: not under
      0, 0, 10, -5, 0, 10 + 5 * s30, 1, 1, // 30°
      5, 0, 15, -5, 0, 10 + 5 * s30, 0.5, 0.5, // a loop join, nearly level: a bridge, not counted
    ])
    const r = printReport(segs, 3, [0, 0])!
    expect(r.flattest).toBeCloseTo(30, 9)
    expect(r.under).toBe(1)
    expect(r.steps).toBe(3)
  })

  it('weighs each tube by its length and radius squared for the centre of mass, against the roots’ middle', () => {
    // A trunk of radius 1 standing on (1, 0) and a branch twice as thick leaning out 4 mm along x.
    const segs = Float64Array.from([1, 0, 0, 1, 0, 10, 1, 1, 1, 0, 0, 5, 0, 3, 2, 2])
    const r = printReport(segs, 2, [1, 0])!
    const mTrunk = 10, mBranch = 5 * 4, x = (mTrunk * 1 + mBranch * 3) / (mTrunk + mBranch)
    expect(r.offset).toBeCloseTo(x - 1, 12)
    // Two roots: the axis runs through their middle.
    expect(printReport(segs, 2, [0, 0, 2, 0])!.offset).toBeCloseTo(x - 1, 12)
    // The box holds the tubes' round ends: 1 mm round the trunk, 2 mm round both ends of the branch.
    expect(r.width).toBeCloseTo(7 - -1, 12)
    expect(r.depth).toBeCloseTo(4, 12)
    expect(r.height).toBeCloseTo(11 - -2, 12)
    // With a flat base at the lowest centre line, the height runs from the floor.
    expect(floorOf(segs)).toBe(0)
    expect(printReport(segs, 2, [1, 0], floorOf(segs))!.height).toBeCloseTo(11, 12)
  })

  it('agrees with the contest QA’s scoring on a grown tree, and reads 0 under 45° once Min rise is 45°', () => {
    const p: GrowthParams = {
      segment: 1, kill: 2, attraction: 0, topology: 'open', inertia: 0.25, wiggle: 0.3, pull: 0, pullMode: 'up', crowd: 0.45,
      clearance: 0.8, minLoop: 8, maxPoints: 200_000, seed: 3,
    }
    const ball = new InsideDomain(buildSdf(sphere(15, 3), 70).sdf)
    const a = { p: scatterInside(ball, { count: 1500, placement: 'even', seed: 2, clearance: 0.8, shell: 3 }).p, n: null }
    // A root in the middle of the bottom, with no entry, so the axis is x = y = 0 as in the contest script.
    const roots = [{ at: [0, 0, -13] as [number, number, number] }]
    const report = (minRise: number) => {
      const e = new Engine(ball, a, { ...p, minRise }, { roots })
      for (let s = 0; s < 3000 && e.stepOnce() && !e.done; s++) { /* grow */ }
      const view = veinView({ x: e.x, y: e.y, z: e.z, parent: e.parent, sys: e.sys, joins: e.joins, links: e.links, points: e.points }, DEFAULTS)
      return { view, r: printReport(view.segs, view.grown, [0, 0])! }
    }
    const free = report(0), ref = contestScore(free.view.segs)
    expect(free.view.grown).toBe(free.view.count)
    expect(free.r.flattest).toBeCloseTo(ref.minRiseDeg, 9)
    expect(free.r.under).toBe(ref.under45)
    expect(free.r.offset).toBeCloseTo(ref.offCentre, 9)
    expect(free.r.under).toBeGreaterThan(100)
    const held = report(Math.PI / 4).r
    expect(held.under).toBe(0)
    expect(held.flattest).toBeGreaterThanOrEqual(45 - 1e-6)
  })
})
