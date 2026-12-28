import { describe, expect, it } from 'vitest'
import { evenRemesh, evenSize } from './even'
import { edgeProblems, meshBounds, pieces, signedVolume, type MeshData } from './mesh'
import { buildSkins } from './skin'
import { fingerprint } from './fingerprint.testing'

// Even remesh (Remesh Studio's engine) on a Solid skin: the same closed shape, its facets rebuilt evenly.
const lying = Float64Array.from([-12, 0, 0.5, 0, 0, 0.5, 0.8, 0.8, 0, 0, 0.5, 12, 0, 0.5, 0.8, 0.8, 0, 0, 0.5, 8, 8, 0.5, 0.8, 0.8, 0, 0, 0.5, 0, 0, 6, 1.2, 0.8])
// Edges where neighbouring faces turn more than 45°, above the floor: creases and steps.
function creases(m: MeshData, floor: number) {
  const P = m.positions, I = m.indices, N: number[] = [], edge = new Map<string, number>()
  for (let f = 0; f < I.length; f += 3) { const a = I[f] * 3, b = I[f + 1] * 3, c = I[f + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, L = Math.hypot(nx, ny, nz) || 1; N.push(nx / L, ny / L, nz / L) }
  let n = 0
  for (let f = 0; f < I.length; f += 3) for (let e = 0; e < 3; e++) {
    const a = I[f + e], b = I[f + (e + 1) % 3], k = a < b ? `${a},${b}` : `${b},${a}`, g = edge.get(k)
    if (g === undefined) { edge.set(k, f); continue }
    if ((P[a * 3 + 2] + P[b * 3 + 2]) / 2 - floor > 0.15 && N[f] * N[g] + N[f + 1] * N[g + 1] + N[f + 2] * N[g + 2] < Math.cos(Math.PI / 4)) n++
  }
  return n
}

describe('even remesh', () => {
  it('rebuilds a Solid skin closed, in one piece, with its volume and its flat base, and fewer creases', async () => {
    const skin = buildSkins('voxel', [{ name: '', color: '', segs: lying }], 2.4, 1, 0.5, 0.6, 2)
    const before = skin.parts[0], after = await evenRemesh(before, evenSize(skin.voxel), 60, 0.5)
    expect(edgeProblems(after.indices)).toBe(0)
    expect(pieces(after.indices, after.positions.length / 3)).toBe(1)
    expect(Math.abs(signedVolume(after.positions, after.indices) / signedVolume(before.positions, before.indices) - 1)).toBeLessThan(0.03)
    expect(meshBounds(after.positions).lo[2]).toBeGreaterThanOrEqual(0.5 - 1e-6)
    expect(creases(after, 0.5)).toBeLessThan(creases(before, 0.5))
  })

  it('keeps the flat base’s rim in place, and joins two of its corners that nearly touch', async () => {
    // A drum on the bed, 12 corners round and one more a hair from the first.
    const at = [...Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6), 0.01], ring = at.sort((a, b) => a - b), n = ring.length
    const P = [...[0, 3].flatMap(z => ring.flatMap(a => [3 * Math.cos(a), 3 * Math.sin(a), z])), 0, 0, 0, 0, 0, 3], I: number[] = []
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(i, j, n + j, i, n + j, n + i, 2 * n, j, i, 2 * n + 1, n + i, n + j) }
    const m = await evenRemesh({ positions: Float32Array.from(P), indices: Uint32Array.from(I) }, 0.6, 60, 0), Q = m.positions
    expect(edgeProblems(m.indices)).toBe(0)
    let shortest = Infinity
    for (let k = 0; k < m.indices.length; k++) { const a = m.indices[k] * 3, b = m.indices[k % 3 === 2 ? k - 2 : k + 1] * 3; if (Q[a + 2] < 1e-6 && Q[b + 2] < 1e-6) shortest = Math.min(shortest, Math.hypot(Q[a] - Q[b], Q[a + 1] - Q[b + 1])) }
    expect(shortest).toBeGreaterThan(0.6 / 4)
    // The other corners are where they were.
    for (let i = 2; i < n; i++) { let d = Infinity; for (let q = 0; q < Q.length; q += 3) d = Math.min(d, Math.hypot(Q[q] - P[i * 3], Q[q + 1] - P[i * 3 + 1], Q[q + 2])); expect(d).toBeLessThan(1e-5) }
  })

  it('gives the same mesh, to the bit, as before its engine was sped up (1.23.5)', async () => {
    // The flat base's sharp rim, fillets, and two tubes a hair apart, where a point's nearest face can be the other tube's.
    // The two with a flat base were made again for 1.23.7, which changes what goes in; 1.23.5's engine gives them too.
    const close = Float64Array.from([0, 0, 0, 0, 0, 12, 1, 1, 2.06, 0, 0, 2.06, 0, 12, 1, 0.7, -5, 0.3, 6, 5, 0.3, 7, 0.5, 0.5])
    const of = async (segs: Float64Array, floor: number | null, blend: number) => {
      const { parts, voxel } = buildSkins('voxel', [{ name: '', color: '', segs }], 2, 1, floor, blend, 4)
      return fingerprint(await evenRemesh(parts[0], evenSize(voxel), 60, floor))
    }
    expect([await of(lying, 0.5, 0.6), await of(close, null, 0), await of(close, 2, 0.6)]).toEqual(['8468:4fc89f2a', '24578:4be04fdf', '19992:95998134'])
  })
})
