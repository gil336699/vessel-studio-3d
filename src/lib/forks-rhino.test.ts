// Forks: Rhino in the app is hippo-pipe's MultiPipe (vendor/hippo-pipe, whose own tests check it against Rhino's nets):
// Smooth tubes build exactly what hippo-pipe builds from the same settings, and no spike where struts meet side by side.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { multiPipe, rhinoPipe, splineCurves } from '../../vendor/hippo-pipe/src'
import { pipeNet, RHINO_PIPE, skinNet } from './subd'

const fixture = (name: string) => JSON.parse(readFileSync(`vendor/hippo-pipe/test-fixtures/multipipe/${name}.json`, 'utf8')) as { segs: number[]; options: Record<string, unknown> }

describe('Forks: Rhino', () => {
  it('builds what hippo-pipe’s MultiPipe builds from the same settings', () => {
    const f = fixture('forks-flat')
    const rhino = { sizes: 'veins' as const, nodeSize: 0.5, axis: 'x' as const, from: 0.5, to: 1, endOffset: 0.5, strutSize: 1.2, segment: 1, kink: 0.6, cubeFit: 1, curves: 'grown' as const, spacing: 2.4 }
    const a = pipeNet(Float64Array.from(f.segs), undefined, { forks: 'rhino', cap: 'flat', rhino }).net
    const b = multiPipe(Float64Array.from(f.segs), { endOffset: 0.5, caps: 'flat', strutSize: 1.2, segment: 1, kink: 0.6, cubeFit: 1 }).net
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions))
    expect(Array.from(a.quads)).toEqual(Array.from(b.quads))
  })

  it('splines the curves first with Curves: Spline, its default, as hippo-pipe’s rhinoPipe does', () => {
    const f = fixture('grown-spline'), segs = Float64Array.from(f.segs)
    expect(RHINO_PIPE.curves).toBe('spline')
    const a = pipeNet(segs, undefined, { forks: 'rhino', cap: 'round', rhino: RHINO_PIPE }).net
    const b = multiPipe(splineCurves(segs, { spacing: RHINO_PIPE.spacing, turn: 15, kink: RHINO_PIPE.kink }), { ...f.options }).net
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions))
    expect(Array.from(a.quads)).toEqual(Array.from(b.quads))
    expect(Array.from(rhinoPipe(segs, RHINO_PIPE, 'round').net.positions)).toEqual(Array.from(a.positions))
  })

  it('builds no spike where struts leave a node side by side (a Voronoi lattice in a box)', () => {
    // Remesh Studio 1.4.0's Inside lattice of a 50 × 35 × 25 mm box, struts cut 1 mm inside: 1.5 mm out at most (8 ρ, as
    // far as Rhino's own nodes reach), against 13.4 mm with no cap on a node's reach.
    const f = JSON.parse(readFileSync('vendor/hippo-pipe/test-fixtures/multipipe-voronoi-box.json', 'utf8')) as { segs: number[]; box: number[] }
    const P = skinNet(pipeNet(Float64Array.from(f.segs), undefined, { cap: 'round', forks: 'rhino', rhino: { ...RHINO_PIPE, sizes: 'veins', curves: 'grown' } }).net, 1).positions
    let out = 0
    for (let q = 0; q < P.length; q += 3) out = Math.max(out, -P[q], P[q] - f.box[0], -P[q + 1], P[q + 1] - f.box[1], -P[q + 2], P[q + 2] - f.box[2])
    expect(out).toBeLessThan(2)
  })
})
