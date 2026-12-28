import { describe, expect, it } from 'vitest'
import { Engine, type GrowthParams } from '../veins/engine'
import { buildSdf, InsideDomain, scatterInside } from '../veins/inside'
import { edgeProblems, meshBounds, signedVolume, type MeshData } from './mesh'
import { sphere } from './models'
import { floorOf } from './print'
import { buildSkins, fitHeight, fitNets, PIPE, type TubeStyle } from './skin'
import { pipeNet } from './subd'
import { DEFAULTS } from './settings'
import { veinView } from './view'

// A fork lying on the bed: a vein along x with a branch off to the side, every centre 0.5 mm up, 0.8 mm thick.
const lying = Float64Array.from([-12, 0, 0.5, 0, 0, 0.5, 0.4, 0.4, 0, 0, 0.5, 12, 0, 0.5, 0.4, 0.4, 0, 0, 0.5, 8, 8, 0.5, 0.4, 0.4])

// The area of the faces lying flat on the floor, facing down.
function flatArea(m: MeshData, floor: number) {
  const P = m.positions, I = m.indices
  let area = 0
  for (let f = 0; f < I.length; f += 3) {
    const a = I[f] * 3, b = I[f + 1] * 3, c = I[f + 2] * 3
    if (Math.max(Math.abs(P[a + 2] - floor), Math.abs(P[b + 2] - floor), Math.abs(P[c + 2] - floor)) > 1e-5) continue
    // Seen from above, a face that looks down turns clockwise.
    area -= ((P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (P[b + 1] - P[a + 1])) / 2
  }
  return area
}

const part = (segs: Float64Array) => [{ name: 'Vessels', color: '#000000', segs }]

describe('a flat base', () => {
  for (const style of ['subd', 'voxel'] as TubeStyle[]) {
    it(`sits ${style === 'subd' ? 'Smooth' : 'Solid'} tubes lying lowest flat on the bed, closed, with their tops as they were`, () => {
      const floor = floorOf(lying)!
      expect(floor).toBe(0.5)
      const round = buildSkins(style, part(lying), 2, 2).parts[0], cut = buildSkins(style, part(lying), 2, 2, floor).parts[0]
      expect(cut.problems).toBe(0)
      const b0 = meshBounds(round.positions), b1 = meshBounds(cut.positions)
      expect(b0.lo[2]).toBeLessThan(floor - 0.3)
      expect(b1.lo[2]).toBeGreaterThanOrEqual(floor - 1e-5)
      // Solid tubes' grid sits at the bed's height, so their tops round off a little differently: a tenth of its spacing.
      if (style === 'subd') expect(b1.hi[2]).toBeCloseTo(b0.hi[2], 3)
      else expect(Math.abs(b1.hi[2] - b0.hi[2])).toBeLessThan(0.02)
      // A flat strip about the veins' width along their length (32 mm of vein, 0.8 mm wide) where they meet the bed.
      expect(flatArea(cut, floor)).toBeGreaterThan(0.8 * 32 * 0.8)
      expect(flatArea(round, floor)).toBeLessThan(1)
      // Half of each vein is cut away.
      const v0 = signedVolume(round.positions, round.indices), v1 = signedVolume(cut.positions, cut.indices)
      expect(v1 / v0).toBeGreaterThan(0.4)
      expect(v1 / v0).toBeLessThan(0.62)
    })
  }

  it('fits the STEP to a height as the STL is fitted, from the flat base, so the two stand the same height', () => {
    // A tree standing on the bed, with a branch: the STL is cut flat at the lowest vein's middle, the STEP stays round.
    const tree = Float64Array.from([0, 0, 1, 0, 0, 20, 1.5, 1, 0, 0, 12, 8, 0, 22, 0.8, 0.6])
    const floor = floorOf(tree), stl = buildSkins('subd', [{ name: 'Vessels', color: '#c0392b', segs: tree }], 1.6, 2, floor, 0, 2, PIPE).parts
    const stlFactor = fitHeight(stl, 100)
    const net = pipeNet(tree, undefined, PIPE).net
    expect(fitNets([net], 100, 2, floor)).toBeCloseTo(stlFactor, 4)
    // Without the base, from its round underside: a smaller factor.
    expect(fitNets([pipeNet(tree, undefined, PIPE).net], 100, 2, null)).toBeLessThan(stlFactor * 0.99)
  })

  it('fillets Solid tubes when asked, adding material at the forks; Smooth tubes keep their own forks', () => {
    const v = (style: TubeStyle, blend: number) => { const m = buildSkins(style, part(lying), 2, 2, null, blend).parts[0]; return { m, vol: signedVolume(m.positions, m.indices) } }
    const hard = v('voxel', 0), soft = v('voxel', 0.6)
    expect(soft.m.problems).toBe(0)
    expect(soft.vol / hard.vol).toBeGreaterThan(1.003)
    expect(v('subd', 0.6).vol).toBe(v('subd', 0).vol)
  })

  it('smooths Solid tubes more with more passes, keeping them closed and their volume within 6 %, even on thin veins at Draft', () => {
    const turn = (m: { positions: Float32Array; indices: Uint32Array }) => {
      const P = m.positions, I = m.indices, N: number[] = [], edge = new Map<string, number>()
      for (let f = 0; f < I.length; f += 3) {
        const a = I[f] * 3, b = I[f + 1] * 3, c = I[f + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, L = Math.hypot(nx, ny, nz) || 1
        N.push(nx / L, ny / L, nz / L)
      }
      let sum = 0, k = 0
      for (let f = 0; f < I.length; f += 3) for (let e = 0; e < 3; e++) {
        const p = I[f + e], q = I[f + (e + 1) % 3], key = p < q ? `${p},${q}` : `${q},${p}`, g = edge.get(key)
        if (g === undefined) { edge.set(key, f); continue }
        sum += Math.acos(Math.min(1, N[f] * N[g] + N[f + 1] * N[g + 1] + N[f + 2] * N[g + 2])); k++
      }
      return sum / k
    }
    const two = buildSkins('voxel', part(lying), 1.1, 1, null, 0, 2).parts[0], eight = buildSkins('voxel', part(lying), 1.1, 1, null, 0, 8).parts[0]
    expect(eight.problems).toBe(0)
    expect(turn(eight)).toBeLessThan(turn(two))
    expect(Math.abs(signedVolume(eight.positions, eight.indices) / signedVolume(two.positions, two.indices) - 1)).toBeLessThan(0.06)
  })

  it('adds more material at the forks with a bigger fillet size', () => {
    const vol = (b: number) => { const m = buildSkins('voxel', part(lying), 2, 1, null, b).parts[0]; return signedVolume(m.positions, m.indices) }
    expect(vol(1.2)).toBeGreaterThan(vol(0.6))
  })

  it('stands a grown tree on a flat foot at its entry, closed, in both styles', () => {
    const p: GrowthParams = {
      segment: 1, kill: 2, attraction: 0, topology: 'open', inertia: 0.25, wiggle: 0.1, pull: 0.3, pullMode: 'up', crowd: 0.45,
      clearance: 0.8, minLoop: 8, maxPoints: 200_000, seed: 3, minRise: Math.PI / 4,
    }
    const ball = new InsideDomain(buildSdf(sphere(15, 3), 70).sdf)
    const a = { p: scatterInside(ball, { count: 600, placement: 'even', seed: 2, clearance: 0.8, shell: 3 }).p, n: null }
    const e = new Engine(ball, a, p, { roots: [ball.rootFromSkin([0, 0, -15], [0, 0, -1], 0.8, 1)!] })
    for (let s = 0; s < 3000 && e.stepOnce() && !e.done; s++) { /* grow */ }
    const fixed = new Uint8Array(e.points)
    for (const i of e.fixedPoints()) fixed[i] = 1
    const view = veinView({ x: e.x, y: e.y, z: e.z, parent: e.parent, sys: e.sys, joins: e.joins, links: e.links, points: e.points, fixed }, DEFAULTS)
    const floor = floorOf(view.segs)!
    // The lowest centre is where the trunk enters, on the ball's skin.
    expect(floor).toBeCloseTo(e.z[e.fixedPoints()[0]], 9)
    for (const style of ['subd', 'voxel'] as TubeStyle[]) {
      const cut = buildSkins(style, part(view.segs), 1.6, 1, floor).parts[0]
      expect(edgeProblems(cut.indices)).toBe(0)
      expect(meshBounds(cut.positions).lo[2]).toBeGreaterThanOrEqual(floor - 1e-5)
      expect(flatArea(cut, floor)).toBeGreaterThan(0.5 * Math.PI * (view.widths[e.fixedPoints()[0]] / 2) ** 2)
    }
  })
})
