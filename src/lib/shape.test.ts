import { describe, expect, it } from 'vitest'
import { Engine, type GrowthParams } from '../veins/engine'
import { buildSdf, InsideDomain, scatterInside } from '../veins/inside'
import { scatterSurface, SurfaceDomain } from '../veins/surface'
import { centreLines } from './exports'
import { pieces } from './mesh'
import { sphere, vase } from './models'
import { printReport } from './print'
import { DEFAULTS, type Settings } from './settings'
import { smoothLines, taperWidths, throughChildren } from './shape'
import { buildSkins } from './skin'
import { curveNodes, shapedView, veinView, type VeinNet } from './view'

// Smooth centre lines and a smooth taper (the contest QA's refine.ts), made safe to print: the view and every export
// take them, once growth pauses.
const isRootOf = (parent: ArrayLike<number>) => (v: number) => parent[v] < 0

describe('paths through forks', () => {
  it('carry a vein on along its straightest branch of a like width, or else its widest', () => {
    // 0 → 1 → 2 straight up; at 2, child 3 runs straight on and child 4 leaves sideways.
    const x = [0, 0, 0, 0, 1], y = [0, 0, 0, 0, 0], z = [0, 1, 2, 3, 2.2], parent = [-1, 0, 1, 2, 2]
    const t = throughChildren(x, y, z, parent, 5, null, [2, 2, 2, 1.5, 1], isRootOf(parent))
    expect(Array.from(t)).toEqual([-1, 2, 3, -1, -1])
    // Under half the vein's width, the straight child is a side branch, and the widest carries the vein on.
    expect(throughChildren(x, y, z, parent, 5, null, [2, 2, 2, 0.5, 1.2], isRootOf(parent))[2]).toBe(4)
  })
})

describe('smooth centre lines', () => {
  it('take the zig-zag out of a vein, keeping its ends and moving no point more than the cap', () => {
    const n = 12, x = Array.from({ length: n }, (_, i) => (i % 2 ? 0.3 : -0.3)), y = new Array(n).fill(0), z = Array.from({ length: n }, (_, i) => i)
    const parent = Array.from({ length: n }, (_, i) => i - 1)
    const through = throughChildren(x, y, z, parent, n, null, new Array(n).fill(1), isRootOf(parent))
    const still = new Uint8Array(n); still[0] = 1
    const s = smoothLines(x, y, z, parent, n, null, through, still, { cap: 0.25, sin: 0 })
    expect([s.x[0], s.z[0], s.x[n - 1], s.z[n - 1]]).toEqual([x[0], z[0], x[n - 1], z[n - 1]])
    for (let i = 1; i < n - 1; i++) {
      expect(Math.abs(s.x[i])).toBeLessThan(0.1)
      expect(Math.hypot(s.x[i] - x[i], s.y[i] - y[i], s.z[i] - z[i])).toBeLessThanOrEqual(0.25 + 1e-12)
    }
  })
})

describe('a smooth taper', () => {
  it('narrows a vein evenly, starts a side branch at its own width, and keeps each path’s ends', () => {
    // A trunk 0–10 straight up, 2 mm wide to the fork at 5 and 1.5 mm after it; a side branch 11–14 leaves 5, 1 mm wide.
    const x: number[] = [], y: number[] = [], z: number[] = [], parent: number[] = [], w: number[] = []
    for (let i = 0; i <= 10; i++) { x.push(0); y.push(0); z.push(i); parent.push(i - 1); w.push(i <= 5 ? 2 : 1.5) }
    for (let k = 1; k <= 4; k++) { x.push(k * 0.8); y.push(0); z.push(5 + k * 0.6); parent.push(k === 1 ? 5 : 10 + k - 1); w.push(1) }
    const through = throughChildren(x, y, z, parent, 15, null, w, isRootOf(parent))
    const t = taperWidths(x, y, z, parent, 15, null, w, through, isRootOf(parent), 4)
    expect(t.start[11]).toBe(0.5)
    for (let i = 1; i < 10; i++) expect(Math.abs(t.widths[i + 1] - t.widths[i])).toBeLessThan(0.2)
    expect(t.widths[10]).toBe(1.5)
    expect(t.widths[14]).toBe(1)
    expect(t.widths[0]).toBe(2)
    // A thin branch leaving right at a root starts at its own width too; the root's widest child carries the root's on.
    const rx = [0, 0, 0, 1, 2], ry = [0, 0, 0, 0, 0], rz = [0, 1, 2, 0.5, 1], rp = [-1, 0, 1, 0, 3], rw = [3, 2.8, 2.6, 0.6, 0.5]
    const rt = taperWidths(rx, ry, rz, rp, 5, null, rw, throughChildren(rx, ry, rz, rp, 5, null, rw, isRootOf(rp)), isRootOf(rp), 4)
    expect(rt.start[3]).toBe(0.3)
    expect(rt.start[1]).toBe(1.5)
  })
})

describe('the view, smoothed', () => {
  const p: GrowthParams = {
    segment: 1, kill: 2, attraction: 0, topology: 'open', inertia: 0.25, wiggle: 0.3, pull: 0, pullMode: 'up', crowd: 0.45,
    clearance: 0.8, minLoop: 8, maxPoints: 200_000, seed: 3, minRise: Math.PI / 4,
  }
  const ball = new InsideDomain(buildSdf(sphere(15, 3), 70).sdf)
  const a = { p: scatterInside(ball, { count: 1500, placement: 'even', seed: 2, clearance: 0.8, shell: 3 }).p, n: null }
  const e = new Engine(ball, a, p, { roots: [{ at: [0, 0, -13] }] })
  for (let s = 0; s < 3000 && e.stepOnce() && !e.done; s++) { /* grow */ }
  const net: VeinNet = { x: e.x, y: e.y, z: e.z, parent: e.parent, sys: e.sys, joins: e.joins, links: e.links, points: e.points }
  const s: Settings = { ...DEFAULTS, segment: 1, clearance: 0.8, minRise: 45 }

  it('is drawn as grown while both are off, and while growth runs', () => {
    const plain = veinView(net, s)
    expect(plain.x).toBe(net.x)
    expect(veinView(net, { ...s, smoothLines: true, taper: true }, { settled: false }).segs).toEqual(plain.segs)
  })

  it('keeps every grown segment at Min rise or steeper as it smooths, where smoothing alone would make some flatter', () => {
    const held = veinView(net, { ...s, smoothLines: true })
    expect(held.x).not.toBe(net.x)
    const r = printReport(held.segs, held.grown, [0, 0])!
    expect(r.under).toBe(0)
    expect(r.flattest).toBeGreaterThanOrEqual(45 - 1e-6)
    // The same veins smoothed without Min rise's check: a few forks come out flatter.
    const loose = veinView(net, { ...s, smoothLines: true, minRise: 0 })
    expect(printReport(loose.segs, loose.grown, [0, 0])!.under).toBeGreaterThan(0)
    // Every point stays within half the edge clearance of where it grew.
    for (let v = 0; v < net.points; v++) expect(Math.hypot(held.x[v] - net.x[v], held.y[v] - net.y[v], held.z[v] - net.z[v])).toBeLessThanOrEqual(0.4 + 1e-9)
  })

  it('moves a vein on the surface at most a quarter of the tip width, so it stays half sunk in the skin', () => {
    const dom = new SurfaceDomain(vase())
    const placed = scatterSurface(dom, { count: 1500, placement: 'even', seed: 4, clearance: 1 })
    const roots = [0, 1, 2, 3].map(k => dom.root([30 * Math.cos(k * Math.PI / 2), 30 * Math.sin(k * Math.PI / 2), 6], 1)!)
    const sv = new Engine(dom, placed, { ...p, clearance: 1, minRise: 0 }, { roots })
    for (let k = 0; k < 3000 && sv.stepOnce() && !sv.done; k++) { /* grow */ }
    const sn: VeinNet = { x: sv.x, y: sv.y, z: sv.z, parent: sv.parent, sys: sv.sys, joins: sv.joins, links: sv.links, points: sv.points }
    const v = veinView(sn, { ...s, mode: 'surface', clearance: 1, minRise: 0, tipWidth: 0.8, smoothLines: true })
    let most = 0
    for (let i = 0; i < sv.points; i++) most = Math.max(most, Math.hypot(v.x[i] - sn.x[i], v.y[i] - sn.y[i], v.z[i] - sn.z[i]))
    expect(most).toBeGreaterThan(0.05)
    expect(most).toBeLessThanOrEqual(0.2 + 1e-9)
  })

  it('keeps the ends of loop joins where they grew, so loops stay closed', () => {
    const loops = new Engine(ball, a, { ...p, topology: 'closed', kill: 1.6, wiggle: 0.05, minRise: 0 }, { roots: [{ at: [0, 0, -13] }] })
    for (let k = 0; k < 3000 && loops.stepOnce() && !loops.done; k++) { /* grow */ }
    const ln: VeinNet = { x: loops.x, y: loops.y, z: loops.z, parent: loops.parent, sys: loops.sys, joins: loops.joins, links: loops.links, points: loops.points }
    const v = veinView(ln, { ...s, loops: true, tidy: false, minRise: 0, smoothLines: true })
    expect(loops.joins.length).toBeGreaterThan(20)
    let moved = 0
    for (let i = 0; i < loops.points; i++) if (v.x[i] !== ln.x[i]) moved++
    expect(moved).toBeGreaterThan(100)
    for (const j of loops.joins) expect([v.x[j], v.y[j], v.z[j]]).toEqual([ln.x[j], ln.y[j], ln.z[j]])
  })

  it('gives the exports what it draws: the OBJ centre lines at the smoothed points, and tubes closed in one piece', () => {
    const v = veinView(net, { ...s, smoothLines: true, taper: true })
    const moved = Array.from({ length: net.points }, (_, i) => i).find(i => v.x[i] !== net.x[i])!
    const obj = centreLines(v, ['A']).split('\n').filter(l => l.startsWith('v '))
    expect(obj).toContain(`v ${v.x[moved].toFixed(4)} ${v.y[moved].toFixed(4)} ${v.z[moved].toFixed(4)}`)
    expect(obj).not.toContain(`v ${net.x[moved].toFixed(4)} ${net.y[moved].toFixed(4)} ${net.z[moved].toFixed(4)}`)
    // Side branches start at their own width with the taper: thinner than the vein they leave.
    let thinner = 0
    for (let i = 0; i < v.grown; i++) if (v.segs[i * 8 + 6] < v.widths[e.parent[i + 1]] / 2 - 1e-9) thinner++
    expect(thinner).toBeGreaterThan(50)
    for (const style of ['subd', 'voxel'] as const) {
      const part = buildSkins(style, [{ name: 'Vessels', color: '#000000', segs: v.segs }], 1.6, 1).parts[0]
      expect(part.problems).toBe(0)
      expect(pieces(part.indices, part.positions.length / 3)).toBe(1)
    }
  })

  it('rounds more with more Amount and Iterations, never moving a point past the cap', () => {
    const moved = (smoothAmount: number, smoothPasses: number) => {
      const v = veinView(net, { ...s, smoothLines: true, smoothAmount, smoothPasses, minRise: 0 })
      let sum = 0, most = 0
      for (let i = 0; i < net.points; i++) { const d = Math.hypot(v.x[i] - net.x[i], v.y[i] - net.y[i], v.z[i] - net.z[i]); sum += d; most = Math.max(most, d) }
      return { mean: sum / net.points, most }
    }
    const little = moved(0.1, 1), usual = moved(0.45, 4), lots = moved(0.9, 30)
    expect(little.mean).toBeLessThan(usual.mean)
    expect(usual.mean).toBeLessThan(lots.mean)
    expect(lots.most).toBeLessThanOrEqual(0.4 + 1e-9)
  })

  // Nodes or ends, as sorted points.
  const sorted = (a: number[]) => { const out: string[] = []; for (let i = 0; i < a.length; i += 3) out.push(`${a[i]},${a[i + 1]},${a[i + 2]}`); return out.sort() }
  const shaping = { ...s, resample: true, spacing: 2, bevel: true, bevelSize: 0.5, bevelSegments: 3 }

  it('resamples and bevels the curves once growth pauses, keeping every node and end where it grew, and Min rise', () => {
    const plain = veinView(net, s), shaped = shapedView(plain, net, shaping)
    const before = curveNodes(plain), after = curveNodes(shaped)
    expect(before.nodes.length / 3).toBeGreaterThan(60)
    expect(sorted(after.nodes)).toEqual(sorted(before.nodes))
    expect(sorted(after.ends)).toEqual(sorted(before.ends))
    expect(shaped.shape!.corners).toBeGreaterThan(100)
    const r = printReport(shaped.segs, shaped.grown, [0, 0])!
    expect(r.under).toBe(0)
    expect(r.flattest).toBeGreaterThanOrEqual(45 - 1e-6)
    // Resample alone, at a longer spacing than the veins grew, makes fewer segments.
    const coarse = shapedView(plain, net, { ...s, resample: true, spacing: 3 })
    expect(coarse.count).toBeLessThan(plain.count * 0.75)
    // Every segment at a node is kept as it grew, so the forks keep their shape.
    const at = (v: typeof plain, nodes: Set<string>) => {
      const out: string[] = []
      for (let o = 0; o < v.count * 8; o += 8) {
        const a = `${v.segs[o]},${v.segs[o + 1]},${v.segs[o + 2]}`, b = `${v.segs[o + 3]},${v.segs[o + 4]},${v.segs[o + 5]}`
        if (nodes.has(a) || nodes.has(b)) out.push([a, b].sort().join('|'))
      }
      return out.sort()
    }
    const nodes = new Set(sorted(before.nodes))
    expect(at(coarse, nodes)).toEqual(at(plain, nodes))
    // The curves as they grew, to compare with; nothing shaped while growth runs, with both off, or interwoven.
    expect(shaped.original!.segs).toBe(plain.segs)
    expect(shapedView(plain, net, shaping, false)).toBe(plain)
    expect(shapedView(plain, net, s)).toBe(plain)
    expect(shapedView(plain, net, { ...shaping, systems: 2, coupling: 'interweave' })).toBe(plain)
  })

  it('gives the exports the shaped curves: the OBJ centre lines, and tubes closed in one piece', () => {
    const smooth = { ...shaping, smoothLines: true, spacing: 1.5, bevelSegments: 2 }
    const sm = veinView(net, smooth), shaped = shapedView(sm, net, smooth)
    // The curves as they grew, before Smooth centre lines moved them.
    const first = Array.from({ length: net.points }, (_, i) => i).find(i => e.parent[i] >= 0)!
    expect(Array.from(sm.original!.segs.slice(3, 6))).toEqual([net.x[first], net.y[first], net.z[first]])
    expect(shaped.original).toBe(sm.original)
    const obj = centreLines(shaped, ['A']).split('\n')
    expect(obj.filter(l => l.startsWith('l ')).length).toBe(shaped.count)
    const o = (shaped.grown >> 1) * 8
    expect(obj).toContain(`v ${shaped.segs[o].toFixed(4)} ${shaped.segs[o + 1].toFixed(4)} ${shaped.segs[o + 2].toFixed(4)}`)
    for (const style of ['subd', 'voxel'] as const) {
      const part = buildSkins(style, [{ name: 'Vessels', color: '#000000', segs: shaped.segs }], 1.6, 1).parts[0]
      expect(part.problems).toBe(0)
      expect(pieces(part.indices, part.positions.length / 3)).toBe(1)
    }
  })
})
