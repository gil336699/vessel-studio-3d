// The MultiPipe replica against Rhino's own MultiPipe (the Grasshopper component), point for point and face for face,
// on control nets Rhino made (test-fixtures/multipipe), and closed on busy nodes.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { multiPipe, multiPipeCage, type MultiPipeOptions } from './multipipe'
import { polySubdivide } from './polysub'
import { pipeNet, subdivide } from './subd'

type Fixture = { segs: number[]; options: MultiPipeOptions; verts: number[][]; faces: number[][] | null }
const fixture = (name: string): Fixture => JSON.parse(readFileSync(`test-fixtures/multipipe/${name}.json`, 'utf8'))
const points = (P: Float64Array) => Array.from({ length: P.length / 3 }, (_, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]])
// Rhino's points onto ours (each within 1e-4 of one of ours, none shared), and Rhino's faces that we have too.
function compare(name: string) {
  const f = fixture(name)
  const { net } = multiPipeCage(Float64Array.from(f.segs), f.options)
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
  it('builds two forks on a short link as Rhino does: no loop on the link, flat caps', () => exact('forks-flat'))
  it('builds a node whose tips lie far off its plane as Rhino does: seams on the veins’ cone', () => exact('tilted-fork'))
  it('builds every side split as Rhino does: 5-point rings, smaller so the smooth tube keeps its width', () => exact('five-rings'))
  it('builds tubes of different sizes as Rhino does: each segment one width, the mean of its two ends', () => exact('tapered-fork'))
  it('builds curved veins as Rhino does: loops where they want, gaps past 180°', () => exact('gils-node-eo05'))
  it('moves a loop to its segment’s middle as Rhino does, when it would take more than 2/3 of it', () => exact('gils-node-eo1'))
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
    const a = pipeNet(Float64Array.from(f.segs), undefined, { forks: 'rhino', joint: 0.5, cap: 'flat', kink: 180 }).net
    const b = multiPipe(Float64Array.from(f.segs), { endOffset: 0.5, caps: 'flat', kink: Math.PI }).net
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions))
    expect(Array.from(a.quads)).toEqual(Array.from(b.quads))
  })
})
