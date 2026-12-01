// Where a surface passes through itself: triangles that cut a triangle they share no corner with. A slicer joins such
// a surface as it slices, but a CAD app can't use it as one solid, so STEP NURBS and its tests look for them.
//
// Candidates come from a grid of cells about twice the mean edge long. Each pair is tested in the one cell that holds
// the corner where their boxes start to overlap, so it is tested once, edge against triangle both ways.
import type { MeshData } from './mesh'

// pairs: how many triangle pairs cross; triangles: every triangle in one, in order; list: the pairs, two by two, if asked.
export type Crossings = { pairs: number; triangles: Uint32Array; list?: Uint32Array }
// keep: also list the pairs. withinPieces: count only pairs in the same closed piece, as a CAD solid can't cross itself
// while two solids may overlap (a slicer, or a CAD union, joins them).
export type CrossingOptions = { keep?: boolean; withinPieces?: boolean }

// Does segment p→q cross triangle abc? (Möller and Trumbore; a segment in the triangle's plane doesn't count.)
function segmentHits(P: ArrayLike<number>, p: number, q: number, a: number, b: number, c: number): boolean {
  const ox = P[p], oy = P[p + 1], oz = P[p + 2], dx = P[q] - ox, dy = P[q + 1] - oy, dz = P[q + 2] - oz
  const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2]
  const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2]
  const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x
  const det = e1x * hx + e1y * hy + e1z * hz
  const scale = Math.hypot(e1x, e1y, e1z) * Math.hypot(e2x, e2y, e2z) * Math.hypot(dx, dy, dz)
  if (Math.abs(det) <= 1e-9 * scale) return false
  const f = 1 / det, sx = ox - P[a], sy = oy - P[a + 1], sz = oz - P[a + 2]
  const u = f * (sx * hx + sy * hy + sz * hz)
  if (u < 0 || u > 1) return false
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x
  const v = f * (dx * qx + dy * qy + dz * qz)
  if (v < 0 || u + v > 1) return false
  const t = f * (e2x * qx + e2y * qy + e2z * qz)
  return t >= 0 && t <= 1
}

export function selfCrossings(mesh: MeshData, { keep = false, withinPieces = false }: CrossingOptions = {}): Crossings {
  const P = mesh.positions, I = mesh.indices, T = I.length / 3
  if (T < 2) return { pairs: 0, triangles: new Uint32Array(0) }
  const box = new Float64Array(T * 6)
  let edges = 0
  for (let t = 0; t < T; t++) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity
    for (let k = 0; k < 3; k++) {
      const o = I[t * 3 + k] * 3
      x0 = Math.min(x0, P[o]); x1 = Math.max(x1, P[o]); y0 = Math.min(y0, P[o + 1]); y1 = Math.max(y1, P[o + 1]); z0 = Math.min(z0, P[o + 2]); z1 = Math.max(z1, P[o + 2])
    }
    box.set([x0, y0, z0, x1, y1, z1], t * 6)
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3
    edges += Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2])
  }
  const cell = Math.max(2 * (edges / T), 1e-9)
  let gx = Infinity, gy = Infinity, gz = Infinity
  for (let t = 0; t < T; t++) { gx = Math.min(gx, box[t * 6]); gy = Math.min(gy, box[t * 6 + 1]); gz = Math.min(gz, box[t * 6 + 2]) }
  const at = (v: number, g: number) => Math.floor((v - g) / cell)
  const key = (i: number, j: number, k: number) => (i * 65536 + j) * 65536 + k
  const cells = new Map<number, number[]>()
  for (let t = 0; t < T; t++) {
    const i0 = at(box[t * 6], gx), j0 = at(box[t * 6 + 1], gy), k0 = at(box[t * 6 + 2], gz)
    const i1 = at(box[t * 6 + 3], gx), j1 = at(box[t * 6 + 4], gy), k1 = at(box[t * 6 + 5], gz)
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
      const id = key(i, j, k), list = cells.get(id)
      if (list) list.push(t); else cells.set(id, [t])
    }
  }
  // Pieces: triangles joined through shared corners.
  const up = Int32Array.from({ length: P.length / 3 }, (_, i) => i)
  const find = (a: number): number => { while (up[a] !== a) a = up[a] = up[up[a]]; return a }
  if (withinPieces) for (let t = 0; t < T; t++) { const a = find(I[t * 3]); up[find(I[t * 3 + 1])] = a; up[find(I[t * 3 + 2])] = a }
  const hit = new Uint8Array(T), found: number[] = []
  let pairs = 0
  for (const [id, list] of cells) for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
    const s = list[x], t = list[y]
    if (box[s * 6] > box[t * 6 + 3] || box[t * 6] > box[s * 6 + 3] || box[s * 6 + 1] > box[t * 6 + 4] || box[t * 6 + 1] > box[s * 6 + 4] || box[s * 6 + 2] > box[t * 6 + 5] || box[t * 6 + 2] > box[s * 6 + 5]) continue
    // Test the pair only in the cell where their boxes' overlap starts.
    if (key(at(Math.max(box[s * 6], box[t * 6]), gx), at(Math.max(box[s * 6 + 1], box[t * 6 + 1]), gy), at(Math.max(box[s * 6 + 2], box[t * 6 + 2]), gz)) !== id) continue
    const a = [I[s * 3], I[s * 3 + 1], I[s * 3 + 2]], b = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]]
    if (a.some(v => b.includes(v))) continue
    if (withinPieces && find(a[0]) !== find(b[0])) continue
    const A = a.map(v => v * 3), B = b.map(v => v * 3)
    let cross = false
    for (let e = 0; e < 3 && !cross; e++) cross = segmentHits(P, A[e], A[(e + 1) % 3], B[0], B[1], B[2]) || segmentHits(P, B[e], B[(e + 1) % 3], A[0], A[1], A[2])
    if (cross) { pairs++; hit[s] = 1; hit[t] = 1; if (keep) found.push(s, t) }
  }
  const triangles: number[] = []
  for (let t = 0; t < T; t++) if (hit[t]) triangles.push(t)
  return { pairs, triangles: Uint32Array.from(triangles), ...(keep ? { list: Uint32Array.from(found) } : {}) }
}
