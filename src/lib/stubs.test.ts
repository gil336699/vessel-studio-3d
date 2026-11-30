import { describe, expect, it } from 'vitest'
import { Engine, type GrowthParams } from '../veins/engine'
import { buildSdf, InsideDomain, scatterInside } from '../veins/inside'
import { centreLines } from './exports'
import { pieces } from './mesh'
import { sphere } from './models'
import { DEFAULTS, type Settings } from './settings'
import { buildSkins } from './skin'
import { veinView, type VeinNet } from './view'

// Leave out stubs for veins without loops (the contest QA's tidy for its open tree): twigs of one or two segments back
// to a fork or a root go from the view and every export once growth pauses, when the switch is on; it's off by default.
const open: GrowthParams = {
  segment: 1, kill: 2, attraction: 0, topology: 'open', inertia: 0.25, wiggle: 0.1, pull: 0, pullMode: 'up', crowd: 0.45,
  clearance: 0.8, minLoop: 8, maxPoints: 200_000, seed: 3,
}
const ball = new InsideDomain(buildSdf(sphere(15, 3), 70).sdf)
const a = { p: scatterInside(ball, { count: 1500, placement: 'even', seed: 2, clearance: 0.8, shell: 3 }).p, n: null }
const e = new Engine(ball, a, open, { roots: [{ at: [0, 0, -12] }] })
for (let s = 0; s < 3000 && e.stepOnce() && !e.done; s++) { /* grow */ }
const net: VeinNet = { x: e.x, y: e.y, z: e.z, parent: e.parent, sys: e.sys, joins: e.joins, links: e.links, points: e.points }

// Vein ends as grown, still drawn, that are twigs of at most two segments back to a fork or a root, worked out here on
// its own. One pass, as with Loops: a fork that loses all its twigs isn't a new stub.
function stubs(keep: Uint8Array | null) {
  const n = e.points, kids = new Int32Array(n), kept = (v: number) => !keep || keep[v] === 1
  for (let v = 0; v < n; v++) if (e.parent[v] >= 0) kids[e.parent[v]]++
  let count = 0
  for (let v = 0; v < n; v++) {
    if (!kept(v) || kids[v] !== 0 || e.parent[v] < 0) continue
    let run = 1, at = e.parent[v]
    while (e.parent[at] >= 0 && kids[at] === 1 && run <= 2) { run++; at = e.parent[at] }
    if (run <= 2) count++
  }
  return count
}

describe('Leave out stubs without loops', () => {
  const s: Settings = { ...DEFAULTS, loops: false }

  it('is off by default, so open veins keep their twigs', () => {
    expect(DEFAULTS.tidyOpen).toBe(false)
    const v = veinView(net, s)
    expect(v.keep).toBeNull()
    expect(stubs(null)).toBeGreaterThan(100)
  })

  it('leaves out every twig of one or two segments once growth pauses, in the view and the exports', () => {
    const tidy = veinView(net, { ...s, tidyOpen: true }), all = veinView(net, s), growing = veinView(net, { ...s, tidyOpen: true }, { settled: false })
    expect(stubs(tidy.keep)).toBe(0)
    expect(tidy.count).toBeLessThan(all.count - 100)
    expect(growing.count).toBe(all.count)
    const lines = (text: string) => text.split('\n').filter(l => l.startsWith('l ')).length
    expect(lines(centreLines(net, tidy, ['A']))).toBe(tidy.count)
    // The Loops switch is its own: it doesn't tidy open veins.
    expect(veinView(net, { ...s, tidy: true, tidyOpen: false }).count).toBe(all.count)
    expect(veinView(net, { ...s, loops: true, tidy: false, tidyOpen: true }).keep).toBeNull()
  })

  it('leaves out longer twigs with a longer stub length', () => {
    expect(veinView(net, { ...s, tidyOpen: true, stubSegments: 4 }).count).toBeLessThan(veinView(net, { ...s, tidyOpen: true }).count)
  })

  it('leaves tubes closed and in one piece, Smooth and Solid', () => {
    const tidy = veinView(net, { ...s, tidyOpen: true })
    for (const style of ['subd', 'voxel'] as const) {
      const part = buildSkins(style, [{ name: 'Vessels', color: '#000000', segs: tidy.segs }], 1.6, 1).parts[0]
      expect(part.problems).toBe(0)
      expect(pieces(part.indices, part.positions.length / 3)).toBe(1)
    }
  })
})
