import { describe, expect, it } from 'vitest'
import { limitPositions, pipeNet, subdivide, type QuadNet } from './subd'
import { patchPoint, quadPatches, stepFile } from './step'

// A trunk with two arms, the segments sharing their end points exactly, as veins do.
function yNet(): QuadNet {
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
  return pipeNet(Float64Array.from(s)).net
}
const dist = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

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
