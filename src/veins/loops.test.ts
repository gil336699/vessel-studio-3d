import { describe, expect, it } from 'vitest'
import { sphere } from '../lib/models'
import { DEFAULTS, type Settings } from '../lib/settings'
import { centreLines } from '../lib/exports'
import { veinView, type VeinNet } from '../lib/view'
import type { Attractors, Domain } from './domain'
import { Engine, type GrowthParams } from './engine'
import { buildSdf, InsideDomain, scatterInside } from './inside'
import { pruneStubs } from './network'

// Loop quality, from Vessel Studio 1.6.0: veins that stop just short of a neighbour close the loop when growth stops,
// and stubs of a segment or two are left out of the view and the exports once growth pauses.
const closed: GrowthParams = {
  segment: 1, kill: 1.6, attraction: 0, topology: 'closed', inertia: 0.1, wiggle: 0.05, pull: 0, pullMode: 'up', crowd: 0.45,
  clearance: 0.8, minLoop: 8, maxPoints: 200_000, seed: 1,
}
const ball = new InsideDomain(buildSdf(sphere(15, 3), 70).sdf)
const placed = scatterInside(ball, { count: 1500, placement: 'even', seed: 1, clearance: 0.8, shell: 2 })
const attractors: Attractors = { p: placed.p, n: null }

// Grows to the end, and returns the joins the last step made between points that were there before it: the near misses
// it closed (a junction made as growth stops is a new point).
function grown(domain: Domain, a: Attractors, p: GrowthParams, roots = [{ at: [0, 0, -12] as [number, number, number] }]) {
  const e = new Engine(domain, a, p, { roots })
  let joinsBefore = 0, pointsBefore = 0
  for (let i = 0; i < 3000 && !e.done; i++) { joinsBefore = e.joins.length; pointsBefore = e.points; e.stepOnce() }
  const last: [number, number][] = []
  for (let i = joinsBefore; i + 1 < e.joins.length; i += 2) if (e.joins[i + 1] < pointsBefore) last.push([e.joins[i], e.joins[i + 1]])
  return { e, last }
}

// Segments between two points along the tree, worked out here on its own; Infinity past `limit`.
function along(parent: ArrayLike<number>, a: number, b: number, limit: number): number {
  const depth = (v: number) => { let d = 0; for (let p = v; parent[p] >= 0; p = parent[p]) d++; return d }
  let da = depth(a), db = depth(b), steps = 0
  while (da > db) { a = parent[a]; da--; steps++ }
  while (db > da) { b = parent[b]; db--; steps++ }
  while (a !== b) { if (parent[a] < 0 || parent[b] < 0) return Infinity; a = parent[a]; b = parent[b]; steps += 2 }
  return steps > limit ? Infinity : steps
}

// Vein ends (no child, no join), and those within the kill distance of an own-system point far enough along the tree.
function openEnds(e: Engine, p: GrowthParams) {
  const n = e.points, kids = new Int32Array(n), joined = new Set(Array.from(e.joins))
  for (let v = 0; v < n; v++) if (e.parent[v] >= 0) kids[e.parent[v]]++
  let ends = 0, near = 0
  for (let v = 0; v < n; v++) {
    if (kids[v] !== 0 || joined.has(v) || e.parent[v] < 0) continue
    ends++
    for (let u = 0; u < n; u++) {
      if (u === v || e.sys[u] !== e.sys[v] || Math.hypot(e.x[u] - e.x[v], e.y[u] - e.y[v], e.z[u] - e.z[v]) >= p.kill) continue
      if (along(e.parent, u, v, p.minLoop) > p.minLoop) { near++; break }
    }
  }
  return { ends, near }
}

const netOf = (e: Engine): VeinNet => ({ x: e.x, y: e.y, z: e.z, parent: e.parent, sys: e.sys, joins: e.joins, links: e.links, points: e.points })

describe('loops', () => {
  const { e: ballGrown, last } = grown(ball, attractors, closed)

  it('close where a vein stops within the kill distance of another, far enough along the tree', () => {
    const { ends, near } = openEnds(ballGrown, closed)
    expect(last.length).toBeGreaterThan(20)
    expect(ends).toBeGreaterThan(20)
    expect(near).toBe(0)
    // Never a tiny bulb: every join it made spans more than minLoop segments along the tree.
    for (const [a, b] of last) expect(along(ballGrown.parent, a, b, closed.minLoop)).toBe(Infinity)
  })

  it('leave open veins as they were', () => {
    const { e } = grown(ball, attractors, { ...closed, topology: 'open' })
    expect(e.joins.length).toBe(0)
  })

  it('close no near miss the domain refuses: here every join from a vein point beyond x = 0', () => {
    // The ball's own rules, with joins from x > 0 refused, as a wall or a rim would refuse them.
    const walled = Object.assign(Object.create(Object.getPrototypeOf(ball) as object) as InsideDomain, ball)
    walled.joins = (px, py, pz, pnx, pny, pnz, ax, ay, az, anx, any, anz, clear) =>
      px <= 0 && ball.joins(px, py, pz, pnx, pny, pnz, ax, ay, az, anx, any, anz, clear)
    const { e, last: made } = grown(walled, attractors, closed)
    expect(made.length).toBeGreaterThan(10)
    for (const [a] of made) expect(e.x[a]).toBeLessThanOrEqual(0)
  })

  it('keep interwoven systems the gap apart where a near miss closes', () => {
    const sys = new Uint8Array(placed.p.length / 3).map((_, i) => i % 2)
    const p: GrowthParams = { ...closed, systems: 2, coupling: 'interweave', gap: 0.5, repel: 0.3, widths: { rule: 'murray', tip: 0.4, max: 1.2, exponent: 2.5 } }
    const { e, last: made } = grown(ball, { ...attractors, sys }, p, [{ at: [-10, 0, 0], system: 0 }, { at: [10, 0, 0], system: 1 }] as never)
    expect(made.length).toBeGreaterThan(10)
    // A tip-wide tube along the join keeps at least the gap and a tip's width from every other system's point.
    const need = p.gap! + p.widths!.tip
    let nearest = Infinity
    for (const [a, b] of made) {
      expect(e.sys[a]).toBe(e.sys[b])
      for (let k = 0; k <= 8; k++) {
        const t = k / 8, x = e.x[a] + (e.x[b] - e.x[a]) * t, y = e.y[a] + (e.y[b] - e.y[a]) * t, z = e.z[a] + (e.z[b] - e.z[a]) * t
        for (let u = 0; u < e.points; u++) if (e.sys[u] !== e.sys[a]) nearest = Math.min(nearest, Math.hypot(e.x[u] - x, e.y[u] - y, e.z[u] - z))
      }
    }
    expect(nearest).toBeGreaterThanOrEqual(need - 1e-9)
    // With no gap and no widths, nothing keeps the systems apart but the rule that a vein joins its own system only.
    const bare = grown(ball, { ...attractors, sys }, { ...p, gap: 0, widths: undefined }, [{ at: [-10, 0, 0], system: 0 }, { at: [10, 0, 0], system: 1 }] as never)
    expect(bare.last.length).toBeGreaterThan(10)
    for (const [a, b] of bare.last) expect(bare.e.sys[a]).toBe(bare.e.sys[b])
  })

  it('leave stubs of one or two segments out of the view and the exports once growth pauses, one system too', () => {
    const s: Settings = { ...DEFAULTS, loops: true, systems: 1 }
    const net = netOf(ballGrown)
    const kids = new Int32Array(net.points), joined = new Set(Array.from(net.joins))
    for (let v = 0; v < net.points; v++) if (net.parent[v] >= 0) kids[net.parent[v]]++
    // Stubs drawn: vein ends at most two segments from a fork, join or root, with their segments drawn.
    const stubs = (keep: Uint8Array | null) => {
      let k = 0
      for (let v = 0; v < net.points; v++) {
        if (kids[v] !== 0 || joined.has(v) || net.parent[v] < 0 || (keep && !keep[v])) continue
        let run = 1, a = net.parent[v]
        while (net.parent[a] >= 0 && kids[a] === 1 && !joined.has(a) && run <= 2) { run++; a = net.parent[a] }
        if (run <= 2) k++
      }
      return k
    }
    const tidy = veinView(net, s), messy = veinView(net, { ...s, tidy: false }), growing = veinView(net, s, { settled: false })
    expect(stubs(messy.keep)).toBeGreaterThan(20)
    expect(stubs(tidy.keep)).toBe(0)
    // The tube, SubD and STL exports take the view's segments; the OBJ centre lines take its kept points.
    expect(tidy.count).toBeLessThan(messy.count)
    expect(growing.count).toBe(messy.count)
    const lines = (text: string) => text.split('\n').filter(l => l.startsWith('l ')).length
    expect(lines(centreLines(net, tidy, ['A']))).toBe(tidy.count)
    expect(lines(centreLines(net, tidy, ['A']))).toBeLessThan(lines(centreLines(net, messy, ['A'])))
    // Open veins are never tidied.
    expect(veinView(net, { ...s, loops: false }).keep).toBeNull()
  })

  it('treat the point an entry leads into as a root, so a short vein from it keeps its entry', () => {
    // entry 0 -> root 1 -> 2 -> 3 (a fork) -> 4, 5 -> 6 -> 7 -> 8: 4 is a stub, 8 is not.
    const parent = [-1, 0, 1, 2, 3, 3, 5, 6, 7], fixed = [1, 0, 0, 0, 0, 0, 0, 0, 0]
    expect(Array.from(pruneStubs(parent, 9, [], 2, fixed))).toEqual([1, 1, 1, 1, 0, 1, 1, 1, 1])
    // A vein of two segments from the root is left out back to the root, never the root or its entry.
    const short = [-1, 0, 1, 2]
    expect(Array.from(pruneStubs(short, 4, [], 2, [1, 0, 0, 0]))).toEqual([1, 1, 0, 0])
    // A join ends a stub too.
    expect(Array.from(pruneStubs(parent, 9, [8, 4], 2, fixed))).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1])
  })
})
