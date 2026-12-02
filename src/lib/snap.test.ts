import { describe, expect, it } from 'vitest'
import { evenRemesh, evenSize } from './even'
import { edgeProblems, pieces, signedVolume, weld } from './mesh'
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
  it('with Even remesh between walls and rim, welds as a slicer does into one closed piece', async () => {
    const m = snapToTubes(await evenRemesh(after, evenSize(v), 60, 0.5), segs, v, 0.6, 0.5, 'rim'), P = m.positions, I = m.indices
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

describe('the snap grid’s cells', () => {
  it('give every cell its own key, up and across, far from the middle too', () => {
    const keys = new Set<number>()
    for (let k = -200; k <= 200; k++) keys.add(cellKey(0, 0, k))
    for (let i = -60_000; i <= 60_000; i += 15_000) for (let j = -3; j <= 3; j++) for (let k = 60_000; k <= 60_004; k++) keys.add(cellKey(i, j, k))
    expect(keys.size).toBe(401 + 9 * 7 * 5)
  })
})
