import { describe, expect, it } from 'vitest'
import { lens, sphere, vase } from '../lib/models'
import { Engine, type EngineState, type GrowthParams, type Root } from './engine'
import { buildSdf, InsideDomain, scatterInside } from './inside'
import { PointTree } from './kdtree'
import { separateWidths, systemGap, trimDeadEnds, veinWidths } from './network'
import { Rng } from './random'
import { scatterSurface, SurfaceDomain } from './surface'

const base: GrowthParams = {
  segment: 1, kill: 2, attraction: 0, topology: 'open', inertia: 0.25, wiggle: 0.1, pull: 0, pullMode: 'up', crowd: 0.45,
  clearance: 0.8, minLoop: 8, maxPoints: 200_000, seed: 3,
}

// A small ball, its distance grid and attractors, shared by the inside tests.
const ball = sphere(15, 3)
const { sdf } = buildSdf(ball, 70)
const inside = new InsideDomain(sdf)

function grow(e: Engine, cap = 2000) {
  for (let s = 0; s < cap && e.stepOnce() && !e.done; s++) { /* grow */ }
  return e
}

function fingerprint(e: Engine) {
  let h = 0
  for (let i = 0; i < e.points; i++) h = (h * 31 + Math.round(e.x[i] * 1e6) + 7 * Math.round(e.y[i] * 1e6) + 13 * Math.round(e.z[i] * 1e6) + e.parent[i]) % 2147483647
  return { points: e.points, step: e.step, live: e.live, joins: e.joins.length, links: e.links.length, h }
}

describe('PointTree', () => {
  it('finds the nearest point, and the lower index on a tie, as a full search does', () => {
    const rng = new Rng(9)
    const n = 500, xs = new Float64Array(n), ys = new Float64Array(n), zs = new Float64Array(n)
    // Coordinates on a coarse lattice, so equal distances happen.
    for (let i = 0; i < n; i++) { xs[i] = Math.floor(rng.next() * 8); ys[i] = Math.floor(rng.next() * 8); zs[i] = Math.floor(rng.next() * 8) }
    const ids = Array.from({ length: n }, (_, i) => i)
    const tree = new PointTree(xs, ys, zs, ids)
    for (let q = 0; q < 300; q++) {
      const qx = rng.next() * 8, qy = Math.floor(rng.next() * 8) + 0.5, qz = Math.floor(rng.next() * 8)
      let best = Infinity, id = -1
      for (let i = 0; i < n; i++) { const d = (xs[i] - qx) ** 2 + (ys[i] - qy) ** 2 + (zs[i] - qz) ** 2; if (d < best) { best = d; id = i } }
      tree.nearest(qx, qy, qz, Infinity, -1)
      expect(tree.bestD2).toBe(best)
      expect(tree.bestId).toBe(id)
    }
  })

  it('hands points over nearest first, the lower index first on a tie, up to a bound, as a full sort does', () => {
    const rng = new Rng(4)
    const n = 400, xs = new Float64Array(n), ys = new Float64Array(n), zs = new Float64Array(n)
    for (let i = 0; i < n; i++) { xs[i] = Math.floor(rng.next() * 6); ys[i] = Math.floor(rng.next() * 6); zs[i] = Math.floor(rng.next() * 6) }
    // Every other point, so the tree's indices aren't its positions in the arrays.
    const ids = Array.from({ length: n / 2 }, (_, i) => i * 2 + 1)
    const tree = new PointTree(xs, ys, zs, ids)
    for (let q = 0; q < 200; q++) {
      const qx = Math.floor(rng.next() * 6), qy = Math.floor(rng.next() * 6) + (q % 2) * 0.5, qz = Math.floor(rng.next() * 6)
      const d2 = (i: number) => (xs[i] - qx) ** 2 + (ys[i] - qy) ** 2 + (zs[i] - qz) ** 2
      const sorted = [...ids].sort((a, b) => d2(a) - d2(b) || a - b)
      // A bound at some point's distance, with an index on it: ties below the index are in, the rest out.
      const edge = sorted[Math.floor(rng.next() * sorted.length)], limit = q % 3 === 0 ? Infinity : d2(edge), below = q % 3 === 0 ? -1 : edge
      const want = sorted.filter(i => d2(i) < limit || (d2(i) === limit && i < below))
      const stop = Math.floor(rng.next() * (want.length + 2))
      const got: number[] = []
      tree.ordered(qx, qy, qz, limit, below, (id, dd) => { expect(dd).toBe(d2(id)); got.push(id); return got.length === stop })
      expect(got).toEqual(want.slice(0, stop || want.length))
      // Depth first, with a test: the nearest point the test takes, within the bound.
      const takes = (id: number) => (id * 7919) % 5 === 0
      tree.nearestWhere(qx, qy, qz, limit, below, takes)
      const first = want.find(takes)
      expect(tree.bestId).toBe(first ?? below)
      if (first !== undefined) expect(tree.bestD2).toBe(d2(first))
    }
  })
})

describe('Inside', () => {
  const placed = scatterInside(inside, { count: 1500, placement: 'even', seed: 2, clearance: base.clearance, shell: 3 })
  const root = inside.rootFromSkin([0, 0, -15], [0, 0, -1], base.clearance, base.segment)!

  it('grows against a full Pull, which bends veins toward it but never turns one back', () => {
    // From the top of the ball with Pull up at 100 %, every vein grows down against the pull. Added whole, the pull
    // left them no drive and nothing grew; with its backward part left out, they reach the attractors below.
    const top = inside.rootFromSkin([0, 0, 15], [0, 0, 1], base.clearance, base.segment)!
    const e = grow(new Engine(inside, { p: placed.p, n: null }, { ...base, pull: 1, pullMode: 'up' }, { roots: [top] }))
    expect(e.points).toBeGreaterThan(500)
    expect(e.live).toBeLessThan(0.05 * 1500)
  })

  it('places a skin root as deep as its trunk is wide, past the clearance, or as deep as before where there’s no room', () => {
    const depth = (r: { at: number[] }) => -inside.at(r.at[0], r.at[1], r.at[2])
    expect(depth(inside.rootFromSkin([0, 0, -15], [0, 0, -1], base.clearance, base.segment, 2.5)!)).toBeGreaterThanOrEqual(base.clearance + 2.5)
    expect(depth(root)).toBeLessThan(base.clearance + base.segment)
    // A trunk wider than the ball has room for: the root goes where it would without one.
    expect(depth(inside.rootFromSkin([0, 0, -15], [0, 0, -1], base.clearance, base.segment, 40)!)).toBeCloseTo(depth(root), 9)
  })

  it('doesn’t start a vein back up alongside the root’s segment from its entry, a few degrees off it', () => {
    // A deep root: its segment from the entry point is 4.8 mm long. Three attractors lie just off that segment, past
    // the kill distance of both its ends, so the root would grow straight back beside it; others lie well away.
    const deep = { ...inside.rootFromSkin([0, 0, -15], [0, 0, -1], base.clearance, base.segment, 4)!, system: 0 }
    const near = [[0.3, 0, -12.5], [-0.3, 0.1, -12.4], [0.2, -0.25, -12.6]], away = [[6, 0, -7], [-6, 2, -6], [0, -6, -5], [3, 5, -4]]
    const e = grow(new Engine(inside, { p: Float64Array.from([...near, ...away].flat()), n: null }, base, { roots: [deep] }))
    expect(e.points).toBeGreaterThan(8)
    const [ex, ey, ez] = deep.entry, [rx, ry, rz] = deep.at, ux = ex - rx, uy = ey - ry, uz = ez - rz, L2 = ux * ux + uy * uy + uz * uz
    const fixed = new Set(e.fixedPoints())
    for (let i = 0; i < e.points; i++) {
      if (e.parent[i] < 0 || fixed.has(i) || fixed.has(e.parent[i])) continue
      const t = Math.max(0, Math.min(1, ((e.x[i] - rx) * ux + (e.y[i] - ry) * uy + (e.z[i] - rz) * uz) / L2))
      expect(Math.hypot(rx + t * ux - e.x[i], ry + t * uy - e.y[i], rz + t * uz - e.z[i])).toBeGreaterThanOrEqual(base.crowd * base.segment)
    }
  })

  it('places the exact count of attractors, all clear of the wall', () => {
    expect(placed.p.length / 3).toBe(1500)
    for (let i = 0; i < placed.p.length; i += 3) expect(-inside.at(placed.p[i], placed.p[i + 1], placed.p[i + 2])).toBeGreaterThan(base.clearance)
  })

  it('keeps every vein point inside and at least the edge clearance from the wall', () => {
    const e = grow(new Engine(inside, { p: placed.p, n: null }, base, { roots: [root] }))
    expect(e.points).toBeGreaterThan(500)
    const fixed = new Set(e.fixedPoints())
    for (let i = 0; i < e.points; i++) if (!fixed.has(i)) expect(-inside.at(e.x[i], e.y[i], e.z[i])).toBeGreaterThanOrEqual(base.clearance - 1e-9)
    // Segments too, sampled along their length: none cuts the wall.
    for (let v = 0; v < e.points; v++) {
      const p = e.parent[v]
      if (p < 0 || fixed.has(p)) continue
      for (let t = 0.25; t < 1; t += 0.25) expect(-inside.at(e.x[p] + (e.x[v] - e.x[p]) * t, e.y[p] + (e.y[v] - e.y[p]) * t, e.z[p] + (e.z[v] - e.z[p]) * t)).toBeGreaterThan(base.clearance - 0.05)
    }
  })

  it('carries on bit for bit after a save half way through', () => {
    const whole = grow(new Engine(inside, { p: placed.p, n: null }, base, { roots: [root] }))
    const first = new Engine(inside, { p: placed.p, n: null }, base, { roots: [root] })
    for (let s = 0; s < 25; s++) first.stepOnce()
    const saved: EngineState = JSON.parse(JSON.stringify({ ...first.snapshot(), x: [...first.x], y: [...first.y], z: [...first.z], n: [...first.normals()], parent: [...first.parent], sys: [...first.sys], joins: [...first.joins], links: [...first.links], used: [...first.used] }))
    const resumed = grow(new Engine(inside, { p: placed.p, n: null }, base, { state: saved }))
    expect(fingerprint(resumed)).toEqual(fingerprint(whole))
  })

  describe('Space forks', () => {
    // Murray widths as the app grows with them, a ball of 300 attractors and a deep skin root.
    const widths = { rule: 'murray' as const, tip: 0.8, max: 5, exponent: 2.5 }
    const few = scatterInside(inside, { count: 300, placement: 'even', seed: 5, clearance: base.clearance, shell: 3 })
    const deep = { ...inside.rootFromSkin([0, 0, -15], [0, 0, -1], base.clearance, base.segment, 2.5)!, system: 0 }
    const grown = (spaceForks: number) => grow(new Engine(inside, { p: few.p, n: null }, { ...base, widths, spaceForks }, { roots: [deep] }), 4000)
    const forksOf = (e: Engine) => {
      const kids = new Array(e.points).fill(0)
      for (let v = 0; v < e.points; v++) if (e.parent[v] >= 0) kids[e.parent[v]]++
      return { four: kids.filter(k => k >= 3).length, next: [...kids.keys()].filter(v => kids[v] >= 2 && e.parent[v] >= 0 && kids[e.parent[v]] >= 2).length }
    }

    it('starts a branch where there’s room along the vein, not at a fork already, so no fork becomes a 4-way one', () => {
      const off = grown(0), on = grown(2.5)
      expect(forksOf(off).four).toBeGreaterThan(5)
      expect(forksOf(on).four).toBe(0)
      expect(forksOf(on).next).toBeLessThan(forksOf(off).next)
      // It reaches every attractor, as growing without it does.
      expect(on.done).toBe('reached')
      expect(on.live).toBe(0)
    })

    it('never starts a branch heading back down the vein it leaves, as one moved past its attractors would', () => {
      // A branch that turns more than 105° from the way its vein came in runs back beside that thicker vein, and the
      // two tubes cross. Growing without the rule makes a few here; letting a moved branch leave at 45° from the vein
      // behind it, as 1.21.0 did, made 43.
      const backward = (e: Engine) => {
        const kids: number[][] = Array.from({ length: e.points }, () => [])
        for (let v = 0; v < e.points; v++) if (e.parent[v] >= 0) kids[e.parent[v]].push(v)
        let n = 0
        for (let v = 0; v < e.points; v++) {
          const u = e.parent[v]
          if (u < 0 || kids[v].length < 2) continue
          for (const c of kids[v]) {
            const a = [e.x[v] - e.x[u], e.y[v] - e.y[u], e.z[v] - e.z[u]], b = [e.x[c] - e.x[v], e.y[c] - e.y[v], e.z[c] - e.z[v]]
            if ((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b)) < Math.cos((105 * Math.PI) / 180)) n++
          }
        }
        return n
      }
      expect(backward(grown(0))).toBeGreaterThan(0)
      expect(backward(grown(2.5))).toBeLessThanOrEqual(backward(grown(0)))
    })

    it('keeps up where tubes are wide for their segments, and many branches wait for room each step', () => {
      // Each branch looked along the tree again for every point it could move to, sorting its queue at every point: here
      // about 2,000 times as long as growing without the rule (246 s), and Organ vessels at 10,000 attractors, a 1 mm kill
      // distance and 0.5 mm segments wasn't done in 90 s. Now about 18 times, and up to 53 where other work on the computer
      // came and went between the timings, so the limit is well above that. Growth past it is stopped, as it has failed.
      const many = scatterInside(inside, { count: 3000, placement: 'even', seed: 6, clearance: base.clearance, shell: 3 }), LIMIT = 100
      const time = (spaceForks: number, most = Infinity) => {
        const t = performance.now(), e = new Engine(inside, { p: many.p, n: null }, { ...base, segment: 0.3, kill: 0.7, widths: { ...widths, tip: 1.5, max: 6 }, spaceForks }, { roots: [deep] })
        for (let s = 0; s < 4000 && performance.now() - t < most && e.stepOnce() && !e.done; s++) { /* grow */ }
        return { ms: performance.now() - t, e }
      }
      time(0)
      const off = Math.min(time(0).ms, time(0).ms, time(0).ms)
      const on = time(2.5, LIMIT * off)
      expect(on.ms / off).toBeLessThan(LIMIT)
      expect(on.e.spacing.waited).toBeGreaterThan(1000)
    })

    it('counts the attractors wide tubes leave with no vein near them, once growth stops', () => {
      const wide = (spaceForks: number) => new Engine(inside, { p: few.p, n: null }, { ...base, kill: 1, widths: { rule: 'even', tip: 5, max: 5, exponent: 2.5 }, spaceForks }, { roots: [deep] })
      const e = wide(2.5)
      e.stepOnce()
      expect(e.missed()).toBe(0)
      grow(e, 4000)
      // Counted the long way.
      let far = 0
      for (let s = 0; s < 300; s++) if (e.used[s]) {
        let d = Infinity
        for (let v = 0; v < e.points; v++) d = Math.min(d, Math.hypot(few.p[s * 3] - e.x[v], few.p[s * 3 + 1] - e.y[v], few.p[s * 3 + 2] - e.z[v]))
        if (d >= 2) far++
      }
      expect(far).toBeGreaterThan(30)
      expect(e.missed()).toBe(far)
      expect(grow(wide(0), 4000).missed()).toBeLessThan(far / 10)
    })

    it('makes no 4-way fork even where growth would otherwise stop, from the branches that waited for room', () => {
      // 600 attractors: here a fork that waited for room, grown once nothing else did, took a third branch three times.
      const many = scatterInside(inside, { count: 600, placement: 'even', seed: 6, clearance: base.clearance, shell: 3 })
      const e = grow(new Engine(inside, { p: many.p, n: null }, { ...base, widths, spaceForks: 2.5 }, { roots: [deep] }), 4000)
      expect(e.spacing.waited).toBeGreaterThan(0)
      expect(forksOf(e).four).toBe(0)
    })

    it('carries on bit for bit after a save half way through', () => {
      const whole = grown(2.5)
      const params = { ...base, widths, spaceForks: 2.5 }, first = new Engine(inside, { p: few.p, n: null }, params, { roots: [deep] })
      for (let s = 0; s < 20; s++) first.stepOnce()
      const saved: EngineState = JSON.parse(JSON.stringify({ ...first.snapshot(), x: [...first.x], y: [...first.y], z: [...first.z], n: [...first.normals()], parent: [...first.parent], sys: [...first.sys], joins: [...first.joins], links: [...first.links], used: [...first.used] }))
      const resumed = grow(new Engine(inside, { p: few.p, n: null }, params, { state: saved }), 4000)
      expect(fingerprint(resumed)).toEqual(fingerprint(whole))
    })
  })
})

describe('Surface', () => {
  const sheet = vase()
  const dom = new SurfaceDomain(sheet)
  const params = { ...base, clearance: 1 }
  const placed = scatterSurface(dom, { count: 2500, placement: 'even', seed: 4, clearance: params.clearance })
  const roots: Root[] = dom.rimRoots(4, 2)

  it('finds the vase mouth as its one open rim', () => {
    expect(dom.rims.length).toBe(1)
    expect(roots.length).toBe(4)
  })

  it('keeps every vein point on the skin and the clearance from the rim', () => {
    const e = grow(new Engine(dom, placed, params, { roots }))
    expect(e.points).toBeGreaterThan(300)
    const s = new Float64Array(6)
    for (let i = 0; i < e.points; i++) {
      dom.snap(e.x[i], e.y[i], e.z[i], s)
      expect(Math.hypot(s[0] - e.x[i], s[1] - e.y[i], s[2] - e.z[i])).toBeLessThan(1e-4)
    }
    // Roots are placed 2 mm in; every grown point keeps the 1 mm clearance.
    for (let i = roots.length; i < e.points; i++) expect(dom.rimDistance(e.x[i], e.y[i], e.z[i], 5)).toBeGreaterThanOrEqual(params.clearance - 1e-9)
  })

  it('never pairs an attractor with a vein whose skin faces the other way', () => {
    expect(dom.sees(0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0)).toBe(false)
    expect(dom.sees(0, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0)).toBe(true)
  })

  it('carries on bit for bit after a save half way through', () => {
    const whole = grow(new Engine(dom, placed, params, { roots }))
    const first = new Engine(dom, placed, params, { roots })
    for (let s = 0; s < 30; s++) first.stepOnce()
    const resumed = grow(new Engine(dom, placed, params, { state: first.snapshot() }))
    expect(fingerprint(resumed)).toEqual(fingerprint(whole))
  })
})

describe('Two systems', () => {
  const shape = lens(30, 13, 12, 3)
  const { sdf: lensSdf } = buildSdf(shape, 80)
  const dom = new InsideDomain(lensSdf)
  const widths = { rule: 'murray' as const, tip: 0.5, max: 3, exponent: 2.5 }
  const inlet = { ...dom.rootFromSkin([-30, 0, 0], [-1, 0, 0], 0.8, 1)!, system: 0 }
  const outlet = { ...dom.rootFromSkin([30, 0, 0], [1, 0, 0], 0.8, 1)!, system: 1 }

  it('Interweave keeps the systems a gap apart, once widths are capped where they pass close', () => {
    const placed = scatterInside(dom, { count: 2400, placement: 'even', seed: 5, clearance: 0.8, shell: 3 })
    const sys = Uint8Array.from({ length: placed.p.length / 3 }, (_, i) => i % 2)
    const params: GrowthParams = { ...base, systems: 2, coupling: 'interweave', gap: 0.4, repel: 0.3, widths }
    const e = grow(new Engine(dom, { p: placed.p, n: null, sys }, params, { roots: [inlet, outlet] }))
    expect([0, 1].map(t => e.sys.filter(s => s === t).length).every(c => c > 200)).toBe(true)
    const murray = veinWidths(e.parent, e.points, widths)
    const capped = separateWidths(e.x, e.y, e.z, e.parent, e.sys, e.points, murray, 0.4)
    expect(capped.closest).toBeGreaterThanOrEqual(0.4 - 1e-6)
    expect(systemGap(e.x, e.y, e.z, e.parent, e.sys, e.points, capped.widths)).toBeGreaterThanOrEqual(0.4 - 1e-6)
    // Without the cap, the Murray widths that grew afterwards bring tubes closer than the gap.
    expect(systemGap(e.x, e.y, e.z, e.parent, e.sys, e.points, murray)).toBeLessThan(0.4)
  })

  it('Grow as a front keeps the gap and carries on bit for bit after a save while the front still spreads', () => {
    const placed = scatterInside(dom, { count: 2400, placement: 'even', seed: 5, clearance: 0.8, shell: 3 })
    const sys = Uint8Array.from({ length: placed.p.length / 3 }, (_, i) => i % 2)
    const params: GrowthParams = { ...base, systems: 2, coupling: 'interweave', gap: 0.4, repel: 0.3, widths, front: 40 }
    const start = () => new Engine(dom, { p: placed.p, n: null, sys }, params, { roots: [inlet, outlet] })
    const whole = grow(start())
    // The front changes how it grows, and holds attractors back until it reaches them.
    expect(fingerprint(whole)).not.toEqual(fingerprint(grow(new Engine(dom, { p: placed.p, n: null, sys }, { ...params, front: 0 }, { roots: [inlet, outlet] }))))
    const first = start()
    for (let s = 0; s < 15; s++) first.stepOnce()
    expect(first.pending).toBeGreaterThan(0)
    const saved: EngineState = JSON.parse(JSON.stringify({ ...first.snapshot(), x: [...first.x], y: [...first.y], z: [...first.z], n: [...first.normals()], parent: [...first.parent], sys: [...first.sys], joins: [...first.joins], links: [...first.links], used: [...first.used] }))
    const resumed = grow(new Engine(dom, { p: placed.p, n: null, sys }, params, { state: saved }))
    expect(fingerprint(resumed)).toEqual(fingerprint(whole))
    const capped = separateWidths(whole.x, whole.y, whole.z, whole.parent, whole.sys, whole.points, veinWidths(whole.parent, whole.points, widths), 0.4)
    expect(systemGap(whole.x, whole.y, whole.z, whole.parent, whole.sys, whole.points, capped.widths)).toBeGreaterThanOrEqual(0.4 - 1e-6)
  })

  it('Join grows an inlet tree and an outlet tree that meet, and trimming leaves only veins that carry flow', () => {
    const placed = scatterInside(dom, { count: 800, placement: 'even', seed: 6, clearance: 0.8, shell: 3 })
    const params: GrowthParams = { ...base, systems: 2, coupling: 'join', tipPull: 0.6, widths }
    const e = grow(new Engine(dom, { p: placed.p, n: null }, params, { roots: [inlet, outlet] }))
    expect(e.links.length / 2).toBeGreaterThan(10)
    const keep = trimDeadEnds(e.parent, e.points, e.links)
    // Every kept vein end is a join between the trees.
    const kids = new Int32Array(e.points)
    for (let v = 0; v < e.points; v++) if (keep[v] && e.parent[v] >= 0) kids[e.parent[v]]++
    const linked = new Set(Array.from(e.links))
    for (let v = 0; v < e.points; v++) if (keep[v] && e.parent[v] >= 0 && kids[v] === 0) expect(linked.has(v)).toBe(true)
    // Links join the two trees, never a tree to itself.
    for (let i = 0; i < e.links.length; i += 2) expect(e.sys[e.links[i]]).not.toBe(e.sys[e.links[i + 1]])
  })

  it('Join carries on bit for bit after a save half way through', () => {
    const placed = scatterInside(dom, { count: 600, placement: 'even', seed: 7, clearance: 0.8, shell: 3 })
    const params: GrowthParams = { ...base, systems: 2, coupling: 'join', tipPull: 0.6, widths }
    const whole = grow(new Engine(dom, { p: placed.p, n: null }, params, { roots: [inlet, outlet] }))
    const first = new Engine(dom, { p: placed.p, n: null }, params, { roots: [inlet, outlet] })
    for (let s = 0; s < 20; s++) first.stepOnce()
    const resumed = grow(new Engine(dom, { p: placed.p, n: null }, params, { state: first.snapshot() }))
    expect(fingerprint(resumed)).toEqual(fingerprint(whole))
  })
})
