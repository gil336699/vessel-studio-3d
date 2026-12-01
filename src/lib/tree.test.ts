import { describe, expect, it } from 'vitest'
import { Engine } from '../veins/engine'
import { buildSdf, InsideDomain, scatterInside } from '../veins/inside'
import { builtInModel, defaultRequests, type Design } from './design'
import { edgeProblems, meshBounds, pieces, signedVolume } from './mesh'
import { parseProject, projectJson } from './project'
import { DEFAULTS, growthParams, treeSpec, treeValues, type Settings } from './settings'
import { buildSkins, FILLET, fitHeight } from './skin'
import { crownMesh, growRoots, ROOT_JOIN, tidyRoots, withRoots, type TreeShape } from './tree'
import { curveNodes, shapedView, veinView } from './view'
import { pipeNet, skinNet } from './subd'
import { selfCrossings } from './crossings'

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

  it('keep the curves as they grew to compare with, roots and all, and keep their nodes as Resample spaces their points', () => {
    expect(crown.original).toBeDefined()
    expect(v.original!.count).toBe(v.count)
    expect(Array.from(v.original!.segs.slice(-v.roots!.length))).toEqual(Array.from(v.roots!))
    const shaped = shapedView(v, net, { ...s, resample: true, spacing: 4 })
    expect(shaped.roots!.length / 8).toBeGreaterThan(50)
    expect(Array.from(shaped.roots!)).toEqual(Array.from(shaped.segs.slice(-shaped.roots!.length)))
    expect(shaped.count).toBeLessThan(v.count)
    const key = (a: number[]) => { const out: string[] = []; for (let i = 0; i < a.length; i += 3) out.push(`${a[i]},${a[i + 1]},${a[i + 2]}`); return out.sort() }
    expect(key(curveNodes(shaped).nodes)).toEqual(key(curveNodes(v).nodes))
  })

  it('run along the bed into the trunk’s foot for Smooth tubes, each its own tube, so no piece of the tubes crosses itself', () => {
    // Tree mode leaves out the roots' stubs (Leave out stubs), as the app grows them.
    const tidy = growRoots({ spread: 84, count: 800, seed: 1, tip: 1.6, exponent: 2.5, widest: 14, tidy: true })
    const z0 = e.z[e.fixedPoints()[0]], bed = withRoots(crown, net, tidy, 1, { low: 15, high: 30, collar: ROOT_JOIN.collar, mode: 'bed' }), R = bed.roots!
    for (let o = 0; o < R.length; o += 8) { expect(R[o + 2]).toBeCloseTo(z0, 9); expect(R[o + 5]).toBeCloseTo(z0, 9) }
    const smooth = (w: typeof v) => skinNet(pipeNet(w.segs).net, 2)
    // Climbing roots run alongside the trunk, which SubD pipes can't join without crossing; on the bed they can't cross.
    expect(selfCrossings(smooth(withRoots(crown, net, tidy, 1)), { withinPieces: true }).pairs).toBeGreaterThan(0)
    const m = smooth(bed)
    expect(selfCrossings(m, { withinPieces: true }).pairs).toBe(0)
    expect(edgeProblems(m.indices)).toBe(0)
    expect(pieces(m.indices, m.positions.length / 3)).toBeGreaterThan(1)
  }, 60000)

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

  it('climb only from a root longer than the climb; a shorter one runs along the bed into the trunk’s foot', () => {
    // Two roots from the middle along x: one 40 mm long, one 13 mm, only just beyond the collar.
    const xs = [0], parent = [-1]
    for (let i = 1; i <= 40; i++) { xs.push(i); parent.push(i - 1) }
    for (let i = 1; i <= 13; i++) { xs.push(-i); parent.push(i === 1 ? 0 : xs.length - 2) }
    const two = { x: Float64Array.from(xs), y: new Float64Array(xs.length), parent: Int32Array.from(parent), widths: new Float64Array(xs.length).fill(2), points: xs.length }
    const w = withRoots(crown, net, two, 1), R = w.roots!, entry = e.fixedPoints()[0], hx = crown.x[entry], hy = crown.y[entry], z0 = crown.z[entry]
    let climbStarts = 0, intoFoot = 0
    for (let o = 0; o < R.length; o += 8) {
      if (R[o + 2] === z0 && R[o + 5] > z0) { climbStarts++; expect(R[o]).toBeGreaterThan(hx) }
      if (R[o + 3] === hx && R[o + 4] === hy && R[o + 5] === z0) { intoFoot++; expect(R[o]).toBeLessThan(hx) }
    }
    expect(climbStarts).toBe(1)
    expect(intoFoot).toBe(1)
  })

  it('flare the trunk’s foot into a collar and make one watertight piece with Solid tubes and fillets', () => {
    expect(v.segs[6]).toBeCloseTo(crown.segs[6] * (1 + ROOT_JOIN.collar), 9)
    const part = buildSkins('voxel', [{ name: 'Tree', color: '#000000', segs: v.segs }], 1.1, 1, null, FILLET).parts[0]
    expect(part.problems).toBe(0)
    expect(pieces(part.indices, part.positions.length / 3)).toBe(1)
  })
})

describe('tidy roots', () => {
  // A root along x from the middle (0), 1 mm segments: at 3 a short side twig (1 segment), at 6 a long one (5), and its
  // tip at 10 hooking back; 2 mm wide where twigs leave it.
  const pts: [number, number, number][] = [[0, 0, -1]]
  for (let i = 1; i <= 9; i++) pts.push([i, 0, i - 1])
  pts.push([9.3, 0.95, 9]) // 10: the hook, turned 72° from the way the root came
  pts.push([3, 1, 3]) // 11: a stub of 1 mm on a 2 mm root
  for (let k = 1; k <= 5; k++) pts.push([6, k, k === 1 ? 6 : 10 + k]) // 12–16: a twig of 5 mm
  const x = pts.map(p => p[0]), y = pts.map(p => p[1]), parent = pts.map(p => p[2]), widths = pts.map(() => 2)
  const keep = tidyRoots(x, y, parent, pts.length, widths)
  it('leave out twigs shorter than three times their root’s radius, and hooked tips, and keep the rest', () => {
    expect(keep[11]).toBe(0)
    expect(keep[10]).toBe(0)
    for (const v of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16]) expect(keep[v]).toBe(1)
  })
  it('grown with tidy, have no stub twigs, fewer tips, and are the same every time', () => {
    const spec = { spread: 84, count: 800, seed: 1, tip: 1.6, exponent: 2.5, widest: 14 }
    const plain = growRoots(spec), tidy = growRoots({ ...spec, tidy: true })
    const tips = (r: typeof plain) => { const kids = new Int32Array(r.points); for (let v = 0; v < r.points; v++) if (r.parent[v] >= 0) kids[r.parent[v]]++; return kids }
    const kp = tips(plain), kt = tips(tidy)
    expect(kt.filter(k => k === 0).length).toBeLessThan(kp.filter(k => k === 0).length)
    for (let v = 0; v < tidy.points; v++) {
      if (kt[v]) continue
      let a = v, L = 0
      while (tidy.parent[a] >= 0 && kt[tidy.parent[a]] === 1) { L += Math.hypot(tidy.x[a] - tidy.x[tidy.parent[a]], tidy.y[a] - tidy.y[tidy.parent[a]]); a = tidy.parent[a] }
      if (tidy.parent[a] < 0) continue
      L += Math.hypot(tidy.x[a] - tidy.x[tidy.parent[a]], tidy.y[a] - tidy.y[tidy.parent[a]])
      expect(L).toBeGreaterThanOrEqual(1.5 * tidy.widths[tidy.parent[a]] * 0.6)
    }
    expect(Array.from(growRoots({ ...spec, tidy: true }).x)).toEqual(Array.from(tidy.x))
  })
})

describe('fit to height', () => {
  it('scales a print about its foot so it stands as tall as asked', () => {
    const p = { positions: Float32Array.from([0, 0, 2, 10, 0, 2, 0, 10, 52]) }
    expect(fitHeight([p], 100)).toBeCloseTo(2, 9)
    expect(Array.from(p.positions)).toEqual([-5, -5, 2, 15, -5, 2, -5, 15, 102])
  })
})
