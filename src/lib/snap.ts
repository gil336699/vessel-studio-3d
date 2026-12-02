// Snap to the tubes: after the Solid skin is built on its grid and rebuilt evenly, each corner still sits a little off
// the tube it skins, by the grid's staircase, which shows on thin veins as grain. Where a corner's tube is alone, far
// from any joint, the tube's true surface is known exactly (a round cone), so the corner is moved onto it. Near joints,
// where fillets blend limbs and the field is no true distance, corners stay as built, and between the two the move
// fades out, so no seam forms where it stops. Only corners move, so the skin stays closed and in one piece.
import type { MeshData } from './mesh'
import { limbs, roundCone } from './tubes'

// A grid cell's key: 2^17 cells along each axis, so a key stays under 2^53 and every cell has its own. (2^20 a side
// passed 2^53: the height was lost, every 128 cells up shared one list, and a snap took 11 to 13 times as long.)
const K = 1 << 17
export const cellKey = (i: number, j: number, k: number) => ((i + K / 2) * K + (j + K / 2)) * K + (k + K / 2)

// blend: the fillets' share of the thinner tube's radius (0 for none); voxel: the grid the skin was built on; floor:
// the flat base's height, whose corners stay on the bed.
// part: 'walls' moves corners off the base, easing in over two cells above it; 'rim' moves the base's rim across the bed,
// at most a quarter cell, and the rest of that eased band, for once the triangles are rebuilt evenly (moving the rim
// before that folds the rebuilt base).
export function snapToTubes(mesh: MeshData, segsIn: Float64Array, voxel: number, blend = 0, floor: number | null = null, part: 'walls' | 'rim' = 'walls'): MeshData {
  const n = segsIn.length / 8
  if (!n || !mesh.positions.length) return mesh
  const { segs, limbOf } = limbs(segsIn)
  // Segments by cell, each in the cells within its own fillet's reach (and a few cells of the grid) of its surface: the
  // tubes a corner can be joined to.
  const cell = Math.max(4 * voxel, 1), grid = new Map<number, number[]>()
  for (let s = 0; s < n; s++) {
    const o = s * 8, rs = Math.max(segs[o + 6], segs[o + 7]), r = rs * (1 + blend) + 5 * voxel
    const lo = [0, 1, 2].map(a => Math.floor((Math.min(segs[o + a], segs[o + 3 + a]) - r) / cell)), hi = [0, 1, 2].map(a => Math.floor((Math.max(segs[o + a], segs[o + 3 + a]) + r) / cell))
    for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
      const q = cellKey(i, j, k), l = grid.get(q)
      if (l) l.push(s); else grid.set(q, [s])
    }
  }
  const P = Float32Array.from(mesh.positions), h = 1e-4 * Math.max(voxel, 1e-3), I = mesh.indices
  // The flat base's rim: corners on the base that share a triangle with one above it. Only they move on the base; the
  // others would fold its triangles over the rim.
  const rim = new Uint8Array(P.length / 3)
  if (floor !== null) for (let f = 0; f < I.length; f += 3) {
    const up = [0, 1, 2].some(q => P[I[f + q] * 3 + 2] > floor + 1e-6)
    if (up) for (let q = 0; q < 3; q++) if (P[I[f + q] * 3 + 2] <= floor + 1e-6) rim[I[f + q]] = 1
  }
  for (let i = 0; i < P.length; i += 3) {
    // On the flat base, only the rim moves, and only across the bed: onto the tube's outline where it meets the base.
    const onFloor = floor !== null && P[i + 2] <= floor + 1e-6
    // The rim pass also finishes the band just above the base that the walls pass eased into, once the rim has moved.
    if (part === 'rim' ? (onFloor ? !rim[i / 3] : P[i + 2] - (floor ?? 0) >= 2 * voxel) : onFloor) continue
    for (let pass = 0; pass < 2; pass++) {
      const x = P[i], y = P[i + 1], z = P[i + 2], l = grid.get(cellKey(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell)))
      if (!l) break
      // The nearest tube, and the nearest of any other limb, in one sweep.
      let d1 = Infinity, s1 = -1, dOther = Infinity, sOther = -1
      for (const s of l) {
        const d = roundCone(x, y, z, segs, s * 8)
        if (d < d1) {
          if (s1 >= 0 && limbOf[s1] !== limbOf[s]) { dOther = d1; sOther = s1 }
          else if (sOther >= 0 && limbOf[sOther] === limbOf[s]) { dOther = Infinity; sOther = -1 }
          d1 = d; s1 = s
        } else if (d < dOther && limbOf[s] !== limbOf[s1]) { dOther = d; sOther = s }
      }
      if (s1 < 0) break
      // Only tubes up to four cells across their radius, fading out by eight: thicker ones are smooth on the grid already.
      const rHere = Math.max(segs[s1 * 8 + 6], segs[s1 * 8 + 7]), u = Math.max(0, Math.min(1, (8 * voxel - rHere) / (4 * voxel)))
      if (!(u > 0)) break
      // Clear of the fillet (as wide as the blend share of the thinner tube) and of the smoothing that spreads it, by two
      // cells, and fully moved three cells on.
      const rOther = sOther >= 0 ? Math.min(segs[sOther * 8 + 6], segs[sOther * 8 + 7]) : 0
      const k = sOther >= 0 ? blend * Math.min(rOther, rHere) : 0
      const t = Math.max(0, Math.min(1, (dOther - d1 - k - 2 * voxel) / (3 * voxel)))
      const w = t * t * (3 - 2 * t) * u * u * (3 - 2 * u)
      if (!(w > 0)) break
      const o = s1 * 8
      const gx = roundCone(x + h, y, z, segs, o) - roundCone(x - h, y, z, segs, o), gy = roundCone(x, y + h, z, segs, o) - roundCone(x, y - h, z, segs, o), gz = roundCone(x, y, z + h, segs, o) - roundCone(x, y, z - h, segs, o)
      const gl = Math.hypot(gx, gy, gz)
      if (!(gl > 0)) break
      if (onFloor) {
        const gh = Math.hypot(gx, gy)
        if (!(Math.abs(d1) < 1.5 * voxel) || !(gh > 0.3 * gl)) break
        // Rebuilt rim corners sit over half a cell apart: moving one at most a quarter keeps it from passing its neighbours.
        const step = w * Math.max(-0.25 * voxel, Math.min(0.25 * voxel, d1 * gl / gh)) / gh
        P[i] = x - gx * step; P[i + 1] = y - gy * step
        continue
      }
      // Just above the base, fade in, so the rim's sharp edge stays where it is.
      const ease = floor === null ? 1 : Math.max(0, Math.min(1, (z - floor) / (2 * voxel))), lift = part === 'rim' ? 1 - ease : ease
      // Never further than a cell: a corner that far off belongs to something the field doesn't describe.
      const step = w * lift * Math.max(-voxel, Math.min(voxel, d1)) / gl
      P[i] = x - gx * step; P[i + 1] = y - gy * step; P[i + 2] = z - gz * step
      if (floor !== null && P[i + 2] < floor) P[i + 2] = floor
    }
  }
  return { positions: P, indices: mesh.indices }
}
