import { describe, expect, it } from 'vitest'
import { sphere, vase } from '../lib/models'
import type { Attractors } from './domain'
import { climb, Engine, type EngineState, type GrowthParams, type Root } from './engine'
import { buildSdf, InsideDomain, scatterInside } from './inside'
import { scatterSurface, SurfaceDomain } from './surface'

// Min rise (the contest QA's support-free growth): every grown step climbs at least the set angle from level, inside a
// model and on its surface, so a printer builds the veins without supports.
const base: GrowthParams = {
  segment: 1, kill: 2, attraction: 0, topology: 'open', inertia: 0.25, wiggle: 0.3, pull: 0, pullMode: 'up', crowd: 0.45,
  clearance: 0.8, minLoop: 8, maxPoints: 200_000, seed: 3,
}
const DEG = Math.PI / 180
const S45 = Math.sin(45 * DEG)

const ball = new InsideDomain(buildSdf(sphere(15, 3), 70).sdf)
const inBall: Attractors = { p: scatterInside(ball, { count: 1500, placement: 'even', seed: 2, clearance: 0.8, shell: 3 }).p, n: null }
const bottom = ball.rootFromSkin([0, 0, -15], [0, 0, -1], 0.8, 1)!

function grow(e: Engine, cap = 3000) {
  for (let s = 0; s < cap && e.stepOnce() && !e.done; s++) { /* grow */ }
  return e
}

// The sine of each grown step's climb, parent to child: steps from an entry point on the skin, which never grows, and
// roots have none.
function rises(e: Engine): number[] {
  const fixed = new Set(e.fixedPoints()), out: number[] = []
  for (let v = 0; v < e.points; v++) {
    const p = e.parent[v]
    if (p < 0 || fixed.has(p)) continue
    const dz = e.z[v] - e.z[p], d = Math.hypot(e.x[v] - e.x[p], e.y[v] - e.y[p], dz)
    out.push(dz / d)
  }
  return out
}
const flattest = (r: number[]) => r.reduce((a, b) => Math.min(a, b), 1)
const under = (r: number[], sin: number) => r.filter(x => x < sin).length

describe('Min rise', () => {
  it('turns a heading up to the angle, keeping its compass direction, and leaves steeper ones alone', () => {
    const h = Float64Array.from([0.6, 0.8, 0])
    expect(climb(h, 0, 0, 0, S45)).toBe(true)
    expect(h[2]).toBeCloseTo(S45, 12)
    expect(Math.atan2(h[1], h[0])).toBeCloseTo(Math.atan2(0.8, 0.6), 12)
    expect(Math.hypot(h[0], h[1], h[2])).toBeCloseTo(1, 12)
    const down = Float64Array.from([0, 0, -1])
    climb(down, 0, 0, 0, S45)
    expect(Array.from(down)).toEqual([0, 0, 1])
    const steep = Float64Array.from([0, 0.5, Math.sqrt(0.75)])
    climb(steep, 0, 0, 0, S45)
    expect(Array.from(steep)).toEqual([0, 0.5, Math.sqrt(0.75)])
  })

  it('keeps a heading on the skin in its tangent plane, on the side it crosses the slope, and refuses a flat top', () => {
    // A wall leaning back 30° from vertical, facing +x and up: its steepest climb is 60°.
    const n = [Math.cos(30 * DEG), 0, Math.sin(30 * DEG)]
    const h = Float64Array.from([0, -1, 0])
    expect(climb(h, n[0], n[1], n[2], S45)).toBe(true)
    expect(h[0] * n[0] + h[1] * n[1] + h[2] * n[2]).toBeCloseTo(0, 12)
    expect(h[2]).toBeCloseTo(S45, 12)
    expect(h[1]).toBeLessThan(0)
    expect(Math.hypot(h[0], h[1], h[2])).toBeCloseTo(1, 12)
    // 70° is steeper than this wall allows; a level top allows no climb at all.
    expect(climb(Float64Array.from([0, 1, 0]), n[0], n[1], n[2], Math.sin(70 * DEG))).toBe(false)
    expect(climb(Float64Array.from([1, 0, 0]), 0, 0, 1, S45)).toBe(false)
  })

  it('makes every step grown inside a model climb at least the angle, where growth without it runs flatter', () => {
    const free = rises(grow(new Engine(ball, inBall, base, { roots: [bottom] })))
    expect(under(free, S45)).toBeGreaterThan(200)
    for (const angle of [30, 45, 60]) {
      const sin = Math.sin(angle * DEG)
      const r = rises(grow(new Engine(ball, inBall, { ...base, minRise: angle * DEG }, { roots: [bottom] })))
      expect(r.length).toBeGreaterThan(150)
      expect(flattest(r)).toBeGreaterThanOrEqual(sin - 1e-9)
      // A vein pulled flatter climbs at the angle itself, toward its attractor, not straight up.
      expect(r.filter(x => Math.abs(x - sin) < 1e-9).length).toBeGreaterThan(r.length / 4)
    }
  })

  it('makes every step grown over a vase climb at least the angle, and refuses steps the skin bends flatter', () => {
    const dom = new SurfaceDomain(vase())
    const placed = scatterSurface(dom, { count: 2500, placement: 'even', seed: 4, clearance: 1 })
    const roots: Root[] = [0, 1, 2, 3].map(k => dom.root([30 * Math.cos(k * Math.PI / 2), 30 * Math.sin(k * Math.PI / 2), 6], 1)!)
    const params = { ...base, clearance: 1 }
    const free = rises(grow(new Engine(dom, placed, params, { roots })))
    expect(under(free, S45)).toBeGreaterThan(200)
    const r = rises(grow(new Engine(dom, placed, { ...params, minRise: 45 * DEG }, { roots })))
    expect(r.length).toBeGreaterThan(300)
    expect(flattest(r)).toBeGreaterThanOrEqual(S45 - 1e-9)
  })

  it('closes loops only from a vein the junction climbs from, so no junction hangs below its veins', () => {
    const loops: GrowthParams = { ...base, topology: 'closed', kill: 1.6, wiggle: 0.05, minRise: 45 * DEG }
    const e = grow(new Engine(ball, inBall, loops, { roots: [bottom] }))
    expect(e.joins.length / 2).toBeGreaterThan(10)
    expect(flattest(rises(e))).toBeGreaterThanOrEqual(S45 - 1e-9)
  })

  it('climbs on each try when interwoven systems turn away from each other', () => {
    const two: Attractors = { p: inBall.p, n: null, sys: Uint8Array.from({ length: inBall.p.length / 3 }, (_, i) => i % 2) }
    const roots: Root[] = [{ ...ball.rootFromSkin([-6, 0, -13.7], [-0.4, 0, -0.9], 0.8, 1)!, system: 0 }, { ...ball.rootFromSkin([6, 0, -13.7], [0.4, 0, -0.9], 0.8, 1)!, system: 1 }]
    const weave: GrowthParams = { ...base, systems: 2, coupling: 'interweave', gap: 0.6, repel: 0.3, widths: { rule: 'murray', tip: 0.8, max: 3, exponent: 2.5 }, minRise: 45 * DEG }
    const e = grow(new Engine(ball, two, weave, { roots }))
    expect(new Set(e.sys).size).toBe(2)
    expect(flattest(rises(e))).toBeGreaterThanOrEqual(S45 - 1e-9)
  })

  it('carries on bit for bit after a save half way through', () => {
    const p = { ...base, minRise: 45 * DEG }
    const whole = grow(new Engine(ball, inBall, p, { roots: [bottom] }))
    const first = new Engine(ball, inBall, p, { roots: [bottom] })
    for (let s = 0; s < 20; s++) first.stepOnce()
    const saved: EngineState = JSON.parse(JSON.stringify({ ...first.snapshot(), x: [...first.x], y: [...first.y], z: [...first.z], n: [...first.normals()], parent: [...first.parent], sys: [...first.sys], joins: [...first.joins], links: [...first.links], used: [...first.used] }))
    const resumed = grow(new Engine(ball, inBall, p, { state: saved }))
    expect(resumed.points).toBe(whole.points)
    expect(Array.from(resumed.x)).toEqual(Array.from(whole.x))
    expect(Array.from(resumed.z)).toEqual(Array.from(whole.z))
  })
})
