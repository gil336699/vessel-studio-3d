// The MultiPipe replica against Rhino's own MultiPipe (the Grasshopper component), point for point and face for face,
// on control nets Rhino made (test-fixtures/multipipe), and closed on busy nodes.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { multiPipe, multiPipeCage, type MultiPipeOptions } from './multipipe'
import { polySubdivide } from './polysub'
import { limitPositions, pipeNet, RHINO_PIPE, rhinoOptions, skinNet, subdivide } from './subd'
import { quadPatches } from './step'
import { splineCurves } from './splinecurves'

type Fixture = { segs: number[]; options: MultiPipeOptions; verts: number[][]; faces: number[][] | null; limit?: number[][] | null }
const fixture = (name: string): Fixture => JSON.parse(readFileSync(`test-fixtures/multipipe/${name}.json`, 'utf8'))
const points = (P: Float64Array) => Array.from({ length: P.length / 3 }, (_, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]])
// Rhino's points onto ours (each within 1e-4 of one of ours, none shared), and Rhino's faces that we have too.
function compare(name: string, prepare = (segs: Float64Array) => segs) {
  const f = fixture(name)
  const { net } = multiPipeCage(prepare(Float64Array.from(f.segs)), f.options)
  const ours = points(net.positions)
  const map = f.verts.map(p => ours.findIndex(q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-4))
  const key = (face: number[]) => [...face].sort((a, b) => a - b).join(',')
  const have = new Set(net.faces.map(key))
  const faces = f.faces ? f.faces.filter(face => face.every(i => map[i] >= 0) && have.has(key(face.map(i => map[i])))).length : 0
  return { rhino: f.verts.length, ours: ours.length, matched: map.filter(i => i >= 0).length, unique: new Set(map).size, faces, rhinoFaces: f.faces?.length ?? 0, ourFaces: net.faces.length }
}
const exact = (name: string) => {
  const c = compare(name)
  expect(c.ours).toBe(c.rhino)
  expect(c.matched).toBe(c.rhino)
  expect(c.unique).toBe(c.rhino)
  expect(c.ourFaces).toBe(c.rhinoFaces)
  expect(c.faces).toBe(c.rhinoFaces)
}

describe('MultiPipe as Rhino builds it', () => {
  it('builds a Y as Rhino does: a pole node and round caps', () => exact('y-round'))
  it('builds four veins at a point as Rhino does: a hull node, each tip tube turned to its mouth', () => exact('four-open'))
  it('builds four veins whose corners fuse into two poles as Rhino does: poles where fusing put them, seams toward the corners before fusing', () => exact('lune-node'))
  it('places a side point from its edge’s two corners as they were before fusing, as Rhino does', () => exact('fused-sides'))
  it('splits a side as Rhino does: only where its point lies more than ρ from both its corners', () => {
    exact('split-short')
    exact('split-many')
  })
  it('fuses hull corners as Rhino does: vein by vein, clockwise round each from its first-listed neighbour, at midpoints', () => {
    exact('fuse-chain')
    exact('fuse-chain7')
    exact('fuse-order')
    exact('fuse-walk')
    exact('fuse-walk8')
  })
  it('keeps a side point next to a fused corner as Rhino does, only when that corner’s face runs clockwise in the veins’ order', () => {
    exact('split-fused-order')
    exact('split-fused-out')
  })
  it('builds four veins within 0.001 of a plane as flat, as Rhino’s plane fit does: each seam at the height of the vein before it', () => {
    exact('near-flat')
    exact('near-flat-cone')
  })
  it('builds two forks on a short link as Rhino does: no loop on the link, flat caps', () => exact('forks-flat'))
  it('builds a node whose tips lie far off its plane as Rhino does: seams on the veins’ cone', () => exact('tilted-fork'))
  it('builds every side split as Rhino does: 5-point rings, smaller so the smooth tube keeps its width', () => exact('five-rings'))
  it('builds tubes of different sizes as Rhino does: each segment one width, the mean of its two ends', () => exact('tapered-fork'))
  it('builds curved veins as Rhino does: loops where they want, gaps past 180°', () => exact('gils-node-eo05'))
  it('moves a loop to its segment’s middle as Rhino does, when it would take more than 2/3 of it', () => exact('gils-node-eo1'))
  it('builds grown veins as Rhino does: rings at bending points turned along the bend', () => exact('grown-bends'))
  it('turns a fork’s loop next to a bending point as Rhino does: halfway between the mouth and that point’s ring', () => exact('grown-loop'))
  it('pairs that loop’s mouth and ring as Rhino does: the points nearest seen along the tube, a pole before a seam nearer in angle', () => {
    exact('grown-farloop')
    exact('grown-farloop2')
  })
  it('builds 4-point rings along a vein with points, out of a 5-point mouth, as Rhino does, but for that band’s 2 faces', () => {
    const c = compare('grown-five')
    expect([c.ours, c.matched, c.unique]).toEqual([c.rhino, c.rhino, c.rhino])
    expect(c.ourFaces).toBe(c.rhinoFaces)
    expect(c.faces).toBeGreaterThanOrEqual(c.rhinoFaces - 2)
  })
  it('builds an attractor lattice as Rhino does: a size at every point, flat caps', () => exact('lattice-attractor'))
  it('builds grown veins splined for MultiPipe as Rhino does from the same curves', () => {
    const c = compare('grown-spline', segs => splineCurves(segs))
    expect([c.ours, c.matched, c.unique, c.ourFaces, c.faces]).toEqual([c.rhino, c.rhino, c.rhino, c.rhinoFaces, c.rhinoFaces])
  })
  it('builds a tree with 4-vein forks, Segment and StrutSize as Rhino does, but for one band’s two triangles', () => {
    const c = compare('tree-segment')
    expect([c.ours, c.matched, c.unique]).toEqual([c.rhino, c.rhino, c.rhino])
    expect(c.ourFaces).toBe(c.rhinoFaces)
    expect(c.faces).toBeGreaterThanOrEqual(c.rhinoFaces - 2)
  })
  it('gives a ring at a point of a curve that point’s own size', () => {
    const f = fixture('sized-curve')
    const ours = points(multiPipeCage(Float64Array.from(f.segs), f.options).net.positions)
    expect(ours.length).toBe(f.verts.length)
    for (const p of f.verts) expect(Math.min(...ours.map(q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])))).toBeLessThan(1e-4)
  })
  it('builds a CubeFit node as Rhino does: a cube turned to fit a straight pair and a 60° branch', () => exact('cube-tee60'))
  it('builds no cube where a vein is too far off square for CubeFit', () => exact('cube-too-far'))
  it('builds CubeFit corners, square bends and 3D tees as Rhino does, closing the faces no vein uses', () => { exact('cube-corner'); exact('cube-bend'); exact('cube-tee3d') })
  it('spreads SizePoints’ sizes as Rhino does: 20 rounds of neighbours’ means from the nearest given size', () => { exact('sizes-ends'); exact('sizes-mid') })
  it('places a node’s loop as Rhino does: none, in the middle, where it wants, or one for two', () => {
    const { cases } = JSON.parse(readFileSync('test-fixtures/multipipe/loops.json', 'utf8')) as { cases: { fam: string; side: number; eo: number; L: number; loops: number[] }[] }
    for (const c of cases) {
      const a = (c.side * Math.PI) / 180, L = c.L
      const lines: number[][][] = [[[0, 0, 0], [10 * Math.cos(a), 10 * Math.sin(a), 0]], [[0, 0, 0], [10 * Math.cos(a), -10 * Math.sin(a), 0]], [[0, 0, 0], [L, 0, 0]]]
      if (c.fam === 'np5') lines.push([[L, 0, 0], [L + 10 * Math.cos(Math.PI / 36), 10 * Math.sin(Math.PI / 36), 0]])
      if (c.fam === 'nn') lines.push([[L, 0, 0], [L + 5, 5 * Math.sqrt(3), 0]], [[L, 0, 0], [L + 5, -5 * Math.sqrt(3), 0]])
      const { net } = multiPipeCage(Float64Array.from(lines.flatMap(([p, q]) => [...p, ...q, 0.5, 0.5])), { endOffset: c.eo, caps: 'none' })
      const at = new Map<string, number>()
      points(net.positions).forEach(p => { if (p[0] > 1e-3 && p[0] < L - 1e-3 && Math.abs(Math.hypot(p[1], p[2]) - 0.75) < 2e-3) at.set(p[0].toFixed(3), (at.get(p[0].toFixed(3)) ?? 0) + 1) })
      const ours = [...at].filter(([, n]) => n >= 4).map(([x]) => +x).sort((x, y) => x - y)
      expect({ ...c, loops: ours.map(x => Math.round(x * 100) / 100) }).toEqual({ ...c, loops: c.loops.map(x => Math.round(x * 100) / 100) })
    }
  })
})

describe('MultiPipe’s smooth surface as Rhino’s', () => {
  // Each control point's limit point (where the smooth surface passes it) against Rhino's SubD SurfacePoint: how many
  // are more than 1e-5 mm apart.
  const apart = (name: string) => {
    const f = fixture(name)
    const { net } = multiPipeCage(Float64Array.from(f.segs), f.options)
    const lim = limitPositions(polySubdivide(net)), ours = points(net.positions)
    return f.verts.filter((c, k) => {
      const i = ours.findIndex(q => Math.hypot(c[0] - q[0], c[1] - q[1], c[2] - q[2]) < 1e-4), s = f.limit![k]
      return Math.hypot(lim[i * 3] - s[0], lim[i * 3 + 1] - s[1], lim[i * 3 + 2] - s[2]) > 1e-5
    }).length
  }
  for (const name of ['y-round', 'four-open', 'tilted-fork', 'five-rings', 'tapered-fork', 'gils-node-eo05', 'gils-node-eo1', 'cube-tee60', 'cube-corner', 'sizes-ends'])
    it(`passes every control point where Rhino’s does: ${name}`, () => expect(apart(name)).toBe(0))
  it('keeps a flat cap flat with a sharp rim, as Rhino’s crease does', () => expect(apart('forks-flat')).toBe(0))
  it('passes the tree’s control points where Rhino’s does but by the one band', () => expect(apart('tree-segment')).toBeLessThanOrEqual(5))
  it('writes a flat cap’s rim to STEP as a sharp edge both sides end on', () => {
    const f = fixture('forks-flat')
    const net = multiPipe(Float64Array.from(f.segs), f.options).net
    expect(net.creases?.length).toBeGreaterThan(0)
    const patches = quadPatches(net), Q = net.quads, V = net.positions.length / 3
    const sharp = new Set<number>()
    for (let c = 0; c < net.creases!.length; c += 2) { sharp.add(net.creases![c] * V + net.creases![c + 1]); sharp.add(net.creases![c + 1] * V + net.creases![c]) }
    // Each crease edge's two faces: the boundary rows of their patches along it are the same four points.
    const rows = new Map<number, number[][][]>()
    const rowOf = (f: number, k: number) => {
      const ij = [[[0, 0], [1, 0], [2, 0], [3, 0]], [[3, 0], [3, 1], [3, 2], [3, 3]], [[3, 3], [2, 3], [1, 3], [0, 3]], [[0, 3], [0, 2], [0, 1], [0, 0]]][k]
      return ij.map(([i, j]) => Array.from(patches.subarray(f * 48 + (i * 4 + j) * 3, f * 48 + (i * 4 + j) * 3 + 3)))
    }
    for (let f = 0; f < Q.length / 4; f++) for (let k = 0; k < 4; k++) {
      const a = Q[f * 4 + k], b = Q[f * 4 + ((k + 1) & 3)]
      if (!sharp.has(a * V + b)) continue
      const key = Math.min(a, b) * V + Math.max(a, b), row = rowOf(f, k)
      ;(rows.get(key) ?? rows.set(key, []).get(key)!).push(a < b ? row : row.reverse())
    }
    expect(rows.size).toBeGreaterThan(0)
    const P = net.positions, at = (i: number) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]
    for (const [key, [r1, r2]] of rows) {
      for (let q = 0; q < 4; q++) expect(Math.hypot(r1[q][0] - r2[q][0], r1[q][1] - r2[q][1], r1[q][2] - r2[q][2])).toBeLessThan(1e-9)
      // And that edge is the crease's own cubic: its inner points a third and two thirds along the crease edge.
      const pa = at(Math.floor(key / V)), pb = at(key % V)
      for (const [q, t] of [[1, 1 / 3], [2, 2 / 3]] as const) expect(Math.hypot(...[0, 1, 2].map(d => r1[q][d] - (pa[d] + (pb[d] - pa[d]) * t)))).toBeLessThan(1e-9)
    }
  })
})

describe('Forks: Rhino’s sizes', () => {
  it('gives a gradient a SizePoint at every point, sized evenly along its axis', () => {
    const segs = Float64Array.from([0, -2, 1, 5, 4, 3, 0.5, 0.5, 5, 4, 3, 10, 0, 0, 0.5, 0.5])
    const o = rhinoOptions(segs, { ...RHINO_PIPE, sizes: 'gradient', axis: 'x', from: 0.3, to: 0.9 }, 'round')
    expect(o.sizePoints!.points).toEqual([0, -2, 1, 5, 4, 3, 10, 0, 0])
    expect(o.sizePoints!.sizes.map(x => Math.round(x * 1e9) / 1e9)).toEqual([0.3, 0.6, 0.9])
    expect(rhinoOptions(segs, { ...RHINO_PIPE, sizes: 'one', nodeSize: 0.7 }, 'none')).toMatchObject({ nodeSize: 0.7, caps: 'none' })
    expect(rhinoOptions(segs, RHINO_PIPE, 'flat').nodeSize).toBeUndefined()
  })
})

describe('MultiPipe nets', () => {
  // A net is closed when every edge is used once each way.
  const closed = (faces: number[][]) => {
    const used = new Map<string, number>()
    for (const f of faces) for (let k = 0; k < f.length; k++) { const e = `${f[k]}>${f[(k + 1) % f.length]}`; used.set(e, (used.get(e) ?? 0) + 1) }
    return [...used].every(([e, n]) => { const [a, b] = e.split('>'); return n === 1 && used.get(`${b}>${a}`) === 1 })
  }
  it('closes round busy nodes of 4 to 8 veins, every mouth edge shared once each way', () => {
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let n = 0; n < 60; n++) {
      const k = 4 + (n % 5), segs: number[] = []
      for (let i = 0; i < k; i++) {
        const z = 2 * rnd() - 1, t = 2 * Math.PI * rnd(), s = Math.sqrt(1 - z * z)
        segs.push(0, 0, 0, 8 * s * Math.cos(t), 8 * s * Math.sin(t), 8 * z, 0.5, 0.5)
      }
      expect(closed(multiPipeCage(Float64Array.from(segs), { endOffset: 1, caps: 'round' }).net.faces)).toBe(true)
    }
  })
  it('is closed and faces outward with caps, and quads after one step', () => {
    for (const name of ['y-round', 'four-open', 'gils-node-eo1', 'tree-segment']) {
      const f = fixture(name)
      const { net } = multiPipeCage(Float64Array.from(f.segs), { ...f.options, caps: 'round' })
      expect(closed(net.faces)).toBe(true)
      const quads = multiPipe(Float64Array.from(f.segs), { ...f.options, caps: 'round' }).net
      expect(quads.quads.length % 4).toBe(0)
    }
  })
  it('steps a net of quads exactly as subdivide does', () => {
    const f = fixture('gils-node-eo1')
    const q = pipeNet(Float64Array.from(f.segs)).net
    const faces = Array.from({ length: q.quads.length / 4 }, (_, i) => Array.from(q.quads.subarray(i * 4, i * 4 + 4)))
    const a = polySubdivide({ positions: q.positions, faces }), b = subdivide(q)
    expect(Array.from(a.quads)).toEqual(Array.from(b.quads))
    expect(Math.max(...Array.from(a.positions, (x, i) => Math.abs(x - b.positions[i])))).toBeLessThan(1e-12)
  })
  it('is what Smooth tubes build with Forks: Rhino', () => {
    const f = fixture('forks-flat')
    const rhino = { sizes: 'veins' as const, nodeSize: 0.5, axis: 'x' as const, from: 0.5, to: 1, endOffset: 0.5, strutSize: 1.2, segment: 1, kink: 0.6, cubeFit: 1, curves: 'grown' as const, spacing: 2.4 }
    const a = pipeNet(Float64Array.from(f.segs), undefined, { forks: 'rhino', cap: 'flat', rhino }).net
    const b = multiPipe(Float64Array.from(f.segs), { endOffset: 0.5, caps: 'flat', strutSize: 1.2, segment: 1, kink: 0.6, cubeFit: 1 }).net
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions))
    expect(Array.from(a.quads)).toEqual(Array.from(b.quads))
  })
  it('splines the curves for MultiPipe first with Curves: Spline, its default', () => {
    const f = fixture('grown-spline'), segs = Float64Array.from(f.segs)
    expect(RHINO_PIPE.curves).toBe('spline')
    const a = pipeNet(segs, undefined, { forks: 'rhino', cap: 'round', rhino: RHINO_PIPE }).net
    const b = multiPipe(splineCurves(segs, { spacing: RHINO_PIPE.spacing, turn: 15, kink: RHINO_PIPE.kink }), { ...f.options }).net
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions))
    expect(Array.from(a.quads)).toEqual(Array.from(b.quads))
    expect(a.positions.length).toBeLessThan(multiPipe(segs, { ...f.options }).net.positions.length)
  })

  it('leaves a node as Rhino builds it where Rhino reaches past 6 ρ, two veins nearly side by side', () => exact('reach-past-6'))

  it('builds no spike where two veins leave a node side by side or a vein folds back (a Voronoi lattice in a box)', () => {
    // Remesh Studio 1.4.0's Inside lattice of a 50 × 35 × 25 mm box, struts cut 1 mm inside, untidied. Before the cap on
    // a node's reach, two struts 0.2 mm apart at their cut ends made a 36 mm cone, 13 mm out of the box.
    const f = JSON.parse(readFileSync(new URL('../../test-fixtures/multipipe-voronoi-box.json', import.meta.url), 'utf8')) as { segs: number[]; box: number[] }
    const segs = Float64Array.from(f.segs)
    const P = skinNet(pipeNet(segs, undefined, { cap: 'round', forks: 'rhino', rhino: { ...RHINO_PIPE, sizes: 'veins', curves: 'grown' } }).net, 1).positions
    let out = 0
    for (let q = 0; q < P.length; q += 3) out = Math.max(out, -P[q], P[q] - f.box[0], -P[q + 1], P[q + 1] - f.box[1], -P[q + 2], P[q + 2] - f.box[2])
    // Struts end 1 mm inside with round ends of up to 0.85 mm, a little more where a tip's cap leans, and a seam between
    // struts nearly side by side reaches 8 ρ, as far as Rhino's own nodes go: 1.5 mm out (13.4 mm with no cap, 2.6 at
    // 10 ρ). Nothing far out.
    expect(out).toBeLessThan(2)
  })
})

