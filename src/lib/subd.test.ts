// SubD pipes: closed all-quad nets with the right number of holes through them, tubes as wide as their veins, the same
// every time, and on real grown networks no open edges and no piece come loose.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { edgeProblems, pieces, signedVolume } from './mesh'
import { limitPositions, pipeNet, RING_LIMIT, skinNet, subdivide, subdSkin, triangulate, type PipeOptions, type PipeTrace } from './subd'
import { selfCrossings } from './crossings'
import { JOINT, PIPE } from './skin'
import { applyPreset, DEFAULTS, growthParams, scatterSpec, defaultRootRule, PRESETS, type PresetName, type Settings } from './settings'
import { builtInModel, longestSide, rootRequests } from './design'
import { createRunner, type FromRunner } from '../worker/runner'
import { Engine, type Root } from '../veins/engine'
import { SurfaceDomain } from '../veins/surface'
import { buildSdf, InsideDomain } from '../veins/inside'
import { veinView } from './view'

type P = [number, number, number]
const line = (a: P, b: P, n: number): P[] => Array.from({ length: n + 1 }, (_, k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, a[2] + (b[2] - a[2]) * k / n])
// A vein along points, radius r: segments as the app makes them.
const chain = (pts: P[], r: number) => pts.slice(1).flatMap((p, i) => [...pts[i], ...p, r, r])

// A net is closed when every quad edge is used once each way. (Triangulating it first can count a valid net wrong,
// where two quads share three corners.)
function quadEdgeProblems(Q: Uint32Array) {
  const used = new Map<string, number>()
  for (let f = 0; f < Q.length; f += 4) for (let k = 0; k < 4; k++) { const e = `${Q[f + k]}>${Q[f + ((k + 1) & 3)]}`; used.set(e, (used.get(e) ?? 0) + 1) }
  let bad = 0
  for (const [e, n] of used) { const [a, b] = e.split('>'); if (n !== 1 || used.get(`${b}>${a}`) !== 1) bad++ }
  return bad
}
// Closed: every edge used once each way. Genus from Euler's formula, over the vertices the triangles use.
function check(segs: number[], levels = 2) {
  const skin = subdSkin(Float64Array.from(segs), levels)
  const I = skin.mesh.indices
  const V = new Set(I).size, F = I.length / 3
  return {
    skin, net: skin.net, problems: edgeProblems(I), netProblems: quadEdgeProblems(skin.net.quads),
    pieces: pieces(I, skin.mesh.positions.length / 3), genus: (2 - (V - 1.5 * F + F)) / 2, volume: signedVolume(skin.mesh.positions, I),
  }
}
const loopSegs = (r: number) => [...chain(line([0, 0, 0], [10, 0, 0], 10), r), ...chain(line([10, 0, 0], [10, 10, 0], 10), r), ...chain(line([10, 10, 0], [0, 10, 0], 10), r), ...chain(line([0, 10, 0], [0, 0, 0], 10), r)]

describe('SubD pipes, a branch off a small loop', () => {
  it('looks for where the branch clears the loop all the way round it, so the branch doesn’t cross the loop', () => {
    // A loop of 15 segments, 13.5 mm round, 2 mm wide, with a branch 1 mm wide growing out of it: the search round
    // the loop is nearly the whole way round, and could end in the segment it started in.
    for (const total of [13.5, 14.5]) {
      const N = 15, R = total / N / (2 * Math.sin(Math.PI / N))
      const ring: P[] = Array.from({ length: N + 1 }, (_, i) => [R * Math.cos((2 * Math.PI * i) / N), R * Math.sin((2 * Math.PI * i) / N), 0])
      ring[N] = ring[0]
      const at = ring[3], out: P = [at[0] * 1.9, at[1] * 1.9, 0]
      const m = skinNet(pipeNet(Float64Array.from([...chain(ring, 1), ...chain(line(at, out, 3), 0.5)]), undefined, { joint: 0.5 }).net, 2)
      expect(edgeProblems(m.indices), `${total} mm`).toBe(0)
      expect(selfCrossings(m, { withinPieces: true }).pairs, `${total} mm`).toBe(0)
    }
  })
})

describe('SubD pipes', () => {
  it('makes a straight vein a closed tube exactly as wide as the vein', () => {
    const c = check(chain(line([-10, 0, 0], [10, 0, 0], 20), 1), 3)
    expect(c.problems).toBe(0)
    expect(c.genus).toBe(0)
    const P = c.skin.mesh.positions
    let lo = Infinity, hi = 0
    for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i]) < 4) { const r = Math.hypot(P[i + 1], P[i + 2]); lo = Math.min(lo, r); hi = Math.max(hi, r) }
    // Within 1.5 % either way of the vein's radius.
    expect(lo).toBeGreaterThan(0.985)
    expect(hi).toBeLessThan(1.015)
    expect(RING_LIMIT).toBeGreaterThan(0.6)
  })

  it('grows a branch out of its trunk: one closed piece of quads, no hole through it', () => {
    // A T, a Y with two wide children, and a trunk with twelve branches every two segments round about it.
    const c = Math.cos(40 * Math.PI / 180), s = Math.sin(40 * Math.PI / 180)
    const trunk = chain(line([0, 0, 0], [30, 0, 0], 30), 1.2)
    for (let k = 4; k < 28; k += 2) { const a = k * 1.3; trunk.push(...chain(line([k, 0, 0], [k + 2, 6 * Math.cos(a), 6 * Math.sin(a)], 6), 0.4)) }
    for (const segs of [
      [...chain(line([-10, 0, 0], [10, 0, 0], 20), 1), ...chain(line([0, 0, 0], [0, 8, 0], 8), 0.5)],
      [...chain(line([0, -10, 0], [0, 0, 0], 10), 1), ...chain(line([0, 0, 0], [8 * s, 8 * c, 0], 8), 0.8), ...chain(line([0, 0, 0], [-8 * s, 8 * c, 0], 8), 0.8)],
      trunk,
    ]) {
      const r = check(segs)
      expect(r.netProblems).toBe(0)
      expect(r.problems).toBe(0)
      expect(r.pieces).toBe(1)
      expect(r.genus).toBe(0)
      expect(r.volume).toBeGreaterThan(0)
    }
  })

  it('closes a loop into a ring with one hole through it, with or without a tail', () => {
    for (const segs of [loopSegs(0.7), [...loopSegs(0.7), ...chain(line([10, 10, 0], [16, 16, 0], 8), 0.5)]]) {
      const r = check(segs)
      expect(r.problems).toBe(0)
      expect(r.pieces).toBe(1)
      expect(r.genus).toBe(1)
    }
  })

  it('keeps a short stem between two tubes, so the tube it holds stays joined on', () => {
    // A stem from a trunk's side to the middle of a straight bar: the bar's two halves run through, and the stem, too
    // short to clear either tube, is a bridge between them. Dropped, the bar would come loose as a second piece.
    const segs = [...chain(line([-10, 0, 0], [10, 0, 0], 20), 1.5), ...chain(line([0, 0, 0], [0, 2, 0], 2), 1), ...chain(line([-6, 2, 0], [6, 2, 0], 12), 0.8)]
    const r = check(segs)
    expect(r.problems).toBe(0)
    expect(r.pieces).toBe(1)
  })

  it('gives two twigs that leave a branch inside its tube faces of their own', () => {
    // Both leave the branch before it clears the trunk, so both move to the branch's first stretch, on one side.
    const segs = [...chain(line([-10, 0, 0], [10, 0, 0], 20), 1.5), ...chain(line([0, 0, 0], [0, 10, 0], 10), 0.8),
      ...chain(line([0, 1, 0], [0, 1, 6], 6), 0.4), ...chain(line([0, 2, 0], [0.5, 2, 6], 6), 0.4)]
    const r = check(segs)
    expect(r.netProblems).toBe(0)
    expect(r.problems).toBe(0)
    expect(r.pieces).toBe(1)
  })

  it('caps a tube that would join its own last stretch once a twig inside it is dropped', () => {
    // The tube runs along x, turns back in a hairpin and ends on a thick twig that leaves its own side. The twig is
    // wholly inside the tube, so it's dropped, and the tube's end would move onto the tube itself, by its own end.
    const segs = [...chain([...line([-10, 0, 0], [6, 0, 0], 16), [6, 1, 0], [5, 1, 0]], 1.5), ...chain(line([5, 0, 0], [5, 2, 0], 2), 1)]
    const r = check(segs)
    expect(r.netProblems).toBe(0)
    expect(r.problems).toBe(0)
  })

  it('cuts a branch’s face beside its fork, also on a tube turned round to start at its other end', () => {
    // The stem starts at a root and ends on a straight bar, so it's turned round to start at the bar: places along it
    // then count from the bar. The twig leaves it 2 mm from the root, 28 mm from the bar.
    const segs = [...chain(line([0, -30, 0], [0, 0, 0], 30), 1), ...chain(line([-6, 0, 0], [6, 0, 0], 12), 0.8), ...chain(line([0, -28, 0], [0, -28, 8], 8), 0.4)]
    const trace: PipeTrace = { limb: [], part: [] }
    const { net } = pipeNet(Float64Array.from(segs), trace)
    const twig = trace.limbs!.findIndex(L => L.at.some(p => p[2] === 8))
    let x = 0, y = 0, z = 0, n = 0
    trace.part.forEach((part, f) => {
      if (part !== 'start' || trace.limb[f] !== twig) return
      for (let k = 0; k < 4; k++) { const v = net.quads[f * 4 + k]; x += net.positions[v * 3]; y += net.positions[v * 3 + 1]; z += net.positions[v * 3 + 2]; n++ }
    })
    expect(n).toBeGreaterThan(0)
    expect(Math.hypot(x / n, y / n + 28, z / n)).toBeLessThan(2.5)
  })

  it('closes two networks cut from a lily pad grown with loops', () => {
    // Real veins from a 160 mm tray grown with Loops on. In the first, a two-segment bridge leaves a tube and lands on
    // it again: too short to clear it, it keeps one ring, and its two faces sat side by side. In the second, a 7.6 mm
    // limb ends on its own side near its own start, inside the stretch where its clearance is measured.
    for (const name of ['subd-twin-bridge', 'subd-short-lasso']) {
      const segs = JSON.parse(readFileSync(new URL(`../../test-fixtures/${name}.json`, import.meta.url), 'utf8')) as number[]
      const r = check(segs)
      expect(r.netProblems).toBe(0)
      expect(r.problems).toBe(0)
      expect(r.skin.mesh.positions.every(Number.isFinite)).toBe(true)
    }
  })

  it('keeps a short twig that sticks out of its tube, as far out as the vein goes', () => {
    // One 1 mm segment off a trunk's side, its tip 0.8 mm wide: the vein reaches 1.4 mm from the trunk's centre line.
    // Off a 1.2 mm trunk the twig clears the trunk just short of its tip: one ring, then its cap. Off a 2 mm trunk it
    // never clears it, so it grows out of the face that looks at its tip, as a bump. 1.2.0 left both out.
    for (const [rh, reach] of [[0.6, 1.2], [1, 1.3]]) {
      const r = check([...chain(line([-10, 0, 0], [10, 0, 0], 20), rh), 0, 0, 0, 0, 1, 0, rh, 0.4])
      expect(r.netProblems).toBe(0)
      expect(r.problems).toBe(0)
      expect(r.pieces).toBe(1)
      expect(r.volume).toBeGreaterThan(0)
      const P = r.skin.mesh.positions
      let top = -Infinity
      for (let i = 1; i < P.length; i += 3) top = Math.max(top, P[i])
      expect(top).toBeGreaterThan(reach)
      expect(top).toBeLessThan(1.65)
    }
  })

  it('joins every branch of a crowded fork to its trunk, and starts one with no face left inside the trunk', () => {
    // Branches 0.8 mm wide leave a 2 mm trunk at one point, spread round it. Up to twelve find a face in the trunk's
    // stretch there or the next; 1.2.0 capped the fifth beside the trunk, 0.14 mm clear of it, as a loose piece.
    const star = (k: number) => {
      const segs = chain(line([-10, 0, 0], [10, 0, 0], 20), 1)
      for (let i = 0; i < k; i++) { const a = (2 * Math.PI * i) / k; segs.push(...chain(line([0, 0, 0], [2, 8 * Math.cos(a), 8 * Math.sin(a)], 8), 0.4)) }
      return segs
    }
    for (const k of [5, 8, 12]) {
      const r = check(star(k))
      expect(r.netProblems).toBe(0)
      expect(r.problems).toBe(0)
      expect(r.pieces).toBe(1)
    }
    // Sixteen: four find no face, so each is a closed piece of its own that starts at the fork, inside the trunk.
    const r = check(star(16))
    expect(r.problems).toBe(0)
    expect(r.pieces).toBe(5)
    const P = r.skin.mesh.positions, I = r.skin.mesh.indices
    const up = Int32Array.from({ length: P.length / 3 }, (_, i) => i)
    const find = (i: number): number => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i] } return i }
    for (let f = 0; f < I.length; f += 3) { up[find(I[f])] = find(I[f + 1]); up[find(I[f + 1])] = find(I[f + 2]) }
    // Each piece either is the trunk (it reaches its far end) or has a corner well inside the trunk.
    const reach = new Map<number, { trunk: boolean; inner: number }>()
    for (const v of new Set(I)) {
      const p = reach.get(find(v)) ?? { trunk: false, inner: Infinity }
      p.trunk ||= P[v * 3] < -9
      p.inner = Math.min(p.inner, Math.hypot(P[v * 3 + 1], P[v * 3 + 2]))
      reach.set(find(v), p)
    }
    expect([...reach.values()].filter(p => p.trunk).length).toBe(1)
    for (const p of reach.values()) if (!p.trunk) expect(p.inner).toBeLessThan(0.9)
  })

  it('subdivides an all-quad net into four quads a quad, closed, its corners on the smooth surface', () => {
    const { net } = pipeNet(Float64Array.from(chain(line([0, 0, 0], [10, 0, 0], 10), 1)))
    const once = subdivide(net)
    expect(once.quads.length).toBe(net.quads.length * 4)
    expect(edgeProblems(triangulate(once.quads, once.positions).indices)).toBe(0)
    // Corners of a regular part sit on the limit: subdividing again barely moves them.
    const a = limitPositions(once), b = limitPositions(subdivide(once))
    let worst = 0
    for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]))
    expect(worst).toBeLessThan(1e-9)
  })

  it('is the same every time', () => {
    const segs = Float64Array.from([...chain(line([-10, 0, 0], [10, 0, 0], 20), 1), ...chain(line([0, 0, 0], [0, 8, 3], 8), 0.5)])
    const a = pipeNet(segs).net, b = pipeNet(segs).net
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions))
    expect(Array.from(a.quads)).toEqual(Array.from(b.quads))
  })

  // A preset grown as the app grows it, for `steps` steps, and its segments.
  function grown(id: string, steps: number, patch: Partial<Settings> = {}) {
    const { net, s } = grownNet(id, steps, patch)
    return veinView(net, s, { separate: true }).segs
  }
  function grownNet(id: string, steps: number, patch: Partial<Settings> = {}) {
    const p = PRESETS.find(q => q.id === id)!
    const model = builtInModel(p.model!)
    const s = { ...applyPreset({ ...DEFAULTS, model: p.model! }, p.id as PresetName, longestSide(model.mesh)), ...patch }
    const params = growthParams(s)
    const got: FromRunner[] = []
    const runner = createRunner(m => { got.push(m) }, () => 0)
    runner.handle({ kind: 'load', load: { gen: 1, meshKey: model.key, mesh: model.mesh, mode: s.mode, scatter: scatterSpec(s), attractors: null, params, state: null, requests: rootRequests(model.mesh, p.roots ?? defaultRootRule(p.model!, s.mode), s.mode, s.systems) } })
    const ready = got.find(m => m.kind === 'ready') as Extract<FromRunner, { kind: 'ready' }>
    const roots: Root[] = (got.find(m => m.kind === 'roots') as Extract<FromRunner, { kind: 'roots' }>).added
    const dom = s.mode === 'inside' ? new InsideDomain(buildSdf(model.mesh).sdf) : new SurfaceDomain(model.mesh)
    const e = new Engine(dom, ready.attractors, params, { roots })
    for (let k = 0; k < steps && e.stepOnce() && !e.done; k++) { /* grow */ }
    return { net: { x: e.x, y: e.y, z: e.z, parent: e.parent, sys: e.sys, joins: e.joins, links: e.links, points: e.points }, s }
  }

  it('makes a real grown network one closed piece with no open edges', () => {
    // Surface vessels on the heart, 60 steps in.
    const { mesh, stats } = subdSkin(grown('surface', 60), 1)
    expect(stats.branches).toBeGreaterThan(20)
    expect(edgeProblems(mesh.indices)).toBe(0)
    expect(pieces(mesh.indices, mesh.positions.length / 3)).toBe(1)
    expect(mesh.positions.every(Number.isFinite)).toBe(true)
  })

  it('closes a tree grown with Loops on, every twig and bump in one piece', () => {
    // The Tree preset with Loops on, grown to the end: 1.2.0 left 40–88 open edges here, where short bridges landed
    // back on their own tube. Its short twigs, the bumps, are kept here (Leave out stubs off), and left out after.
    const { net, s } = grownNet('tree', 4000, { loops: true, seed: 2 })
    for (const tidy of [false, true]) {
      const { mesh, stats } = subdSkin(veinView(net, { ...s, tidy }, { separate: true }).segs, 1)
      expect(edgeProblems(mesh.indices)).toBe(0)
      expect(pieces(mesh.indices, mesh.positions.length / 3)).toBe(1)
      expect(signedVolume(mesh.positions, mesh.indices)).toBeGreaterThan(0)
      if (!tidy) expect(stats.bumps).toBeGreaterThan(20)
    }
  }, 60000)

  it('makes a grown network of loops closed and whole, every corner a number', () => {
    // Inlet to outlet: two trees joined tip to tip, grown to the end. Short bridges, lassos and bridges that end on
    // each other's ends all happen here.
    const { mesh, stats } = subdSkin(grown('join', 4000), 1)
    expect(stats.branches).toBeGreaterThan(300)
    expect(mesh.positions.every(Number.isFinite)).toBe(true)
    expect(edgeProblems(mesh.indices)).toBe(0)
    expect(pieces(mesh.indices, mesh.positions.length / 3)).toBe(1)
  }, 60000)
})

describe('Joint size', () => {
  // A trunk with two arms, and a node with three, as in MultiPipe's examples.
  const veins = (lines: [number[], number[], number][], n = 8) => {
    const s: number[] = []
    for (const [a, b, r] of lines) for (let i = 0; i < n; i++) {
      const p = a.map((x, d) => x + ((b[d] - x) * i) / n), q = a.map((x, d) => x + ((b[d] - x) * (i + 1)) / n)
      s.push(...p, ...q, r, r)
    }
    return Float64Array.from(s)
  }
  const arms = (deg: number[]) => deg.map(d => [[0, 0, 120], [86 * Math.cos((d * Math.PI) / 180), 86 * Math.sin((d * Math.PI) / 180), 195], 4] as [number[], number[], number])
  const cases = { y: veins([[[0, 0, 0], [0, 0, 60], 6], [[0, 0, 60], [-40, 0, 100], 4.8], [[0, 0, 60], [40, 5, 105], 4.8]]), node: veins([[[0, 0, 0], [0, 0, 120], 4], ...arms([90, 210, 330])]) }
  for (const [name, segs] of Object.entries(cases)) it(`fills out the crotch of a ${name} as it grows, closed and never crossing itself`, () => {
    const volume = (joint: number) => {
      const m = skinNet(pipeNet(segs, undefined, { joint }).net, 2)
      expect(edgeProblems(m.indices)).toBe(0)
      expect(pieces(m.indices, m.positions.length / 3)).toBe(1)
      expect(selfCrossings(m).pairs).toBe(0)
      return signedVolume(m.positions, m.indices)
    }
    // The app starts at JOINT, between the tightest and the longest.
    const [v0, vStart, v1] = [0, JOINT, 1].map(volume)
    expect(vStart).toBeGreaterThan(v0 * 1.002)
    expect(v1).toBeGreaterThan(vStart * 1.002)
    // 0 is the tube as before Joint size.
    expect(Array.from(pipeNet(segs, undefined, { joint: 0 }).net.positions)).toEqual(Array.from(pipeNet(segs).net.positions))
  })
  it('keeps the tubes of thick limbs that leave at a shallow angle', () => {
    // A broom, as at the Tree preset's crown base: three limbs nearly as thick as the trunk leave it at 10°. Measured
    // straight out from the trunk, Joint size 0.5 took their first rings about 20 mm further along them, merged into
    // the trunk till then: a quarter of the volume went, and the forks flattened into a plate.
    const t = (10 * Math.PI) / 180, fork = [0, 0, 40]
    const limb = (az: number) => [fork, [60 * Math.sin(t) * Math.cos(az), 60 * Math.sin(t) * Math.sin(az), 40 + 60 * Math.cos(t)], 4.5] as [number[], number[], number]
    const segs = veins([[[0, 0, 0], fork, 6], [fork, [0, 0, 100], 4.5], limb(0), limb((2 * Math.PI) / 3), limb((4 * Math.PI) / 3)], 40)
    const volume = (joint: number) => {
      const m = skinNet(pipeNet(segs, undefined, { joint }).net, 2)
      expect(edgeProblems(m.indices)).toBe(0)
      expect(pieces(m.indices, m.positions.length / 3)).toBe(1)
      return signedVolume(m.positions, m.indices)
    }
    const v0 = volume(0)
    for (const joint of [JOINT, 1]) expect(volume(joint)).toBeGreaterThan(0.97 * v0)
  })
})

describe('Crowded forks', () => {
  // Closed, one piece, and no crossing within it, at the Joint size the app starts at.
  const clean = (segs: number[]) => {
    const m = skinNet(pipeNet(Float64Array.from(segs), undefined, { joint: JOINT }).net, 2)
    expect(edgeProblems(m.indices)).toBe(0)
    expect(pieces(m.indices, m.positions.length / 3)).toBe(1)
    expect(selfCrossings(m, { withinPieces: true }).pairs).toBe(0)
  }
  it('grows a twig that leaves a branch still inside its trunk out of the trunk', () => {
    // A branch leaves its trunk at 30°, so it runs inside the trunk for a while, and a twig leaves the branch there.
    // 1.10.1 moved the twig's face along the branch, past the branch's first ring, and the band from there back to the
    // twig's first ring passed through the branch: 31, 24 and 15 crossing pairs.
    const t = Math.PI / 6
    for (const g of [1, 2, 3]) {
      const f: P = [g * Math.cos(t), g * Math.sin(t), 0]
      clean([...chain(line([-10, 0, 0], [10, 0, 0], 20), 1), ...chain([[0, 0, 0], f, ...line(f, [12 * Math.cos(t), 12 * Math.sin(t), 0], 12).slice(1)], 0.7), ...chain(line(f, [f[0], f[1], 8], 8), 0.4)])
    }
  })
  it('runs a short stem on into the straighter vein of the fork it ends at', () => {
    // A stem 1 mm long leaves a trunk and splits in two at ±55° or ±58°. 1.10.1 made the split's two veins one tube
    // through the fork, and the stem a bridge too short to clear it or the trunk, its one ring inside both: 82 to 114
    // crossing pairs. Run on into the straighter of them, the stem is no bridge.
    for (const a of [55, 58]) for (const r of [1, 1.3]) {
      const t = (a * Math.PI) / 180, v: P = [0, 1, 0]
      clean([...chain(line([-10, 0, 0], [10, 0, 0], 20), r), ...chain([[0, 0, 0], v], 1), ...chain(line(v, [10 * Math.sin(t), 1 + 10 * Math.cos(t), 0], 10), 0.8), ...chain(line(v, [-10 * Math.sin(t), 1 + 10 * Math.cos(t), 0], 10), 0.8)])
    }
  })
})

// MultiPipe's Segment, Kink angle, Cap type and Fit, on simple veins.
describe('SubD pipes, MultiPipe options', () => {
  const tube = (segs: number[], o: PipeOptions, levels = 2) => { const { net, stats } = pipeNet(Float64Array.from(segs), undefined, o); return { net, stats, mesh: skinNet(net, levels) } }
  const points = (m: { positions: ArrayLike<number> }) => Array.from({ length: m.positions.length / 3 }, (_, i): P => [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]])
  // Distance from p to a polyline.
  const toLine = (pts: P[], p: P) => Math.min(...pts.slice(1).map((b, i) => {
    const a = pts[i], ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]
    const t = Math.max(0, Math.min(1, (ab[0] * ap[0] + ab[1] * ap[1] + ab[2] * ap[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2)))
    return Math.hypot(ap[0] - t * ab[0], ap[1] - t * ab[1], ap[2] - t * ab[2])
  }))
  const straight = chain(line([-20, 0, 0], [20, 0, 0], 40), 1)

  it('leaves the tubes as they were with every option at its default', () => {
    const segs = Float64Array.from([...straight, ...chain(line([0, 0, 0], [6, 8, 0], 10), 0.5), ...chain(line([5, 0, 0], [12, -4, 3], 10), 0.6)])
    const plain = pipeNet(segs, undefined, { joint: JOINT }).net
    const set = pipeNet(segs, undefined, { joint: JOINT, segment: 0, kink: 180, cap: 'round', fit: false, forks: 'graft', node: 0 }).net
    expect(Array.from(set.positions)).toEqual(Array.from(plain.positions))
    expect(Array.from(set.quads)).toEqual(Array.from(plain.quads))
    expect(set.open).toBeUndefined()
  })

  it('spaces the rings along a tube as Segment says, and keeps its width', () => {
    // Four quads a band; each cap is a band and a face.
    const bands = (segment: number) => (tube(straight, { segment }).net.quads.length / 4 - 10) / 4
    expect(bands(5)).toBe(8)
    expect(bands(2)).toBe(20)
    expect(bands(0)).toBe(26) // Auto: about one tube width apart
    expect(bands(0.01)).toBe(200) // never closer than a fifth of a vein's segment
    const r = points(tube(straight, { segment: 5 }).mesh).filter(p => Math.abs(p[0]) < 15).map(p => Math.hypot(p[1], p[2]))
    expect(Math.min(...r)).toBeGreaterThan(0.985)
    expect(Math.max(...r)).toBeLessThan(1.015)
  })

  it('turns a bend sharper than Kink angle at a mitred corner, and keeps it from crossing itself', () => {
    for (const [turn, sharp] of [[90, 1.15], [120, 1.45]]) {
      const a = (turn * Math.PI) / 180, path = [...line([-20, 0, 0], [0, 0, 0], 20), ...line([0, 0, 0], [20 * Math.cos(a), 20 * Math.sin(a), 0], 20).slice(1)]
      // How far the tube reaches out past the corner, on the outside of the bend: a mitred square pipe's corner reaches
      // 1 / cos(turn / 2) of its radius; a smooth bend cuts in well inside that.
      const l = Math.hypot(1 - Math.cos(a), Math.sin(a)), out = [(1 - Math.cos(a)) / l, -Math.sin(a) / l]
      const corner = (m: { positions: ArrayLike<number> }) => Math.max(...points(m).filter(p => { const d = Math.hypot(...p); return d > 0.1 && (p[0] * out[0] + p[1] * out[1]) / d > 0.995 }).map(p => Math.hypot(...p)))
      const smooth = tube(chain(path, 1), {}), kinked = tube(chain(path, 1), { kink: turn - 10 })
      expect(smooth.stats.kinks).toBe(0)
      expect(kinked.stats.kinks).toBe(1)
      expect(corner(smooth.mesh)).toBeLessThan(0.6)
      expect(corner(kinked.mesh)).toBeGreaterThan(sharp)
      expect(edgeProblems(kinked.mesh.indices)).toBe(0)
      expect(selfCrossings(kinked.mesh).pairs).toBe(0)
      // A bend gentler than Kink angle still flows round.
      expect(tube(chain(path, 1), { kink: turn + 10 }).stats.kinks).toBe(0)
    }
    // At 120° the smooth bend folds through itself on the inside; the mitre doesn't.
    const a = (120 * Math.PI) / 180, path = [...line([-20, 0, 0], [0, 0, 0], 20), ...line([0, 0, 0], [20 * Math.cos(a), 20 * Math.sin(a), 0], 20).slice(1)]
    expect(selfCrossings(tube(chain(path, 1), {}).mesh).pairs).toBeGreaterThan(0)
    // With Fit as well, the rings beside each mitre stay on the vein: fitted too, they pinch the tube, and on a zigzag
    // of 5 mm legs turning 60° with rings 2 mm apart, it crossed itself.
    const zig: P[] = [[0, 0, 0]]
    for (let k = 0, dir = 0; k < 8; k++, dir += k % 2 ? 60 : -60) {
      const t = (dir * Math.PI) / 180
      for (let j = 0; j < 10; j++) { const p = zig[zig.length - 1]; zig.push([p[0] + 0.5 * Math.cos(t), p[1] + 0.5 * Math.sin(t), 0]) }
    }
    const fitted = tube(chain(zig, 0.6), { kink: 50, segment: 2, fit: true })
    expect(fitted.stats.kinks).toBeGreaterThan(3)
    expect(edgeProblems(fitted.mesh.indices)).toBe(0)
    expect(selfCrossings(fitted.mesh).pairs).toBe(0)
  })

  it('closes a vein’s tips round, flat or not at all, as Cap type says', () => {
    const round = tube(straight, { cap: 'round' }), flat = tube(straight, { cap: 'flat' }), none = tube(straight, { cap: 'none' })
    const reach = (m: { positions: ArrayLike<number> }) => Math.max(...points(m).map(p => p[0]))
    // The end face: how wide the part of it within 0.02 mm of its end is.
    const face = (m: { positions: ArrayLike<number> }) => { const x = reach(m); return Math.max(...points(m).filter(p => p[0] > x - 0.02).map(p => Math.hypot(p[1], p[2]))) }
    for (const c of [round, flat]) expect(edgeProblems(c.mesh.indices)).toBe(0)
    expect(face(round.mesh)).toBeLessThan(0.3)
    expect(face(flat.mesh)).toBeGreaterThan(0.75)
    expect(reach(flat.mesh)).toBeLessThan(20.25)
    expect(reach(round.mesh)).toBeGreaterThan(20.5)
    // None leaves both ends open: a rim of 16 edges each at two subdivisions, as round as the tube.
    expect(none.net.open).toBe(true)
    expect(edgeProblems(none.mesh.indices)).toBe(32)
    expect(pieces(none.mesh.indices, none.mesh.positions.length / 3)).toBe(1)
    const rim = points(none.mesh).filter(p => Math.abs(p[0]) > 19.99).map(p => Math.hypot(p[1], p[2]))
    expect(rim.length).toBe(32)
    expect(Math.min(...rim)).toBeGreaterThan(0.98)
    expect(Math.max(...rim)).toBeLessThan(1.02)
    // Only free ends open: a branch still grows out of its tube, closed, and its tip is open.
    const t = tube([...straight, ...chain(line([0, 0, 0], [0, 10, 0], 10), 0.5)], { cap: 'none' })
    expect(edgeProblems(t.mesh.indices)).toBe(48)
    expect(pieces(t.mesh.indices, t.mesh.positions.length / 3)).toBe(1)
  })

  it('runs the smooth surface through the vein with Fit', () => {
    // A wave about as tight as the tube: the smooth surface cuts inside each crest, unless it's fitted.
    const wave = Array.from({ length: 81 }, (_, k): P => [k * 0.5 - 20, 1.6 * Math.sin((k * 0.5 * 2 * Math.PI) / 8), 0])
    const off = (fit: boolean) => Math.max(...points(tube(chain(wave, 1), { fit }).mesh).filter(p => Math.abs(p[0]) < 14).map(p => Math.abs(toLine(wave, p) - 1)))
    const loose = off(false), fitted = off(true)
    expect(loose).toBeGreaterThan(0.3)
    expect(fitted).toBeLessThan(0.16)
    expect(selfCrossings(tube(chain(wave, 1), { fit: true }).mesh).pairs).toBe(0)
    // With branches off the wave, the rings round each branch's face stay where they are, or the face tips into the
    // branch and the two cross.
    const trunk = Array.from({ length: 81 }, (_, k): P => [k * 0.5 - 20, 2 * Math.sin((k * 0.5 * 2 * Math.PI) / 8), 0])
    const segs: number[] = chain(trunk, 1)
    for (let k = 6; k < 76; k += 5) {
      const p = trunk[k], up = k % 10 < 5 ? 1 : -1
      segs.push(...chain(Array.from({ length: 9 }, (_, j): P => [p[0] + 0.3 * j, p[1] + up * 0.8 * j, p[2] + 0.3 * j * ((k % 3) - 1)]), 0.7))
    }
    const branched = tube(segs, { joint: JOINT, fit: true })
    expect(edgeProblems(branched.mesh.indices)).toBe(0)
    expect(selfCrossings(branched.mesh).pairs).toBe(0)
  })
})

describe('Shared-seam forks (Forks: Shared)', () => {
  // A trunk 2 mm wide and two arms 1.4 mm wide, 60° apart: a fork of like width with room round it.
  const y = () => [...chain(line([0, 0, 0], [0, 0, 20], 20), 2), ...chain(line([0, 0, 20], [8, 0, 34], 16), 1.4), ...chain(line([0, 0, 20], [-8, 0, 34], 16), 1.4)]
  const seam = (segs: number[], options: PipeOptions = {}) => pipeNet(Float64Array.from(segs), undefined, { joint: JOINT, forks: 'seam', ...options })

  it('ends three tubes of like width at their fork, their last rings sharing two poles and three seams', () => {
    const { net, stats } = seam(y())
    expect(stats.seams).toBe(1)
    expect(stats.branches).toBe(0) // nothing grafted
    expect(quadEdgeProblems(net.quads)).toBe(0)
    // Two star points, the poles, with 6 quads round each; the caps' corners have 3; every other point 4.
    const valence = new Map<number, number>()
    for (const v of net.quads) valence.set(v, (valence.get(v) ?? 0) + 1)
    const counts = [...valence.values()]
    expect(counts.filter(n => n === 6)).toHaveLength(2)
    expect(counts.filter(n => n !== 3 && n !== 4 && n !== 6)).toHaveLength(0)
    const mesh = skinNet(net, 2)
    expect(edgeProblems(mesh.indices)).toBe(0)
    expect(pieces(mesh.indices, mesh.positions.length / 3)).toBe(1)
    expect(selfCrossings(mesh, { withinPieces: true }).pairs).toBe(0)
  })

  it('keeps grafts where a branch is thin or forks crowd, and Graft builds the net as before', () => {
    // A twig a quarter of its trunk's width; two forks 2 mm apart on a trunk 2 mm wide; an arm that ends 2 mm out.
    const twig = [...chain(line([0, 0, 0], [0, 0, 30], 30), 2), ...chain(line([0, 0, 15], [10, 0, 20], 11), 0.5)]
    const crowded = [...chain(line([0, 0, 0], [0, 0, 30], 30), 2), ...chain(line([0, 0, 14], [10, 0, 20], 11), 1.6), ...chain(line([0, 0, 16], [-10, 0, 22], 11), 1.6)]
    const stub = [...chain(line([0, 0, 0], [0, 0, 20], 20), 2), ...chain(line([0, 0, 20], [8, 0, 34], 16), 1.4), ...chain(line([0, 0, 20], [-1.1, 0, 21.7], 2), 1.4)]
    for (const segs of [twig, crowded, stub]) {
      const { net, stats } = seam(segs)
      expect(stats.seams).toBe(0)
      expect(quadEdgeProblems(net.quads)).toBe(0)
    }
    const plain = pipeNet(Float64Array.from(y()), undefined, { joint: JOINT }), graft = pipeNet(Float64Array.from(y()), undefined, { joint: JOINT, forks: 'graft' })
    expect(plain.stats.seams).toBe(0)
    // Grafted, an arm grows out of the trunk that runs on through the fork.
    expect(plain.stats.branches).toBe(1)
    expect(graft.stats.branches).toBe(1)
    expect(Array.from(graft.net.positions)).toEqual(Array.from(plain.net.positions))
    expect(Array.from(graft.net.quads)).toEqual(Array.from(plain.net.quads))
  })

  it('fills the crotch more as Node smoothing rises, closed all the way', () => {
    const volumes = [0, 0.5, 1].map(node => {
      const mesh = skinNet(seam(y(), { node }).net, 2)
      expect(edgeProblems(mesh.indices)).toBe(0)
      expect(selfCrossings(mesh, { withinPieces: true }).pairs).toBe(0)
      return signedVolume(mesh.positions, mesh.indices)
    })
    expect(volumes[1]).toBeGreaterThan(volumes[0] * 1.005)
    expect(volumes[2]).toBeGreaterThan(volumes[1] * 1.005)
  })

  it('keeps a tube from a graft to a shared-seam fork, which is no twig, though it lies inside the tube it leaves', () => {
    // A thick tube of two long segments; a bridge 3 mm up from its middle to a fork still inside it; two thin arms out.
    // Taken for a twig inside its tube, the bridge was dropped and the fork's ring left open (found on the Lattice
    // preset's network).
    const segs = [-20, 0, 0, 0, 0, 0, 4, 4, 0, 0, 0, 20, 0, 0, 4, 4,
      ...chain(line([0, 0, 0], [0, 0, 3], 3), 0.5), ...chain(line([0, 0, 3], [-9, 0, 15], 15), 0.5), ...chain(line([0, 0, 3], [9, 0, 15], 15), 0.5)]
    const { net, stats } = seam(segs)
    expect(stats.seams).toBe(1)
    expect(quadEdgeProblems(net.quads)).toBe(0)
  })
})

describe('Round joints and Ring points', () => {
  // How round a tube is, cut square across at o along d: its widest width over its narrowest, own surface only.
  function aspect(mesh: { positions: ArrayLike<number>; indices: ArrayLike<number> }, o: P, d: P, reach: number) {
    const P = mesh.positions, I = mesh.indices, pts: P[] = []
    for (let t = 0; t < I.length; t += 3) {
      const v = [0, 1, 2].map(k => [P[I[t + k] * 3], P[I[t + k] * 3 + 1], P[I[t + k] * 3 + 2]] as P)
      const h = v.map(p => (p[0] - o[0]) * d[0] + (p[1] - o[1]) * d[1] + (p[2] - o[2]) * d[2])
      for (let k = 0; k < 3; k++) {
        const a = h[k], b = h[(k + 1) % 3]
        if ((a < 0) === (b < 0)) continue
        const s = a / (a - b), p = v[k], q = v[(k + 1) % 3], x: P = [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s]
        if (Math.hypot(x[0] - o[0], x[1] - o[1], x[2] - o[2]) <= reach) pts.push(x)
      }
    }
    const e1: P = [0, 1, 0], e2: P = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]]
    let lo = Infinity, hi = 0
    for (let k = 0; k < 36; k++) {
      const a = (k * Math.PI) / 36, w = [0, 1, 2].map(i => e1[i] * Math.cos(a) + e2[i] * Math.sin(a))
      const proj = pts.map(p => p[0] * w[0] + p[1] * w[1] + p[2] * w[2]), width = Math.max(...proj) - Math.min(...proj)
      lo = Math.min(lo, width); hi = Math.max(hi, width)
    }
    return hi / lo
  }
  // A trunk 2 mm wide, and a branch 1.2 mm wide leaving it at about 63°: it takes a whole face.
  const segs = [...chain(line([0, 0, 0], [0, 0, 30], 30), 2), ...chain(line([0, 0, 15], [10, 0, 20], 11), 1.2)]
  const d: P = [10 / Math.hypot(10, 5), 0, 5 / Math.hypot(10, 5)]

  it('starts a thick branch round from its joint, and builds the tubes as before when off', () => {
    const at = (round: boolean) => {
      const { net } = pipeNet(Float64Array.from(segs), undefined, { joint: JOINT, round }), mesh = skinNet(net, 2)
      expect(edgeProblems(mesh.indices)).toBe(0)
      return aspect(mesh, [d[0] * 2.4, 0, 15 + d[2] * 2.4], d, 2.4)
    }
    const flat = at(false), round = at(true)
    expect(round).toBeLessThan(flat - 0.1)
    const plain = pipeNet(Float64Array.from(segs), undefined, { joint: JOINT }).net, off = pipeNet(Float64Array.from(segs), undefined, { joint: JOINT, round: false }).net
    expect(Array.from(off.positions)).toEqual(Array.from(plain.positions))
  })

  // Ring points 6: hexagon rings; a whole-face branch takes two faces side by side, a thin one an inset in them.
  const six = (segs: number[], options: PipeOptions = {}) => {
    const { net, stats } = pipeNet(Float64Array.from(segs), undefined, { joint: JOINT, ring: 6, ...options }), mesh = skinNet(net, 2)
    const I = mesh.indices, V = new Set(I).size, F = I.length / 3
    return { net, stats, mesh, netProblems: quadEdgeProblems(net.quads), problems: edgeProblems(I), pieces: pieces(I, mesh.positions.length / 3), genus: (2 - (V - 1.5 * F + F)) / 2, volume: signedVolume(mesh.positions, I) }
  }

  it('with 6 ring points, makes a straight vein a closed tube round within half a percent of the vein', () => {
    const r = six(chain(line([-10, 0, 0], [10, 0, 0], 20), 1))
    expect(r.netProblems).toBe(0)
    expect(r.net.quads.length / 4 % 6).toBe(4) // six quads a band, and two for each end's hexagon
    const P = skinNet(r.net, 3).positions
    let lo = Infinity, hi = 0
    for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i]) < 4) { const q = Math.hypot(P[i + 1], P[i + 2]); lo = Math.min(lo, q); hi = Math.max(hi, q) }
    expect(lo).toBeGreaterThan(0.995)
    expect(hi).toBeLessThan(1.005)
  })

  it('with 6 ring points, grows whole-face and inset branches, loops and every cap type as one closed piece', () => {
    const c = Math.cos(40 * Math.PI / 180), s = Math.sin(40 * Math.PI / 180)
    const trunk = chain(line([0, 0, 0], [30, 0, 0], 30), 1.2)
    for (let k = 4; k < 28; k += 2) { const a = k * 1.3; trunk.push(...chain(line([k, 0, 0], [k + 2, 6 * Math.cos(a), 6 * Math.sin(a)], 6), 0.4)) }
    const cases: [string, number[], number][] = [
      ['T', [...chain(line([-10, 0, 0], [10, 0, 0], 20), 1), ...chain(line([0, 0, 0], [0, 8, 0], 8), 0.5)], 0],
      ['Y', [...chain(line([0, -10, 0], [0, 0, 0], 10), 1), ...chain(line([0, 0, 0], [8 * s, 8 * c, 0], 8), 0.8), ...chain(line([0, 0, 0], [-8 * s, 8 * c, 0], 8), 0.8)], 0],
      ['twelve twigs', trunk, 0],
      ['side branch', segs, 0],
      // Two thick branches off one stretch, a quarter turn apart: their two-face openings mustn't share a face.
      ['two off one stretch', [...chain(line([-10, 0, 0], [10, 0, 0], 20), 1), ...chain(line([0, 0, 0], [0, 8, 0], 8), 0.6), ...chain(line([0, 0, 0], [0, 0, 8], 8), 0.6)], 0],
      ['loop with a tail', [...loopSegs(0.7), ...chain(line([10, 10, 0], [16, 16, 0], 8), 0.5)], 1],
    ]
    for (const [name, sg, genus] of cases) for (const cap of ['round', 'flat'] as const) {
      const r = six(sg, { cap })
      expect(r.netProblems, `${name}, ${cap}`).toBe(0)
      expect(r.problems, `${name}, ${cap}`).toBe(0)
      expect(r.pieces, `${name}, ${cap}`).toBe(1)
      expect(r.genus, `${name}, ${cap}`).toBe(genus)
      expect(r.volume, `${name}, ${cap}`).toBeGreaterThan(0)
      expect(r.stats.loose, `${name}, ${cap}`).toBe(0)
    }
    expect(six(trunk).stats.branches).toBe(12)
    // Cap type None: every end left open, the rest closed.
    const open = six(cases[0][1], { cap: 'none' })
    expect(open.net.open).toBe(true)
  })

  it('with 6 ring points, starts a thick branch rounder from its joint than 4 do', () => {
    const at = (ring: 4 | 6) => aspect(skinNet(pipeNet(Float64Array.from(segs), undefined, { joint: JOINT, ring }).net, 2), [d[0] * 2.4, 0, 15 + d[2] * 2.4], d, 2.4)
    expect(at(6)).toBeLessThan(at(4) - 0.1)
  })

  it('with 6 ring points, grafts every fork, Forks Shared or not', () => {
    const c = Math.cos(40 * Math.PI / 180), s = Math.sin(40 * Math.PI / 180)
    const y = [...chain(line([0, -10, 0], [0, 0, 0], 10), 1), ...chain(line([0, 0, 0], [8 * s, 8 * c, 0], 8), 0.8), ...chain(line([0, 0, 0], [-8 * s, 8 * c, 0], 8), 0.8)]
    expect(pipeNet(Float64Array.from(y), undefined, { joint: JOINT, forks: 'seam' }).stats.seams).toBe(1)
    const r = six(y, { forks: 'seam' })
    expect(r.stats.seams).toBe(0)
    expect(r.problems).toBe(0)
  })
})

describe('Smooth tubes as 1.18.0 built them', () => {
  // A small saved network (a joint in a grown design), its net from 1.18.0's code: points, quads, and checksums of the
  // points (to 1e-6 mm) and of the quads. Ring points 4 (the default) must build exactly this.
  const segs = Float64Array.from((JSON.parse(readFileSync('test-fixtures/join43-segs.json', 'utf8')) as { segs: number[] }).segs)
  for (const [v, points, quads, sum, qs] of [[{}, 156, 168, -12310010089, 150263], [{ round: true }, 156, 168, -12310010089, 150263], [{ cap: 'flat', segment: 2 }, 152, 164, -12259344129, 143065]] as const) {
    it(`builds 4-point rings exactly as 1.18.0: ${JSON.stringify(v)}`, () => {
      const net = pipeNet(segs, undefined, { ...PIPE, ...v }).net
      let s = 0; net.positions.forEach((x, i) => { s += Math.round(x * 1e6) * ((i % 7) + 1) })
      let q = 0; net.quads.forEach((x, i) => { q += x * ((i % 5) + 1) })
      expect([net.positions.length / 3, net.quads.length / 4, s, q]).toEqual([points, quads, sum, qs])
    })
  }
  it('builds 4-point rings exactly as 1.18.0 where a twig is a bump', () => {
    const b = Float64Array.from((JSON.parse(readFileSync('test-fixtures/bean619-segs.json', 'utf8')) as { segs: number[] }).segs)
    const net = pipeNet(b, undefined, PIPE).net
    let s = 0; net.positions.forEach((x, i) => { s += Math.round(x * 1e6) * ((i % 7) + 1) })
    let q = 0; net.quads.forEach((x, i) => { q += x * ((i % 5) + 1) })
    expect([net.positions.length / 3, net.quads.length / 4, s, q]).toEqual([136, 134, -2361307426, 101336])
  })
})

describe('Entry points', () => {
  // A trunk coming in from an entry point on the skin at the origin (down −y, radius 1, 4 mm) to a fork of two 6 mm
  // branches (radius 0.6), with Cap type Round.
  const along = (pts: number[][], r: number) => pts.slice(1).flatMap((p, i) => [...pts[i], ...p, r, r])
  const segs = Float64Array.from([...along([[0, 0, 0], [0, -1, 0], [0, -2, 0], [0, -3, 0], [0, -4, 0]], 1), ...along([[0, -4, 0], [2, -6, 0], [4, -8, 0], [6, -10, 0]], 0.6), ...along([[0, -4, 0], [-2, -6, 0], [-4, -8, 0], [-6, -10, 0]], 0.6)])
  const reach = (forks: 'graft' | 'rhino', ends?: number[]) => {
    const { net } = pipeNet(segs, undefined, { ...PIPE, forks, cap: 'round', rhino: { ...PIPE.rhino, curves: 'grown' }, ends: ends ?? [] }), sk = skinNet(net, 2)
    // How far past the entry (up +y), and past a branch's tip along it.
    let up = -Infinity, tip = -Infinity
    const d = [Math.SQRT1_2, -Math.SQRT1_2, 0]
    for (let i = 0; i < sk.positions.length; i += 3) {
      up = Math.max(up, sk.positions[i + 1])
      tip = Math.max(tip, (sk.positions[i] - 6) * d[0] + (sk.positions[i + 1] + 10) * d[1])
    }
    return { up, tip }
  }
  it('ends the vein flat at the skin where the vessel comes in, even with round caps, so it doesn’t bulge out', () => {
    for (const forks of ['graft', 'rhino'] as const) {
      const round = reach(forks), flush = reach(forks, [0, 0, 0])
      expect(round.up).toBeGreaterThan(0.5)
      expect(flush.up).toBeLessThan(forks === 'rhino' ? 1e-6 : 0.2)
      // The other tips stay round.
      expect(flush.tip).toBeCloseTo(round.tip, 9)
      expect(flush.tip).toBeGreaterThan(0.3)
    }
  })
  it('keeps that flat end at the skin however close its rings are, as Resample or a short Segment sets them', () => {
    // The last ring can move back only half way to the one before it, and the rest of its rim went past the skin.
    const sunk = (step: number) => {
      const n = Math.round(4 / step), trunk = along(Array.from({ length: n + 1 }, (_, i) => [0, (-4 * i) / n, 0]), 1)
      const { net } = pipeNet(Float64Array.from([...trunk, ...segs.slice(4 * 8)]), undefined, { ...PIPE, segment: step, ends: [0, 0, 0] }), sk = skinNet(net, 2)
      expect(edgeProblems(sk.indices)).toBe(0)
      let up = -Infinity
      for (let i = 0; i < sk.positions.length; i += 3) up = Math.max(up, sk.positions[i + 1])
      return up
    }
    for (const step of [1, 0.3, 0.1, 0.05]) expect(sunk(step)).toBeLessThan(0.001)
  })
})
