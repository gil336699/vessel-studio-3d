import { describe, expect, it } from 'vitest'
import { Engine, type GrowthParams } from '../veins/engine'
import { buildSdf, InsideDomain, scatterInside } from '../veins/inside'
import { checkCurves, cleanCurves, type IssueKind } from './check'
import { selfCrossings } from './crossings'
import { shapeCurves, type CurveSegs } from './curves'
import { edgeProblems, pieces } from './mesh'
import { sphere } from './models'
import { DEFAULTS } from './settings'
import { PIPE } from './skin'
import { pipeNet, skinNet } from './subd'
import { cleanedView, pinnedPoints, veinView, type VeinNet } from './view'

type P = [number, number, number]
// Segments along a polyline, one radius for all.
const polyline = (points: P[], r = 0.5): number[] => {
  const out: number[] = []
  for (let i = 0; i + 1 < points.length; i++) out.push(...points[i], ...points[i + 1], r, r)
  return out
}
const line = (from: P, dir: P, n: number): P[] => Array.from({ length: n + 1 }, (_, i) => [from[0] + dir[0] * i, from[1] + dir[1] * i, from[2] + dir[2] * i])
const net = (segs: number[]): CurveSegs => ({ segs: Float64Array.from(segs), system: new Uint8Array(segs.length / 8), count: segs.length / 8, grown: segs.length / 8, roots: 0 })
const only = (counts: Record<IssueKind, number>) => Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0))
// How many segments meet at each point.
const degree = (segs: Float64Array, p: P) => {
  let n = 0
  for (let o = 0; o < segs.length; o += 8) for (const at of [o, o + 3]) if (segs[at] === p[0] && segs[at + 1] === p[1] && segs[at + 2] === p[2]) n++
  return n
}

describe('checking the curves', () => {
  it('finds nothing on a clean vein, fork or loop', () => {
    expect(only(checkCurves(net(polyline(line([0, 0, 0], [1, 0, 0], 12)))).counts)).toEqual({})
    const fork = [...polyline(line([0, 0, 0], [1, 0, 0], 8)), ...polyline(line([8, 0, 0], [0.8, 0.6, 0], 8)), ...polyline(line([8, 0, 0], [0.8, -0.6, 0], 8))]
    expect(only(checkCurves(net(fork)).counts)).toEqual({})
    const ring: P[] = Array.from({ length: 25 }, (_, i) => [8 * Math.cos((i * Math.PI) / 12), 8 * Math.sin((i * Math.PI) / 12), 0])
    ring[24] = ring[0]
    expect(only(checkCurves(net(polyline(ring))).counts)).toEqual({})
  })

  it('welds a gap, drops duplicate and zero-length segments, and collapses a very short one', () => {
    // Two veins whose ends stop 0.005 mm apart: a gap, welded into one vein.
    const gap = [...polyline(line([0, 0, 0], [1, 0, 0], 6)), ...polyline(line([6.005, 0, 0], [1, 0, 0], 6))]
    expect(only(checkCurves(net(gap)).counts)).toEqual({ gap: 1 })
    const welded = cleanCurves(net(gap), [])
    expect(welded.fixed.gaps).toBe(1)
    expect(only(checkCurves(welded).counts)).toEqual({})
    expect(degree(welded.segs, [6, 0, 0])).toBe(2)
    // A segment twice, and one of no length.
    const v = polyline(line([0, 0, 0], [1, 0, 0], 6))
    const doubled = [...v, ...v.slice(0, 8), 3, 0, 0, 3, 0, 0, 0.5, 0.5]
    expect(checkCurves(net(doubled)).counts.duplicate).toBe(2)
    const dropped = cleanCurves(net(doubled), [])
    expect(dropped.fixed.duplicates).toBe(2)
    expect(dropped.count).toBe(6)
    // A segment of 0.05 mm among 1 mm ones collapses, and the vein still runs end to end.
    const short = polyline([[0, 0, 0], [1, 0, 0], [2, 0, 0], [2.05, 0, 0], [3, 0, 0], [4, 0, 0]])
    expect(only(checkCurves(net(short)).counts)).toEqual({ short: 1 })
    const collapsed = cleanCurves(net(short), [])
    expect(collapsed.fixed.short).toBe(1)
    expect(collapsed.count).toBe(4)
    expect([degree(collapsed.segs, [0, 0, 0]), degree(collapsed.segs, [4, 0, 0])]).toEqual([1, 1])
    // Two neighbours along a vein are never a gap, however near: a 0.005 mm segment is only very short.
    expect(only(checkCurves(net(polyline([[0, 0, 0], [1, 0, 0], [2, 0, 0], [2.005, 0, 0], [3, 0, 0], [4, 0, 0]]))).counts)).toEqual({ short: 1 })
  })

  it('leaves out a twig shorter than its tube is wide, keeps a longer one and a root, and lets the fork run on', () => {
    // A trunk 2 mm wide; a twig 1.5 mm long (a stub) at x = 5, one 3 mm long at x = 10.
    const trunk = polyline(line([0, 0, 0], [1, 0, 0], 15), 1)
    const stub = polyline(line([5, 0, 0], [0, 0.5, 0], 3), 0.4), twig = polyline(line([10, 0, 0], [0, 1, 0], 3), 0.4)
    const segs = [...trunk, ...stub, ...twig]
    expect(only(checkCurves(net(segs)).counts)).toEqual({ stub: 1 })
    const clean = cleanCurves(net(segs), [])
    expect(clean.fixed.stubs).toBe(1)
    expect(clean.count).toBe(18)
    expect(degree(clean.segs, [5, 0, 0])).toBe(2)
    expect(degree(clean.segs, [10, 0, 0])).toBe(3)
    // A root at the stub's tip stays.
    expect(cleanCurves(net(segs), [5, 1.5, 0]).fixed.stubs).toBe(0)
    expect(checkCurves(net(segs), [5, 1.5, 0]).counts.stub).toBe(0)
  })

  it('flags close forks, an end inside another tube, a fold and tubes passing through each other, and leaves them', () => {
    // Close forks: two branches 1 mm apart on a tube 2 mm wide.
    const close = [...polyline(line([0, 0, 0], [1, 0, 0], 12), 1), ...polyline(line([5, 0, 0], [0, 1, 0], 8), 0.5), ...polyline(line([6, 0, 0], [0, -1, 0], 8), 0.5)]
    expect(only(checkCurves(net(close)).counts)).toEqual({ closeForks: 1 })
    // An end inside another vein's tube: a vein stopping 0.3 mm from another 2 mm wide, far along the network from it.
    const poke = [...polyline(line([0, 0, 0], [1, 0, 0], 12), 1), ...polyline(line([6, 12, 0], [0, -1, 0], 11).concat([[6, 0.7, 0]]))]
    expect(checkCurves(net(poke)).counts.poke).toBe(1)
    // A fold: two segments leaving a point 5° apart.
    const a = 0.087
    const fold = [...polyline(line([0, 0, 0], [1, 0, 0], 6)), ...polyline(line([6, 0, 0], [1, 0, 0], 6)), ...polyline(line([6, 0, 0], [Math.cos(a), Math.sin(a), 0], 6))]
    expect(checkCurves(net(fold)).counts.fold).toBe(1)
    // Two separate veins crossing 0.5 mm apart, each 1 mm wide.
    const cross = [...polyline(line([0, 0, 0], [1, 0, 0], 10)), ...polyline(line([5, -5, 0.5], [0, 1, 0], 10))]
    expect(checkCurves(net(cross)).counts.overlap).toBeGreaterThan(0)
    for (const segs of [close, poke, fold, cross]) {
      const before = checkCurves(net(segs)).counts, after = cleanCurves(net(segs), [])
      expect(after.count).toBe(segs.length / 8)
      expect(checkCurves(after).counts).toEqual(before)
    }
  })

  it('counts tubes passing through each other once for each place, however many segments overlap there', () => {
    // Two veins crossing 0.5 mm apart, each 1 mm wide: a few segments of each overlap, at one place.
    const cross = [...polyline(line([0, 0, 0], [1, 0, 0], 10)), ...polyline(line([5, -5, 0.5], [0, 1, 0], 10))]
    const x = checkCurves(net(cross))
    expect(x.counts.overlap).toBe(1)
    expect(Math.hypot(x.at.overlap[0] - 5, x.at.overlap[1], x.at.overlap[2])).toBeLessThan(1)
    // Two veins running alongside 0.6 mm apart for 10 mm: every segment overlaps, at one place.
    expect(checkCurves(net([...polyline(line([0, 0, 0], [1, 0, 0], 10)), ...polyline(line([0, 0.6, 0], [1, 0, 0], 10))])).counts.overlap).toBe(1)
    // One vein crossed by two others 20 mm apart: two places.
    const two = [...polyline(line([0, 0, 0], [1, 0, 0], 30)), ...polyline(line([5, -5, 0.5], [0, 1, 0], 10)), ...polyline(line([25, -5, 0.5], [0, 1, 0], 10))]
    expect(checkCurves(net(two)).counts.overlap).toBe(2)
  })

  it('judges what Clean up fixes on the curves before Resample and Bevel, so it never lists what Clean up can’t reach', () => {
    // A vein of 1 mm segments bending 60° every 5 mm, bevelled 0.05 mm in 3 segments: each arc is two pieces under a
    // tenth of a segment, short beside the rest, but made by Bevel after Clean up; and a vein crossing it far away.
    const pts: P[] = [[0, 0, 0]]
    for (let i = 0; i < 30; i++) { const up = Math.floor(i / 5) % 2 ? -1 : 1, q = pts[pts.length - 1]; pts.push([q[0] + Math.cos(Math.PI / 6), q[1] + up * Math.sin(Math.PI / 6), 0]) }
    const cleaned = net([...polyline(pts, 0.3), ...polyline(line([20, -6, 0.2], [0, 1, 0], 12), 0.3)])
    const shaped = shapeCurves(cleaned, [], { spacing: 0, bevel: 0.05, segments: 3 })
    const after = checkCurves(shaped), judged = checkCurves(shaped, [], cleaned)
    expect(after.counts.short).toBeGreaterThan(0)
    expect(judged.counts.short).toBe(0)
    expect(judged.at.short).toEqual([])
    // What stays is judged on the shaped curves, which the surface is built round.
    expect(judged.counts.overlap).toBe(after.counts.overlap)
    expect(judged.counts.overlap).toBeGreaterThan(0)
    expect(judged.at.overlap).toEqual(after.at.overlap)
  })

  it('never counts a vein’s own tube as another’s: short segments, a bevelled bend, a branch leaving a wide trunk', () => {
    // A vein 2 mm wide in segments of 0.1 mm: its own segments 7 or more along still lie inside its tube.
    expect(checkCurves(net(polyline(line([0, 0, 0], [0.1, 0, 0], 120), 1))).counts.overlap).toBe(0)
    // A right-angle bend rounded by a fillet of short pieces, on a tube 2 mm wide.
    const bend = shapeCurves(net(polyline([...line([0, 0, 0], [1, 0, 0], 10), ...line([10, 1, 0], [0, 1, 0], 9)], 1)), [], { spacing: 0, bevel: 0.5, segments: 8 })
    expect(checkCurves(bend).counts.overlap).toBe(0)
    // A branch 1 mm wide leaving a trunk 14 mm wide at 45°: it runs inside the trunk's tube for 10 mm.
    const s45 = Math.SQRT1_2
    const tree = [...polyline(line([0, 0, 0], [0, 0, 1], 40), 7), ...polyline(line([0, 0, 20], [s45, 0, s45], 20), 0.5)]
    expect(checkCurves(net(tree)).counts.overlap).toBe(0)
    // Two veins far apart along the network still count where they cross.
    expect(checkCurves(net([...polyline(line([0, 0, 0], [0.1, 0, 0], 120), 1), ...polyline(line([6, -6, 0.5], [0, 0.1, 0], 120), 1)])).counts.overlap).toBe(1)
  })

  it('checks short segments round wide tubes quickly, as at the finest Point spacing', () => {
    // 2,000 segments of 0.05 mm on a tube 10 mm wide: a grid of cells two segments wide gave each one a million cells.
    const t0 = performance.now()
    const k = checkCurves(net(polyline(line([0, 0, 0], [0.05, 0, 0], 2000), 5)))
    expect(k.counts.overlap).toBe(0)
    expect(performance.now() - t0).toBeLessThan(5000)
  })

  it('keeps a stub when the veins left at its fork would turn back past 135° within the tube’s width, not only at the fork', () => {
    // A trunk 2 mm wide to a fork at (6, 0, 0), a 1 mm stub on along it, and a branch leaving 130° back from the trunk's
    // way and turning 12° more half a segment on: 130° at the fork, 142° within the tube's width.
    const a1 = (130 * Math.PI) / 180, a2 = (142 * Math.PI) / 180
    const branch: P[] = [[6, 0, 0], [6 + 0.6 * Math.cos(a1), 0.6 * Math.sin(a1), 0]]
    for (let k = 1; k <= 6; k++) branch.push([branch[1][0] + k * Math.cos(a2), branch[1][1] + k * Math.sin(a2), 0])
    const fork = net([...polyline(line([0, 0, 0], [1, 0, 0], 6), 1), ...polyline([[6, 0, 0], [7, 0, 0]], 0.5), ...polyline(branch, 0.5)])
    const cleaned = cleanCurves(fork, [])
    expect(cleaned.fixed.stubs).toBe(0)
    expect(checkCurves(cleaned).counts.hairpin).toBe(0)
    // And the check doesn't list the stub it keeps.
    expect(checkCurves(fork).counts.stub).toBe(0)
  })

  it('collapses a run of very short segments until none is left', () => {
    const run = net([...polyline(line([0, 0, 0], [1, 0, 0], 10)), ...polyline(line([10, 0, 0], [0.01, 0, 0], 5)), ...polyline(line([10.05, 0, 0], [1, 0, 0], 10))])
    expect(checkCurves(run).counts.short).toBe(5)
    const cleaned = cleanCurves(run, [])
    expect(checkCurves(cleaned).counts.short).toBe(0)
    expect(cleaned.fixed.short).toBe(5)
  })

  it('keeps each grown segment running from parent to child when it collapses a very short one at a fork', () => {
    // A vein climbing at 60°, a 0.05 mm segment into a fork, and two branches climbing on at 60°.
    const up = (from: P, az: number, n: number): P[] => Array.from({ length: n + 1 }, (_, i) => [from[0] + Math.cos(az) * 0.5 * i, from[1] + Math.sin(az) * 0.5 * i, from[2] + 0.866 * i])
    const trunk = up([0, 0, 0], 0, 6), f0 = trunk[6], f1: P = [f0[0] + 0.025, f0[1], f0[2] + 0.0433]
    const cleaned = cleanCurves(net([...polyline(trunk, 1), ...polyline([f0, f1], 1), ...polyline(up(f1, 0.5, 6), 0.7), ...polyline(up(f1, -0.5, 6), 0.7)]), [])
    expect(cleaned.fixed.short).toBe(1)
    for (let o = 0; o < cleaned.count * 8; o += 8) expect(cleaned.segs[o + 5], `segment ${o / 8}`).toBeGreaterThan(cleaned.segs[o + 2])
  })

  it('leaves Tree mode’s roots meeting the trunk as they’re made: no ends inside a tube, no tubes passing through each other', () => {
    // A trunk 6 mm wide; a root along the bed into its foot (Smooth tubes), and one climbing its side (Solid tubes),
    // neither welded to it.
    const trunk = polyline(line([0, 0, 0], [0, 0, 1], 30), 3)
    const into = polyline(line([12, 0, 0.4], [-1, 0, 0], 11), 0.4), climb = polyline([...line([0, 14, 0.4], [0, -1, 0], 10), [0, 2.5, 3]], 0.4)
    const segs = [...trunk, ...into, ...climb], roots = (into.length + climb.length) / 8
    const k = checkCurves({ ...net(segs), grown: trunk.length / 8, roots })
    expect(only(k.counts)).toEqual({})
    // As grown veins rather than roots, they'd be flagged.
    expect(checkCurves(net(segs)).counts.poke + checkCurves(net(segs)).counts.overlap).toBeGreaterThan(0)
  })

  it('flags a vein that turns back past 135° within its tube’s width, and not a 120° bend', () => {
    // Along x to (6, 0, 0), then off at `deg` from the way it came.
    const turn = (deg: number): P[] => { const a = (deg * Math.PI) / 180; return [...line([0, 0, 0], [1, 0, 0], 6), ...line([6 + Math.cos(a), Math.sin(a), 0], [Math.cos(a), Math.sin(a), 0], 5)] }
    expect(checkCurves(net(polyline(turn(161)))).counts.hairpin).toBe(1)
    expect(checkCurves(net(polyline(turn(120)))).counts.hairpin).toBe(0)
    // Two turns of 85°, half a segment apart, on a tube a segment wide: 170° within its width.
    const two: P[] = [...line([0, 0, 0], [1, 0, 0], 6)]
    const a1 = (85 * Math.PI) / 180
    two.push([6 + 0.5 * Math.cos(a1), 0.5 * Math.sin(a1), 0])
    for (let k = 1; k <= 5; k++) two.push([two[7][0] + k * Math.cos(2 * a1), two[7][1] + k * Math.sin(2 * a1), 0])
    expect(checkCurves(net(polyline(two))).counts.hairpin).toBe(1)
    // Clean up leaves them as they are.
    expect(checkCurves(cleanCurves(net(polyline(turn(161))), [])).counts.hairpin).toBe(1)
  })

  it('keeps a stub whose fork would fold back into a hairpin without it, and leaves out one that wouldn’t', () => {
    // A trunk 2 mm wide along x to a fork at x = 6, a stub running on one segment, and a branch leaving 20° off the way
    // the trunk came: without the stub, trunk and branch turn back 160°.
    const back = (20 * Math.PI) / 180, branch: P[] = line([6, 0, 0], [-Math.cos(back), Math.sin(back), 0], 6)
    const folded = [...polyline(line([0, 0, 0], [1, 0, 0], 6), 1), ...polyline([[6, 0, 0], [7, 0, 0]], 0.5), ...polyline(branch, 0.5)]
    // (Trunk and branch run close at first: their tubes overlap, and the check says so.)
    expect(checkCurves(net(folded)).counts.stub).toBe(0)
    expect(cleanCurves(net(folded), []).fixed.stubs).toBe(0)
    // A branch square to the trunk instead: the stub goes, and the trunk runs on into the branch.
    const square = [...polyline(line([0, 0, 0], [1, 0, 0], 6), 1), ...polyline([[6, 0, 0], [7, 0, 0]], 0.5), ...polyline(line([6, 0, 0], [0, 1, 0], 6), 0.5)]
    expect(checkCurves(net(square)).counts.stub).toBe(1)
    expect(cleanCurves(net(square), []).fixed.stubs).toBe(1)
  })

  it('never welds two systems together', () => {
    const a = polyline(line([0, 0, 0], [1, 0, 0], 6)), b = polyline(line([6.005, 0, 0], [1, 0, 0], 6))
    const two: CurveSegs = { segs: Float64Array.from([...a, ...b]), system: Uint8Array.from([...Array(6).fill(0), ...Array(6).fill(1)]), count: 12, grown: 12, roots: 0 }
    expect(checkCurves(two).counts.gap).toBe(0)
    expect(cleanCurves(two, []).fixed.gaps).toBe(0)
  })
})

describe('cleaning up a grown network', () => {
  const p: GrowthParams = {
    segment: 1, kill: 2, attraction: 0, topology: 'open', inertia: 0.3, wiggle: 0.08, pull: 0, pullMode: 'up', crowd: 0.45,
    clearance: 0.8, minLoop: 8, maxPoints: 200_000, seed: 3, minRise: 0,
  }
  const ball = new InsideDomain(buildSdf(sphere(15, 3), 70).sdf)
  const e = new Engine(ball, { p: scatterInside(ball, { count: 1500, placement: 'even', seed: 2, clearance: 0.8, shell: 3 }).p, n: null }, p, { roots: [{ at: [0, 0, -13] }] })
  for (let k = 0; k < 3000 && e.stepOnce() && !e.done; k++) { /* grow */ }
  const g: VeinNet = { x: e.x, y: e.y, z: e.z, parent: e.parent, sys: e.sys, joins: e.joins, links: e.links, points: e.points }
  const s = { ...DEFAULTS, segment: 1, clearance: 0.8, tipWidth: 0.8, maxWidth: 4 }

  it('leaves out every stub, keeps the tubes closed in one piece, and they cross themselves less', () => {
    const plain = veinView(g, s), clean = cleanedView(plain, g, { ...s, clean: true })
    const input = (v: typeof plain): CurveSegs => ({ segs: v.segs, system: v.system, count: v.count, grown: v.grown, roots: 0 })
    const before = checkCurves(input(plain), pinnedPoints(plain, g)), after = checkCurves(input(clean), pinnedPoints(clean, g))
    expect(before.counts.stub).toBeGreaterThan(10)
    expect(clean.cleaned!.stubs).toBeGreaterThan(10)
    expect(after.counts.stub).toBe(0)
    expect(after.counts.hairpin).toBeLessThanOrEqual(before.counts.hairpin)
    expect(clean.original!.segs).toBe(plain.segs)
    const surface = (v: typeof plain) => skinNet(pipeNet(v.segs, undefined, PIPE).net, 2)
    const a = surface(plain), b = surface(clean)
    expect(edgeProblems(b.indices)).toBe(0)
    expect(pieces(b.indices, b.positions.length / 3)).toBe(1)
    expect(selfCrossings(b, { withinPieces: true }).pairs).toBeLessThan(selfCrossings(a, { withinPieces: true }).pairs)
    // The root stays, and off, or while growth runs, nothing is cleaned.
    expect(degree(clean.segs, [g.x[0], g.y[0], g.z[0]])).toBeGreaterThan(0)
    expect(cleanedView(plain, g, { ...s, clean: false })).toBe(plain)
    expect(cleanedView(plain, g, { ...s, clean: true }, false)).toBe(plain)
  })
})
