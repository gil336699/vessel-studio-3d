import { describe, expect, it } from 'vitest'
import { selfCrossings } from './crossings'
import { evenSkin } from './even'
import { edgeProblems, faceNormal, pieces, signedVolume, weld, type MeshData } from './mesh'
import { buildSkins } from './skin'
import { cellKey, snapToTubes } from './snap'
import { roundCone } from './tubes'

// Three thin veins lying on a floor at z = 0.5, cut flat there, and a fourth rising from their joint: grainy on a
// coarse grid, as Tree mode's roots are at Normal.
const segs = Float64Array.from([-12, 0, 0.5, 0, 0, 0.5, 0.8, 0.8, 0, 0, 0.5, 12, 0, 0.5, 0.8, 0.8, 0, 0, 0.5, 8, 8, 0.5, 0.8, 0.8, 0, 0, 0.5, 0, 0, 6, 1.2, 0.8])
const field = (x: number, y: number, z: number) => { let d = Infinity; for (let o = 0; o < segs.length; o += 8) d = Math.min(d, roundCone(x, y, z, segs, o)); return d }
const skin = buildSkins('voxel', [{ name: '', color: '', segs }], 1.6, 1, 0.5, 0.6, 4), before = skin.parts[0], v = skin.voxel
const after = snapToTubes(before, segs, v, 0.6, 0.5), rimmed = snapToTubes(after, segs, v, 0.6, 0.5, 'rim')
// How far corners sit off the tubes, away from the joint at the middle (where fillets make the field no true distance).
function off(P: Float32Array, onFloor: boolean) {
  let sum = 0, n = 0
  for (let i = 0; i < P.length; i += 3) {
    if (Math.hypot(P[i], P[i + 1]) < 5 || (Math.abs(P[i + 2] - 0.5) < 1e-6) !== onFloor) continue
    const d = field(P[i], P[i + 1], P[i + 2])
    if (onFloor && d < -v) continue // inside the base, not on its rim
    sum += Math.abs(d); n++
  }
  return sum / n
}

describe('snap to tubes', () => {
  it('with Even remesh, welds as a slicer does into one closed piece', async () => {
    const m = await evenSkin(before, segs, v, 0.6, 0.5), P = m.positions, I = m.indices
    const soup = new Float32Array(I.length * 3)
    for (let k = 0; k < I.length; k++) for (let q = 0; q < 3; q++) soup[k * 3 + q] = P[I[k] * 3 + q]
    const welded = weld(soup)
    expect(welded.indices.length).toBe(I.length)
    expect(edgeProblems(welded.indices)).toBe(0)
    expect(pieces(welded.indices, welded.positions.length / 3)).toBe(1)
  })
  it('keeps the skin closed and in one piece, moving only corners, and gives back the volume smoothing took', () => {
    expect(after.indices).toBe(before.indices)
    expect(edgeProblems(after.indices)).toBe(0)
    expect(pieces(after.indices, after.positions.length / 3)).toBe(1)
    // On a coarse grid, smoothing shrinks thin veins (12 % here); a fine grid shows the true volume.
    const fine = buildSkins('voxel', [{ name: '', color: '', segs }], 3.2, 1, 0.5, 0.6, 4).parts[0], vol = (m: { positions: Float32Array; indices: Uint32Array }) => signedVolume(m.positions, m.indices)
    expect(Math.abs(vol(rimmed) - vol(fine))).toBeLessThan(0.6 * Math.abs(vol(before) - vol(fine)))
  })
  it('puts thin veins on their true surface, and the flat base’s rim on their outline, the base staying flat', () => {
    expect(off(after.positions, false)).toBeLessThan(0.4 * off(before.positions, false))
    // The walls first, the base as it was; then the rim, across the bed.
    for (let i = 0; i < before.positions.length; i += 3) if (Math.abs(before.positions[i + 2] - 0.5) < 1e-6) { expect(after.positions[i]).toBe(before.positions[i]); expect(rimmed.positions[i + 2]).toBeCloseTo(0.5, 6) }
    expect(off(rimmed.positions, true)).toBeLessThan(0.75 * off(after.positions, true))
    // Only the rim moves (base corners sharing a triangle with one above), each at most a quarter cell, so the base
    // never folds over it.
    const P = after.positions, I = after.indices, rim = new Set<number>()
    for (let f = 0; f < I.length; f += 3) if ([0, 1, 2].some(q => P[I[f + q] * 3 + 2] > 0.5 + 1e-6)) for (let q = 0; q < 3; q++) if (P[I[f + q] * 3 + 2] <= 0.5 + 1e-6) rim.add(I[f + q])
    let moved = 0
    for (let i = 0; i < P.length; i += 3) {
      if (P[i + 2] > 0.5 + 1e-6) continue
      const d = Math.hypot(rimmed.positions[i] - P[i], rimmed.positions[i + 1] - P[i + 1])
      if (!rim.has(i / 3)) expect(d).toBe(0)
      else { expect(d).toBeLessThanOrEqual(0.25 * v * 2 + 1e-6); if (d > 0) moved++ }
    }
    expect(moved).toBeGreaterThan(0)
    // The band the walls pass eased into, finished by the rim pass: closer to the tubes than the walls pass left it.
    const band = (m: { positions: Float32Array }) => { let sum = 0; for (let i = 0; i < m.positions.length; i += 3) { const z = m.positions[i + 2] - 0.5; if (z > 1e-6 && z < 2 * v && Math.hypot(m.positions[i], m.positions[i + 1]) > 5) sum += Math.abs(field(m.positions[i], m.positions[i + 1], m.positions[i + 2])) } return sum }
    expect(band(rimmed)).toBeLessThan(0.6 * band(after))
    for (let i = 2; i < after.positions.length; i += 3) expect(after.positions[i]).toBeGreaterThanOrEqual(0.5 - 1e-6)
    // Just above the base the move fades in, so the rim's edge stays where the base cut it.
    let checked = 0
    for (let i = 0; i < before.positions.length; i += 3) {
      const z = before.positions[i + 2] - 0.5
      if (!(z > 1e-6 && z < 0.5 * v)) continue
      const moved = Math.hypot(after.positions[i] - before.positions[i], after.positions[i + 1] - before.positions[i + 1], after.positions[i + 2] - before.positions[i + 2])
      expect(moved).toBeLessThanOrEqual(0.5 * Math.abs(field(before.positions[i], before.positions[i + 1], before.positions[i + 2])) + 1e-6)
      checked++
    }
    expect(checked).toBeGreaterThan(0)
  })
  it('leaves the fillet at a joint as built', () => {
    for (let i = 0; i < before.positions.length; i += 3) {
      if (Math.hypot(before.positions[i], before.positions[i + 1]) > 1.6 || before.positions[i + 2] < 1.5 || before.positions[i + 2] > 2.5) continue
      expect(after.positions[i]).toBe(before.positions[i]); expect(after.positions[i + 2]).toBe(before.positions[i + 2])
    }
  })
})

// Edges where the two faces fold back onto each other, by more than 160°.
function folds(m: MeshData) {
  const I = m.indices, N = Array.from({ length: I.length / 3 }, (_, f) => [...faceNormal(m.positions, I, f, [0, 0, 0])]), edge = new Map<string, number>()
  let n = 0
  for (let f = 0; f < I.length; f += 3) for (let e = 0; e < 3; e++) {
    const a = I[f + e], b = I[f + (e + 1) % 3], k = a < b ? `${a},${b}` : `${b},${a}`, g = edge.get(k)
    if (g === undefined) { edge.set(k, f / 3); continue }
    if (N[f / 3][0] * N[g][0] + N[f / 3][1] * N[g][1] + N[f / 3][2] * N[g][2] < Math.cos((160 * Math.PI) / 180)) n++
  }
  return n
}

describe('a flat base’s rim after Even remesh', () => {
  // From simple to complex: one vein leaning out of the bed, one lying above it on its round underside, a tapered one
  // running under it, a fork lying on it, and a trunk with roots, as in Tree mode. Before 1.23.7 these had 9, 27, 14, 22
  // and 19 folds, and all crossed themselves.
  const root = (i: number) => { const a = i * 1.2566 + 0.2, c = Math.cos(a), s = Math.sin(a); return [0, 0, 3, 3 * c, 3 * s, 0.5, 1, 0.87, 3 * c, 3 * s, 0.5, 7 * c, 7 * s, 0, 0.87, 0.73, 7 * c, 7 * s, 0, 12 * c, 12 * s, 0, 0.73, 0.6] }
  const cases: [string, number[]][] = [
    ['one vein leaning at 20°', [-6, 0.1, -2.2, 16, 0.3, 5.8, 1, 1]],
    ['one vein lying above the bed', [-10, 0.1, 0.6, 10, 1.3, 0.6, 1, 1]],
    ['one vein running under the bed', [-10, 0.1, 0.3, 0, 1, 0.1, 1, 0.8, 0, 1, 0.1, 10, 1.3, -0.5, 0.8, 0.6]],
    ['a fork lying on the bed', [-10, 0, 0, 0, 0, 0.1, 1, 1, 0, 0, 0.1, 8, 5, 0, 0.8, 0.8, 0, 0, 0.1, 8, -5, 0.1, 0.7, 0.7]],
    ['a trunk with roots', [0, 0, 0, 0, 0, 14, 2, 2, ...[0, 1, 2, 3, 4].flatMap(root)]],
  ]
  for (const [name, list] of cases) it(`has no folds, crosses itself nowhere and lies on the tubes’ outline: ${name}`, async () => {
    const segs = Float64Array.from(list), { parts, voxel } = buildSkins('voxel', [{ name: '', color: '', segs }], 1.6, 1, 0, 0.6, 4)
    const m = await evenSkin(parts[0], segs, voxel, 0.6, 0), P = m.positions, I = m.indices
    expect(folds(m)).toBe(0)
    expect(selfCrossings(m).pairs).toBe(0)
    expect(edgeProblems(I)).toBe(0)
    expect(pieces(I, P.length / 3)).toBe(1)
    // Every face on the bed faces down, and the rim's corners sit on the outline, but for the fillets where tubes meet.
    const rim = new Set<number>(), N = [0, 0, 0]
    for (let f = 0; f < I.length; f += 3) {
      const on = [I[f], I[f + 1], I[f + 2]].filter(i => P[i * 3 + 2] <= 1e-6)
      if (on.length === 3) expect(faceNormal(P, I, f / 3, N)[2]).toBeLessThan(0)
      else for (const i of on) rim.add(i)
    }
    let off = 0
    for (const i of rim) { let d = Infinity; for (let o = 0; o < segs.length; o += 8) d = Math.min(d, Math.abs(roundCone(P[i * 3], P[i * 3 + 1], 0, segs, o))); off += d }
    expect(rim.size).toBeGreaterThan(20)
    expect(off / rim.size).toBeLessThan(0.075 * voxel)
  })
})

describe('the snap grid’s cells', () => {
  it('give every cell its own key, up and across, far from the middle too', () => {
    const keys = new Set<number>()
    for (let k = -200; k <= 200; k++) keys.add(cellKey(0, 0, k))
    for (let i = -60_000; i <= 60_000; i += 15_000) for (let j = -3; j <= 3; j++) for (let k = 60_000; k <= 60_004; k++) keys.add(cellKey(i, j, k))
    expect(keys.size).toBe(401 + 9 * 7 * 5)
  })
})
