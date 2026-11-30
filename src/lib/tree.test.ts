import { describe, expect, it } from 'vitest'
import { Engine } from '../veins/engine'
import { buildSdf, InsideDomain, scatterInside } from '../veins/inside'
import { builtInModel, defaultRequests, type Design } from './design'
import { edgeProblems, meshBounds, pieces, signedVolume } from './mesh'
import { parseProject, projectJson } from './project'
import { DEFAULTS, growthParams, treeSpec, treeValues, type Settings } from './settings'
import { buildSkins, FILLET, fitHeight } from './skin'
import { crownMesh, growRoots, ROOT_JOIN, withRoots, type TreeShape } from './tree'
import { veinView } from './view'

// Tree mode: a crown made from measurements, grown at the contest tree's values, with roots joined to its trunk.
describe('the crown', () => {
  for (const shape of ['fir', 'goblet', 'round'] as TreeShape[]) {
    it(`makes a ${shape} closed and outward-facing, as tall and as wide as asked`, () => {
      const m = crownMesh({ shape, height: 160, width: 104, base: 45, trunkHeight: 8, trunkWidth: 14 })
      expect(edgeProblems(m.indices)).toBe(0)
      expect(signedVolume(m.positions, m.indices)).toBeGreaterThan(0)
      const { lo, hi } = meshBounds(m.positions)
      expect(lo[2]).toBe(0)
      expect(hi[2]).toBeCloseTo(160, 4)
      expect(hi[0] - lo[0]).toBeCloseTo(104, 0)
      // The crown is widest where its underside has risen the crown base above the trunk: 8 + 45 mm up.
      let zWide = 0, widest = 0
      for (let i = 0; i < m.positions.length; i += 3) { const r = Math.hypot(m.positions[i], m.positions[i + 1]); if (r > widest + 1e-6) { widest = r; zWide = m.positions[i + 2] } }
      expect(zWide).toBeCloseTo(53, 4)
    })
  }

  it('scales the contest’s growth to the crown’s height and turns Min rise and smoothing on', () => {
    const s = treeValues({ ...DEFAULTS, crownHeight: 80 })
    expect([s.model, s.mode, s.minRise, s.count, s.smoothLines, s.taper]).toEqual(['crown', 'inside', 45, 220, true, true])
    expect(s.kill).toBe(7)
    expect(s.segment).toBe(1.5)
  })

  it('comes back from a project file made again from its measurements', () => {
    const settings: Settings = { ...treeValues(DEFAULTS), treeShape: 'goblet', crownWidth: 90 }
    const d: Design = { settings, model: builtInModel('crown', treeSpec(settings)), roots: [], attractors: null, placedFor: '', growth: null }
    d.roots = defaultRequests(d)
    const back = parseProject(projectJson(d, 'test'))
    expect(JSON.parse(projectJson(d, 'test')).version).toBe(3)
    expect(back.settings.treeShape).toBe('goblet')
    expect(Array.from(back.model.mesh.positions)).toEqual(Array.from(d.model.mesh.positions))
  })
})

describe('roots', () => {
  const s = treeValues(DEFAULTS)
  const mesh = crownMesh(treeSpec(s))
  const dom = new InsideDomain(buildSdf(mesh, 90).sdf)
  const a = { p: scatterInside(dom, { count: s.count, placement: 'even', seed: 1, clearance: s.clearance, shell: 3 }).p, n: null }
  const e = new Engine(dom, a, growthParams(s), { roots: [dom.rootFromSkin([0, 0, 0], [0, 0, -1], s.clearance, s.segment)!] })
  for (let k = 0; k < 3000 && e.stepOnce() && !e.done; k++) { /* grow */ }
  const fixed = new Uint8Array(e.points)
  for (const i of e.fixedPoints()) fixed[i] = 1
  const net = { x: e.x, y: e.y, z: e.z, parent: e.parent, sys: e.sys, joins: e.joins, links: e.links, points: e.points, fixed }
  const crown = veinView(net, s)
  const roots = growRoots({ spread: 84, count: 800, seed: 1, tip: 1.6, exponent: 2.5, widest: 14 })
  const v = withRoots(crown, net, roots, 1)

  it('grow across the bed from its middle, within the spread, the same every time', () => {
    expect(roots.points).toBeGreaterThan(300)
    for (let i = 0; i < roots.points; i++) expect(Math.hypot(roots.x[i], roots.y[i])).toBeLessThanOrEqual(42)
    expect(Array.from(growRoots({ spread: 84, count: 800, seed: 1, tip: 1.6, exponent: 2.5, widest: 14 }).x)).toEqual(Array.from(roots.x))
  })

  it('lie on the bed at the trunk’s foot and climb to points on the trunk at 48° or more, after the crown’s own segments', () => {
    const z0 = e.z[e.fixedPoints()[0]], R = v.roots!
    expect(v.grown).toBe(crown.grown)
    expect(v.count).toBe(crown.count + R.length / 8)
    const trunk = new Set<string>()
    // Where the view draws the trunk's points: Tree mode smooths centre lines.
    for (let i = 0; i < e.points; i++) trunk.add(`${crown.x[i]},${crown.y[i]},${crown.z[i]}`)
    let climbs = 0, ends = 0
    for (let o = 0; o < R.length; o += 8) {
      const dz = R[o + 5] - R[o + 2], L = Math.hypot(R[o + 3] - R[o], R[o + 4] - R[o + 1], dz)
      if (Math.abs(dz) < 1e-9) { expect(R[o + 2]).toBe(z0); continue }
      climbs++
      expect(dz / L).toBeGreaterThanOrEqual(Math.sin((ROOT_JOIN.angLo - 0.01) * Math.PI / 180))
      if (trunk.has(`${R[o + 3]},${R[o + 4]},${R[o + 5]}`)) ends++
    }
    expect(climbs).toBeGreaterThan(10)
    expect(ends).toBeGreaterThan(3)
  })

  it('climb to the trunk between the heights asked, spread up it, never flatter than 48°', () => {
    const z0 = e.z[e.fixedPoints()[0]]
    const w = withRoots(crown, net, roots, 1, { low: 20, high: 40, collar: 0.3 }), R = w.roots!
    const tops = new Set<number>()
    const pts = new Set<string>()
    for (let i = 0; i < e.points; i++) pts.add(`${crown.x[i]},${crown.y[i]},${crown.z[i]}`)
    for (let o = 0; o < R.length; o += 8) if (R[o + 5] - R[o + 2] > 1e-9 && pts.has(`${R[o + 3]},${R[o + 4]},${R[o + 5]}`)) tops.add(+R[o + 5].toFixed(3))
    expect(tops.size).toBeGreaterThan(3)
    for (const z of tops) { expect(z - z0).toBeGreaterThanOrEqual(20 - 1e-6); expect(z - z0).toBeLessThan(40 + 3.5) }
    expect(w.segs[6]).toBeCloseTo(crown.segs[6] * 1.3, 9)
  })

  it('flare the trunk’s foot into a collar and make one watertight piece with Solid tubes and fillets', () => {
    expect(v.segs[6]).toBeCloseTo(crown.segs[6] * (1 + ROOT_JOIN.collar), 9)
    const part = buildSkins('voxel', [{ name: 'Tree', color: '#000000', segs: v.segs }], 1.1, 1, null, FILLET).parts[0]
    expect(part.problems).toBe(0)
    expect(pieces(part.indices, part.positions.length / 3)).toBe(1)
  })
})

describe('fit to height', () => {
  it('scales a print about its foot so it stands as tall as asked', () => {
    const p = { positions: Float32Array.from([0, 0, 2, 10, 0, 2, 0, 10, 52]) }
    expect(fitHeight([p], 100)).toBeCloseTo(2, 9)
    expect(Array.from(p.positions)).toEqual([-5, -5, 2, 15, -5, 2, -5, 15, 102])
  })
})
