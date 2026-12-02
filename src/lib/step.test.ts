import { describe, expect, it } from 'vitest'
import { limitPositions, pipeNet, subdivide, type PipeOptions, type QuadNet } from './subd'
import { patchPoint, quadPatches, stepFile } from './step'

// A trunk with two arms, the segments sharing their end points exactly, as veins do.
function yNet(options: PipeOptions = {}): QuadNet {
  const s: number[] = []
  const line = (a: number[], b: number[], n: number, r: number) => {
    for (let i = 0; i < n; i++) {
      const p = a.map((x, d) => x + ((b[d] - x) * i) / n), q = a.map((x, d) => x + ((b[d] - x) * (i + 1)) / n)
      s.push(...p, ...q, r, r)
    }
  }
  line([0, 0, 0], [0, 0, 60], 6, 5)
  line([0, 0, 60], [-40, 0, 100], 5, 4)
  line([0, 0, 60], [40, 5, 105], 5, 4)
  return pipeNet(Float64Array.from(s), undefined, options).net
}
const dist = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
// Edges no quad uses the other way round: an open rim's, with Cap type None. [face, its edge k from corner k to k + 1]
function rimEdges(net: QuadNet): [number, number][] {
  const Q = net.quads, V = net.positions.length / 3, half = new Set<number>(), out: [number, number][] = []
  for (let f = 0; f < Q.length / 4; f++) for (let k = 0; k < 4; k++) half.add(Q[f * 4 + k] * V + Q[f * 4 + ((k + 1) & 3)])
  for (let f = 0; f < Q.length / 4; f++) for (let k = 0; k < 4; k++) if (!half.has(Q[f * 4 + ((k + 1) & 3)] * V + Q[f * 4 + k])) out.push([f, k])
  return out
}
// The middle of a patch's edge k, in its (u, v).
const MID = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]
// The STEP's B-spline surfaces, read back: each one's 16 control points, row by row.
function readPatches(text: string): number[][][] {
  const pts = new Map<string, number[]>()
  for (const m of text.matchAll(/^#(\d+)=CARTESIAN_POINT\('',\(([^)]*)\)\);$/gm)) pts.set(m[1], m[2].split(',').map(Number))
  return [...text.matchAll(/^#\d+=B_SPLINE_SURFACE_WITH_KNOTS\('',3,3,\((\(.*?\))\),/gm)].map(m => m[1].slice(1, -1).split('),(').flatMap(row => row.split(',').map(id => pts.get(id.slice(1))!)))
}

describe('STEP export (NURBS)', () => {
  it('is the Catmull–Clark surface exactly on regular quads, and a close fit by star points', () => {
    const net = yNet(), V = net.positions.length / 3, F = net.quads.length / 4
    const valence = new Uint32Array(V)
    for (const v of net.quads) valence[v]++
    const B = quadPatches(net), sub = subdivide(net), lim = limitPositions(sub)
    const FP = sub.positions.length / 3 - F // subdivide puts the face points last
    let regular = 0, worst = 0
    for (let f = 0; f < F; f++) {
      const centre = patchPoint(B, f, 0.5, 0.5), want = [lim[(FP + f) * 3], lim[(FP + f) * 3 + 1], lim[(FP + f) * 3 + 2]]
      const off = dist(centre, want)
      if ([0, 1, 2, 3].every(k => valence[net.quads[f * 4 + k]] === 4)) { regular++; expect(off).toBeLessThan(1e-9) }
      else worst = Math.max(worst, off)
    }
    expect(regular).toBeGreaterThan(F / 2)
    expect(worst).toBeGreaterThan(0)
    expect(worst).toBeLessThan(0.05 * 4) // within 5 % of the arms' radius
  })

  it('makes neighbouring patches meet exactly along every edge', () => {
    const net = yNet(), Q = net.quads, V = net.positions.length / 3, F = Q.length / 4, B = quadPatches(net)
    const CORNER = [[0, 0], [3, 0], [3, 3], [0, 3]], ROW = [[[1, 0], [2, 0]], [[3, 1], [3, 2]], [[2, 3], [1, 3]], [[0, 2], [0, 1]]]
    const at = (f: number, [i, j]: number[]) => Array.from(B.subarray(f * 48 + (i * 4 + j) * 3, f * 48 + (i * 4 + j) * 3 + 3))
    const row = (f: number, k: number) => [at(f, CORNER[k]), at(f, ROW[k][0]), at(f, ROW[k][1]), at(f, CORNER[(k + 1) & 3])]
    const half = new Map<number, [number, number]>()
    for (let f = 0; f < F; f++) for (let k = 0; k < 4; k++) half.set(Q[f * 4 + k] * V + Q[f * 4 + ((k + 1) & 3)], [f, k])
    let edges = 0
    for (let f = 0; f < F; f++) for (let k = 0; k < 4; k++) {
      const [g, j] = half.get(Q[f * 4 + ((k + 1) & 3)] * V + Q[f * 4 + k])!
      expect(row(g, j)).toEqual(row(f, k).reverse())
      edges++
    }
    expect(edges).toBe(F * 4)
  })

  it('writes one closed solid: a face a quad, every edge used once each way', () => {
    const net = yNet(), F = net.quads.length / 4
    const { chunks, length, stats } = stepFile([{ name: 'tubes', positions: net.positions, quads: net.quads }], 'Vessel Studio 3D', '2026-12-01T00:00:00'), text = chunks.join('')
    expect(length).toBe(text.length)
    expect(stats).toEqual({ faces: F, solids: 1, surfaces: 0 })
    expect(text.startsWith('ISO-10303-21;')).toBe(true)
    expect(text.trimEnd().endsWith('END-ISO-10303-21;')).toBe(true)
    expect(text.match(/=ADVANCED_FACE\(/g)?.length).toBe(F)
    expect(text.match(/=MANIFOLD_SOLID_BREP\(/g)?.length).toBe(1)
    const uses = new Map<string, string[]>()
    for (const m of text.matchAll(/ORIENTED_EDGE\('',\*,\*,(#\d+),(\.[TF]\.)\)/g)) uses.set(m[1], [...(uses.get(m[1]) ?? []), m[2]])
    expect(uses.size).toBe((F * 4) / 2)
    for (const flags of uses.values()) expect(flags.sort()).toEqual(['.F.', '.T.'])
    const ids = [...text.matchAll(/^#(\d+)=/gm)].map(m => +m[1])
    expect(ids).toEqual(ids.map((_, i) => i + 1))
  })

  it('turns the faces of a net that is inside out, and writes the same file every time', () => {
    const net = yNet(), flipped = Uint32Array.from(net.quads)
    for (let f = 0; f < flipped.length; f += 4) [flipped[f + 1], flipped[f + 3]] = [flipped[f + 3], flipped[f + 1]]
    const out = stepFile([{ name: 'tubes', positions: net.positions, quads: flipped }], 'p', 'x').chunks.join('')
    expect(out.match(/=ADVANCED_FACE\([^;]*\.F\.\);/g)?.length).toBe(net.quads.length / 4)
    const a = stepFile([{ name: 'tubes', positions: net.positions, quads: net.quads }], 'p', 'x').chunks.join('')
    expect(stepFile([{ name: 'tubes', positions: net.positions, quads: net.quads }], 'p', 'x').chunks.join('')).toBe(a)
    expect(a.match(/=ADVANCED_FACE\([^;]*\.T\.\);/g)?.length).toBe(net.quads.length / 4)
  })

  it('ends each open rim on the rim’s own curve, where the STL ends (Cap type None)', () => {
    // Subdividing once puts a point at the middle of each edge (child quad f·4 + k's second corner); on a rim its limit
    // is the middle of the rim's curve, so the patch's edge must pass there.
    const net = yNet({ cap: 'none' }), B = quadPatches(net), sub = subdivide(net), lim = limitPositions(sub), rim = rimEdges(net)
    expect(net.open).toBe(true)
    expect(rim.length).toBe(12) // three open ends of four edges
    for (const [f, k] of rim) {
      const mid = sub.quads[(f * 4 + k) * 4 + 1]
      expect(dist(patchPoint(B, f, MID[k][0], MID[k][1]), lim.subarray(mid * 3, mid * 3 + 3))).toBeLessThan(1e-9)
    }
  })

  it('makes a regular quad on an open rim the subdivision surface exactly, as one in the middle of a tube', () => {
    const net = yNet({ cap: 'none' }), Q = net.quads, V = net.positions.length / 3, B = quadPatches(net)
    const sub = subdivide(net), lim = limitPositions(sub), sub2 = subdivide(sub), lim2 = limitPositions(sub2)
    const valence = new Uint32Array(V), onRim = new Uint8Array(V)
    for (const v of Q) valence[v]++
    for (const [f, k] of rimEdges(net)) onRim[Q[f * 4 + k]] = onRim[Q[f * 4 + ((k + 1) & 3)]] = 1
    const faces = new Set(rimEdges(net).map(([f]) => f))
    let regular = 0
    for (const f of faces) {
      if (![0, 1, 2, 3].every(k => valence[Q[f * 4 + k]] === (onRim[Q[f * 4 + k]] ? 2 : 4))) continue
      regular++
      // Its centre is where the face's own subdivision point goes in the limit (child quad f·4's third corner), and
      // (0.75, 0.25) where the point at the centre of its quarter by corner 1 goes, a level further down.
      const centre = sub.quads[f * 16 + 2], quarter = sub2.quads[(f * 4 + 1) * 16 + 2]
      expect(dist(patchPoint(B, f, 0.5, 0.5), lim.subarray(centre * 3, centre * 3 + 3))).toBeLessThan(1e-9)
      expect(dist(patchPoint(B, f, 0.75, 0.25), lim2.subarray(quarter * 3, quarter * 3 + 3))).toBeLessThan(1e-9)
    }
    expect(regular).toBe(12)
  })

  it('writes those rims into the file, as the export passes the net on', () => {
    const net = yNet({ cap: 'none' }), B = quadPatches(net)
    const { chunks, stats } = stepFile([{ name: 'tubes', ...net }], 'p', 'x')
    expect(stats).toEqual({ faces: net.quads.length / 4, solids: 0, surfaces: 1 })
    const read = readPatches(chunks.join(''))
    expect(read.length).toBe(net.quads.length / 4)
    let worst = 0
    read.forEach((cp, f) => cp.forEach((p, i) => { worst = Math.max(worst, dist(p, B.subarray(f * 48 + i * 3, f * 48 + i * 3 + 3))) }))
    expect(worst).toBeLessThan(1e-5) // written to 5 decimals
  })

  it('keeps solids and surfaces in the representations AP214 has for each', () => {
    // A ring (no free end: closed, a solid) and a chain (two open ends: a surface), with Cap type None.
    const segs: number[] = []
    for (let i = 0; i < 24; i++) {
      const a = (2 * Math.PI * i) / 24, b = (2 * Math.PI * ((i + 1) % 24)) / 24
      segs.push(50 * Math.cos(a), 50 * Math.sin(a), 0, 50 * Math.cos(b), 50 * Math.sin(b), 0, 6, 6)
    }
    for (let i = 0; i < 10; i++) segs.push(200 + 10 * i, 0, 0, 210 + 10 * i, 0, 0, 6, 6)
    const net = pipeNet(Float64Array.from(segs), undefined, { cap: 'none' }).net
    const { chunks, stats } = stepFile([{ name: 'tubes', ...net }], 'p', 'x'), text = chunks.join('')
    expect(stats.solids).toBe(1)
    expect(stats.surfaces).toBe(1)
    const line = new Map([...text.matchAll(/^#(\d+)=(.*);$/gm)].map(m => [m[1], m[2]]))
    const kind = (id: string) => /^\(?([A-Z0-9_]+)/.exec(line.get(id.replace('#', ''))!)![1]
    const items = (body: string) => /^[A-Z_]+\('',\(([^)]*)\)/.exec(body)![1].split(',').map(kind).filter(k => k !== 'AXIS2_PLACEMENT_3D')
    const reps = [...line.values()].filter(b => /^[A-Z_]*SHAPE_REPRESENTATION\(/.test(b))
    expect(reps.map(b => /^[A-Z_]+/.exec(b)![0]).sort()).toEqual(['ADVANCED_BREP_SHAPE_REPRESENTATION', 'MANIFOLD_SURFACE_SHAPE_REPRESENTATION', 'SHAPE_REPRESENTATION'])
    expect(items(reps.find(b => b.startsWith('ADVANCED_BREP'))!)).toEqual(['MANIFOLD_SOLID_BREP'])
    expect(items(reps.find(b => b.startsWith('MANIFOLD_SURFACE'))!)).toEqual(['SHELL_BASED_SURFACE_MODEL'])
    // The part's shape is the plain one, and both are related to it.
    const shape = /^SHAPE_DEFINITION_REPRESENTATION\(#\d+,#(\d+)\)$/.exec([...line.values()].find(b => b.startsWith('SHAPE_DEFINITION_REPRESENTATION('))!)![1]
    expect(kind(shape)).toBe('SHAPE_REPRESENTATION')
    const related = [...line.values()].filter(b => b.startsWith('SHAPE_REPRESENTATION_RELATIONSHIP(')).map(b => /,#(\d+),#(\d+)\)$/.exec(b)!)
    expect(related.map(m => m[2])).toEqual([shape, shape])
    expect(related.map(m => kind(m[1])).sort()).toEqual(['ADVANCED_BREP_SHAPE_REPRESENTATION', 'MANIFOLD_SURFACE_SHAPE_REPRESENTATION'])
  })

  it('writes a shared-seam fork (Forks: Shared) as one closed solid', () => {
    const s: number[] = []
    const line = (a: number[], b: number[], n: number, r: number) => { for (let i = 0; i < n; i++) s.push(...a.map((x, d) => x + ((b[d] - x) * i) / n), ...a.map((x, d) => x + ((b[d] - x) * (i + 1)) / n), r, r) }
    line([0, 0, 0], [0, 0, 20], 20, 2); line([0, 0, 20], [8, 0, 34], 16, 1.4); line([0, 0, 20], [-8, 0, 34], 16, 1.4)
    const { net, stats: pipe } = pipeNet(Float64Array.from(s), undefined, { joint: 0.5, forks: 'seam' })
    expect(pipe.seams).toBe(1)
    const { chunks, stats } = stepFile([{ name: 'tubes', ...net }], 'p', 'x'), text = chunks.join('')
    expect(stats).toEqual({ faces: net.quads.length / 4, solids: 1, surfaces: 0 })
    const uses = new Map<string, string[]>()
    for (const m of text.matchAll(/ORIENTED_EDGE\('',\*,\*,(#\d+),(\.[TF]\.)\)/g)) uses.set(m[1], [...(uses.get(m[1]) ?? []), m[2]])
    for (const flags of uses.values()) expect(flags.sort()).toEqual(['.F.', '.T.'])
  })

  it('refuses a point that isn’t a finite number, and writes very large ones as STEP reals', () => {
    const net = pipeNet(Float64Array.from([0, 0, 0, 10, 0, 0, 1, 1]), undefined, {}).net
    const bad = Float64Array.from(net.positions); bad[4] = NaN
    expect(() => stepFile([{ name: 'tubes', positions: bad, quads: net.quads }], 'p', 'x')).toThrow(/finite/)
    const huge = Float64Array.from(net.positions, (v, i) => (i % 3 === 0 ? v + 2e21 : v))
    const text = stepFile([{ name: 'tubes', positions: huge, quads: net.quads }], 'p', 'x').chunks.join('')
    expect(text).not.toMatch(/NaN|\de[+-]/)
    expect(text).toMatch(/\b2\.E\+21\b/)
  })

  it('writes a big file in chunks of lines that join into one whole file', () => {
    // A vein of 600 segments: about 2,400 faces, over 20,000 lines.
    const segs: number[] = []
    for (let i = 0; i < 600; i++) segs.push(i, Math.sin(i / 9) * 4, 0, i + 1, Math.sin((i + 1) / 9) * 4, 0, 1, 1)
    const net = pipeNet(Float64Array.from(segs), undefined, {}).net
    const { chunks, length } = stepFile([{ name: 'tubes', positions: net.positions, quads: net.quads }], 'p', 'x')
    expect(chunks.length).toBeGreaterThan(1)
    const text = chunks.join('')
    expect(text.length).toBe(length)
    expect(chunks.every(c => c.endsWith('\n'))).toBe(true)
    expect(text.startsWith('ISO-10303-21;')).toBe(true)
    expect(text.endsWith('END-ISO-10303-21;\n')).toBe(true)
    const ids = new Set([...text.matchAll(/^#(\d+)=/gm)].map(m => m[1]))
    expect([...text.matchAll(/#(\d+)/g)].every(m => ids.has(m[1]))).toBe(true)
  })
})
