// The OBJ SubD net: one object for each system, and every face's corners the vertices of its own net, numbered on
// from the systems before it.
import { describe, expect, it } from 'vitest'
import { meshObj, subdNetObj } from './exports'
import { edgeProblems } from './mesh'
import { skinNet } from './subd'
import { pipeNet } from './subd'

const tube = (x: number, r: number) => pipeNet(Float64Array.from([x, 0, 0, x, 10, 0, r, r, x, 10, 0, x, 20, 0, r, r])).net

describe('OBJ SubD net', () => {
  it('numbers each system’s faces from its own vertices', () => {
    const a = tube(0, 1), b = tube(30, 0.5)
    const text = subdNetObj([{ name: 'System A', ...a }, { name: 'System B', ...b }])
    const lines = text.trim().split('\n')
    expect(lines.filter(l => l.startsWith('o ')).map(l => l.slice(2))).toEqual(['System_A', 'System_B'])
    const v = lines.filter(l => l.startsWith('v ')).map(l => l.slice(2).split(' ').map(Number))
    expect(v.length).toBe((a.positions.length + b.positions.length) / 3)
    // The faces after "o System_B" use only B's vertices, which sit round x = 30.
    const at = lines.indexOf('o System_B')
    const faces = (from: number, to: number) => lines.slice(from, to).filter(l => l.startsWith('f ')).map(l => l.slice(2).split(' ').map(Number))
    const fa = faces(0, at), fb = faces(at, lines.length)
    expect(fa.length).toBe(a.quads.length / 4)
    expect(fb.length).toBe(b.quads.length / 4)
    const nA = a.positions.length / 3
    for (const f of fa) for (const i of f) { expect(i).toBeGreaterThanOrEqual(1); expect(i).toBeLessThanOrEqual(nA) }
    for (const f of fb) for (const i of f) { expect(i).toBeGreaterThan(nA); expect(i).toBeLessThanOrEqual(v.length); expect(Math.abs(v[i - 1][0] - 30)).toBeLessThan(2) }
  })
})

describe('OBJ mesh', () => {
  it('writes the closed tubes as triangles, each part an object numbered from its own vertices', async () => {
    const vein = (y: number) => Float64Array.from(Array.from({ length: 10 }, (_, k) => [k, y, 0, k + 1, y, 0, 0.5, 0.5]).flat())
    const parts = [0, 3].map((y, i) => ({ name: `System ${'AB'[i]}`, ...skinNet(pipeNet(vein(y)).net, 1) }))
    const text = await meshObj(parts).text()
    const objects = text.split('\n').filter(l => l.startsWith('o '))
    expect(objects).toEqual(['o System_A', 'o System_B'])
    // Read back: every vertex, then every face, one-based across the whole file.
    const v = text.split('\n').filter(l => l.startsWith('v ')).length
    const f = text.split('\n').filter(l => l.startsWith('f ')).map(l => l.slice(2).split(' ').map(n => Number(n) - 1))
    expect(v).toBe(parts.reduce((n, p) => n + p.positions.length / 3, 0))
    expect(f.length).toBe(parts.reduce((n, p) => n + p.indices.length / 3, 0))
    expect(Math.max(...f.flat())).toBe(v - 1)
    expect(edgeProblems(f.flat())).toBe(0)
    // The second object's faces use only its own vertices.
    const first = parts[0].positions.length / 3
    expect(Math.min(...f.slice(parts[0].indices.length / 3).flat())).toBe(first)
  })
})
