import { describe, expect, it } from 'vitest'
import { edgeProblems, pieces, signedVolume } from './mesh'
import { readStlTriangles, writeStl } from './stl'
import { weld } from './mesh'
import { countSamples, limbs, tubeSkin, tubeVoxel } from './tubes'
import { Rng } from '../veins/random'
import { Engine } from '../veins/engine'
import { buildSdf, InsideDomain, scatterInside } from '../veins/inside'
import { sphere } from './models'
import { DEFAULTS } from './settings'
import { fingerprint } from './fingerprint.testing'
import { veinView } from './view'

// Segments [ax, ay, az, bx, by, bz, ra, rb] for a small random tree, grown by random walks from a root.
function randomTree(seed: number, points = 220) {
  const rng = new Rng(seed)
  const P: number[][] = [[0, 0, 0]], parent = [-1]
  for (let i = 1; i < points; i++) {
    const p = Math.floor(rng.next() * P.length)
    const q = P[p]
    P.push([q[0] + rng.next() * 2 - 1, q[1] + rng.next() * 2 - 1, q[2] + rng.next() * 2 - 1])
    parent.push(p)
  }
  const segs: number[] = []
  for (let v = 1; v < P.length; v++) { const a = P[parent[v]], b = P[v]; segs.push(...a, ...b, 0.22 + 0.1 * rng.next(), 0.18 + 0.1 * rng.next()) }
  return Float64Array.from(segs)
}

describe('tube skin', () => {
  it('is one watertight, outward-facing piece for a fork', () => {
    // A Y: a trunk and two branches.
    const segs = Float64Array.from([0, 0, 0, 0, 0, 5, 1, 0.8, 0, 0, 5, 3, 0, 9, 0.8, 0.5, 0, 0, 5, -3, 0, 9, 0.8, 0.5])
    const skin = tubeSkin(segs, { voxel: 0.2 })
    expect(skin.problems).toBe(0)
    expect(pieces(skin.mesh.indices, skin.mesh.positions.length / 3)).toBe(1)
    expect(signedVolume(skin.mesh.positions, skin.mesh.indices)).toBeGreaterThan(0)
  })

  it('stays watertight for tangled random trees, also after an STL reader welds it', () => {
    for (const seed of [1, 2, 3]) {
      const segs = randomTree(seed)
      const { voxel } = tubeVoxel(segs)
      const skin = tubeSkin(segs, { voxel })
      expect(skin.problems).toBe(0)
      expect(pieces(skin.mesh.indices, skin.mesh.positions.length / 3)).toBe(1)
      const reread = weld(readStlTriangles(writeStl(skin.mesh)))
      expect(edgeProblems(reread.indices)).toBe(0)
    }
  })

  it('makes the spacing fine enough for the tips, within the sample budget', () => {
    const segs = Float64Array.from([0, 0, 0, 0, 0, 10, 0.4, 0.4])
    expect(tubeVoxel(segs).voxel).toBeCloseTo(0.2, 6)
    expect(tubeVoxel(segs).tipLimited).toBe(false)
    const tight = tubeVoxel(segs, 2, 5_000)
    expect(tight.tipLimited).toBe(true)
  })
})

describe('a flat base', () => {
  it('cuts tubes lying on the bed flat at its height, closed', () => {
    // A tube along x, centred on z = 0.4 with radius 1: cut at z = 0, it keeps a flat bottom and its top.
    const segs = Float64Array.from([-10, 0, 0.4, 10, 0, 0.4, 1, 1])
    const skin = tubeSkin(segs, { voxel: 0.1, floor: 0 })
    const P = skin.mesh.positions
    let lo = Infinity, hi = -Infinity
    for (let i = 2; i < P.length; i += 3) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]) }
    expect(skin.problems).toBe(0)
    expect(lo).toBeGreaterThanOrEqual(0)
    expect(lo).toBeLessThan(0.05)
    expect(hi).toBeGreaterThan(1.3)
  })

  it('has one layer of faces, all facing down, wherever the bed falls between the grid’s points', () => {
    // A vein running under the bed: where it is thinnest above it, its top was pressed onto the bed too, over its base,
    // when the bed cut the grid near the top of a layer (before 1.23.7). The grid starts from the vein, so moving only the
    // bed takes it through a whole layer.
    const segs = Float64Array.from([-10, 0.1, 0.5, 10, 1.3, -1.5, 1, 1])
    for (let k = 0; k < 8; k++) {
      const floor = -0.3 + k * 0.075
      const { mesh, problems } = tubeSkin(segs, { voxel: 0.6, floor, blend: 0.6, smooth: 4 }), P = mesh.positions, I = mesh.indices
      expect(problems).toBe(0)
      let down = 0, up = 0
      for (let f = 0; f < I.length; f += 3) {
        const a = I[f] * 3, b = I[f + 1] * 3, c = I[f + 2] * 3
        if (Math.max(P[a + 2], P[b + 2], P[c + 2]) > floor + 1e-6) continue
        if ((P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]) < 0) down++; else up++
      }
      expect(down).toBeGreaterThan(50)
      expect(up).toBe(0)
    }
  })

  it('is counted for the sample budget as it is built, at the height the bed gives the grid', () => {
    for (let k = 0; k < 8; k++) {
      const segs = Float64Array.from([-10, 0, 0, 10, 2, 3, 1, 0.6]), floor = -0.4 + k * 0.13
      expect(tubeSkin(segs, { voxel: 0.3, floor, blend: 0.6 }).samples).toBe(countSamples(segs, 0.3, 0.6, floor))
    }
  })
})

describe('fillets', () => {
  const Y = Float64Array.from([0, 0, 0, 0, 0, 5, 1, 0.8, 0, 0, 5, 3, 0, 9, 0.8, 0.5, 0, 0, 5, -3, 0, 9, 0.8, 0.5])

  it('run a trunk on through its fork as one limb, and give each branch off it a limb of its own', () => {
    // A trunk straight up through a fork at z = 5, and a thin branch off to the side there.
    const segs = Float64Array.from([0, 0, 0, 0, 0, 5, 1, 0.9, 0, 0, 5, 0, 0, 10, 0.9, 0.8, 0, 0, 5, 3, 0, 8, 0.9, 0.3])
    const { segs: sorted, limbOf } = limbs(segs)
    const limbAt = (z: number) => { for (let i = 0; i < 3; i++) if (sorted[i * 8 + 5] === z) return limbOf[i]; return -1 }
    expect(limbAt(5)).toBe(limbAt(10))
    expect(limbAt(8)).not.toBe(limbAt(10))
  })

  it('round a fork into one watertight piece, with a collar of material in the crotch', () => {
    const hard = tubeSkin(Y, { voxel: 0.1 }), soft = tubeSkin(Y, { voxel: 0.1, blend: 0.6 })
    expect(soft.problems).toBe(0)
    expect(pieces(soft.mesh.indices, soft.mesh.positions.length / 3)).toBe(1)
    const v0 = signedVolume(hard.mesh.positions, hard.mesh.indices), v1 = signedVolume(soft.mesh.positions, soft.mesh.indices)
    expect(v1 / v0).toBeGreaterThan(1.005)
    expect(v1 / v0).toBeLessThan(1.1)
  })

  it('stay watertight where a thick trunk meets thin twigs, as the fillet width changes from tube to tube', () => {
    const ball = new InsideDomain(buildSdf(sphere(15, 3), 70).sdf)
    const a = { p: scatterInside(ball, { count: 600, placement: 'even', seed: 2, clearance: 0.8, shell: 3 }).p, n: null }
    const e = new Engine(ball, a, { segment: 1, kill: 2, attraction: 0, topology: 'open', inertia: 0.25, wiggle: 0.1, pull: 0.3, pullMode: 'up', crowd: 0.45, clearance: 0.8, minLoop: 8, maxPoints: 200_000, seed: 3 }, { roots: [{ at: [0, 0, -13] }] })
    for (let s = 0; s < 3000 && e.stepOnce() && !e.done; s++) { /* grow */ }
    const view = veinView({ x: e.x, y: e.y, z: e.z, parent: e.parent, sys: e.sys, joins: e.joins, links: e.links, points: e.points }, { ...DEFAULTS, tipWidth: 0.4, maxWidth: 5, exponent: 2.2 })
    const skin = tubeSkin(view.segs, { voxel: tubeVoxel(view.segs, 1).voxel, blend: 0.6 })
    expect(skin.problems).toBe(0)
    expect(pieces(skin.mesh.indices, skin.mesh.positions.length / 3)).toBe(1)
  })

  // A thick trunk with thin twigs off it, as in Tree mode: the trunk's fillets reach far, the twigs' don't.
  const twigs = Float64Array.from([[0, 0, 0, 0, 0, 24, 5, 5], ...Array.from({ length: 7 }, (_, i) => [[0, 0, 4 + i * 2.5, 7, i, 6 + i * 2.5, 0.8, 0.6], [7, i, 6 + i * 2.5, 13, 2 * i, 9 + i * 2.5, 0.6, 0.5]]).flat()].flat())

  it('come out the same, to the bit, as when every vein was measured as far as the widest fillet reaches (1.23.5)', () => {
    // Tangled trees too, where one fillet runs into the next: a vein can count from further off through another's fillet.
    const of = (segs: Float64Array, blend: number, floor?: number) => fingerprint(tubeSkin(segs, { voxel: 0.2, blend, smooth: 4, floor }).mesh)
    expect([of(twigs, 0.6), of(twigs, 1.5, 3), of(randomTree(4), 0.6), of(randomTree(5), 1.5), of(randomTree(6), 0)]).toEqual(['90604:4cb1fd5e', '77848:943b1de4', '11252:af7d5cdc', '7460:a7f69548', '8336:57598475'])
  })

  it('measure each vein only as far as it can change the skin', () => {
    // The samples in the veins' boxes, each as wide as the widest tube's fillets reach: what was measured before 1.23.6.
    const v = 0.2, reach = 3 * v + 0.6 * 5
    let boxes = 0
    for (let o = 0; o < twigs.length; o += 8) boxes += [0, 1, 2].reduce((n, a) => n * (Math.abs(twigs[o + a] - twigs[o + 3 + a]) + 2 * (reach + Math.max(twigs[o + 6], twigs[o + 7]))) / v, 1)
    expect(tubeSkin(twigs, { voxel: v, blend: 0.6 }).measured / boxes).toBeLessThan(0.4)
  })

  it('count the wider band fillets need when fitting the grid to the sample budget', () => {
    const segs = Float64Array.from([0, 0, 0, 0, 0, 10, 2, 2])
    expect(countSamples(segs, 0.2, 0.6)).toBeGreaterThan(countSamples(segs, 0.2))
  })
})
