// The tube skin: one watertight, outward-facing surface round every vein, tapered by its Murray width, for printing.
//
// Each vein segment is a round cone: two spheres and the cone that touches both (Inigo Quilez's exact distance). The
// skin is the zero level of the distance to the nearest cone. That field is sampled only near the veins, in small
// bricks of 8 × 8 × 8 points, so a fine grid fits in memory even when the veins fill a whole organ. Surface nets then
// turns it into triangles. Joints come out smooth and the skin never crosses itself, because it is one level of one
// field. As in Growth Studio's voxel tools, sealed bubbles are filled, pinched squares are joined and pinched vertices
// split, so every edge is used once in each direction.
//
// Fillets (the contest QA's jewelry tree): the veins are split into limbs, chains of segments from fork to fork, with
// the straightest pair of like width at each fork running through as one limb, as a trunk runs through its forks. Each
// limb's field is worked out hard, then joined to what is there with a smooth minimum (Inigo Quilez's polynomial smin),
// as wide as a share of the thinner tube's radius, so each branch meets its limb in a collar instead of a crease.
import { edgeProblems, type MeshData } from './mesh'
import { makeManifold, meshNeighbors, taubin } from './voxel'

const B = 8, SHIFT = 3, MASK = 7, B3 = 512

// A field this many samples big (Float32 and a vertex slot each, 8 bytes a sample) is about 190 MB: the most a tab
// can spare.
export const MAX_SAMPLES = 24_000_000
// With fillets, each sample also keeps the radius of the tube nearest it (4 bytes more): this many fit the same memory.
export const BLEND_MAX_SAMPLES = 16_000_000

export class TubeBudgetError extends Error {}

// floor: cut everything below this height away, flat, so tubes lying on a thin floor print flat on the bed. blend:
// fillets where limbs meet, as wide as this share of the thinner tube's radius; 0 or missing for none.
export type TubeOptions = { voxel: number; smooth?: number; maxSamples?: number; floor?: number; blend?: number }
export type TubeSkin = { mesh: MeshData; voxel: number; bricks: number; samples: number; cavities: number; pinches: number; problems: number }

// Exact signed distance to a round cone from a (radius ra) to b (radius rb). One sphere inside the other is just the
// bigger sphere.
export function roundCone(px: number, py: number, pz: number, s: Float64Array, o: number): number {
  const ax = s[o], ay = s[o + 1], az = s[o + 2], bx = s[o + 3], by = s[o + 4], bz = s[o + 5], r1 = s[o + 6], r2 = s[o + 7]
  const bax = bx - ax, bay = by - ay, baz = bz - az
  const l2 = bax * bax + bay * bay + baz * baz
  const rr = r1 - r2
  const a2 = l2 - rr * rr
  const pax = px - ax, pay = py - ay, paz = pz - az
  if (!(a2 > 1e-12)) {
    return r1 >= r2 ? Math.hypot(pax, pay, paz) - r1 : Math.hypot(px - bx, py - by, pz - bz) - r2
  }
  const il2 = 1 / l2
  const y = pax * bax + pay * bay + paz * baz
  const z = y - l2
  const qx = pax * l2 - bax * y, qy = pay * l2 - bay * y, qz = paz * l2 - baz * y
  const x2 = qx * qx + qy * qy + qz * qz
  const y2 = y * y * l2
  const z2 = z * z * l2
  const k = Math.sign(rr) * rr * rr * x2
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1
}

// The grid for spacing v: its origin and size in samples and bricks, and each segment's box of samples, widened by the
// band where the field is worked out exactly, and by `extra` for fillets, which reach that far beyond a tube.
function layout(segs: Float64Array, v: number, extra = 0) {
  const m = segs.length / 8
  const band = 3 * v + extra
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (let o = 0; o < segs.length; o += 8) {
    const r = Math.max(segs[o + 6], segs[o + 7])
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a], segs[o + a] - r, segs[o + 3 + a] - r)
      hi[a] = Math.max(hi[a], segs[o + a] + r, segs[o + 3 + a] + r)
    }
  }
  const pad = band + 2 * v
  const origin = lo.map(x => x - pad)
  const ni = Math.ceil((hi[0] - lo[0] + 2 * pad) / v) + 1
  const nj = Math.ceil((hi[1] - lo[1] + 2 * pad) / v) + 1
  const nk = Math.ceil((hi[2] - lo[2] + 2 * pad) / v) + 1
  const bx = Math.ceil(ni / B), by = Math.ceil(nj / B), bz = Math.ceil(nk / B)
  const box = new Int32Array(m * 6)
  for (let s = 0; s < m; s++) {
    const o = s * 8, r = Math.max(segs[o + 6], segs[o + 7]) + band
    for (let a = 0; a < 3; a++) {
      const n = a === 0 ? ni : a === 1 ? nj : nk
      box[s * 6 + a] = Math.max(0, Math.floor((Math.min(segs[o + a], segs[o + 3 + a]) - r - origin[a]) / v))
      box[s * 6 + 3 + a] = Math.min(n - 1, Math.ceil((Math.max(segs[o + a], segs[o + 3 + a]) + r - origin[a]) / v))
    }
  }
  return { m, band, origin, ni, nj, nk, bx, by, bz, box }
}

// How far fillets reach beyond the tubes: the blend share of the widest radius.
function blendReach(segs: Float64Array, blend: number): number {
  if (!(blend > 0)) return 0
  let r = 0
  for (let o = 0; o < segs.length; o += 8) r = Math.max(r, segs[o + 6], segs[o + 7])
  return blend * r
}

// How many grid samples the skin needs at spacing v: the bricks the segments' boxes touch, counted exactly but without
// working out the field.
export function countSamples(segs: Float64Array, v: number, blend = 0): number {
  const { m, bx, by, bz, box } = layout(segs, v, blendReach(segs, blend))
  if (bx * by * bz > 64_000_000) return Infinity
  const seen = new Uint8Array(bx * by * bz)
  let bricks = 0
  for (let s = 0; s < m; s++) {
    for (let k = box[s * 6 + 2] >> SHIFT; k <= box[s * 6 + 5] >> SHIFT; k++)
      for (let j = box[s * 6 + 1] >> SHIFT; j <= box[s * 6 + 4] >> SHIFT; j++)
        for (let i = box[s * 6] >> SHIFT; i <= box[s * 6 + 3] >> SHIFT; i++) {
          const b = i + bx * (j + by * k)
          if (!seen[b]) { seen[b] = 1; bricks++ }
        }
  }
  return bricks * B3
}

// The grid spacing for a skin: fine enough that the thinnest tip is `perTip` samples across its radius, and coarser
// only as far as the sample budget needs. tipLimited says the budget made it coarser than that.
export function tubeVoxel(segs: Float64Array, perTip = 2, maxSamples = MAX_SAMPLES, blend = 0): { voxel: number; tipLimited: boolean } {
  let tip = Infinity
  for (let o = 0; o < segs.length; o += 8) tip = Math.min(tip, segs[o + 6], segs[o + 7])
  if (!Number.isFinite(tip) || tip <= 0) tip = 0.5
  const wanted = tip / perTip
  let v = wanted
  for (let guard = 0; guard < 80 && countSamples(segs, v, blend) > maxSamples; guard++) v *= 1.1
  return { voxel: v, tipLimited: v > wanted * 1.001 }
}

// Limbs for fillets: chains of segments between forks and ends, welded where their ends are the same point, and at each
// fork the straightest pair of like width (at most 32° from straight on, the thinner at least 0.6 of the wider) joined
// into one limb. Returns the segments sorted by limb, and each one's limb.
export function limbs(segs: Float64Array): { segs: Float64Array; limbOf: Int32Array } {
  const n = segs.length / 8, ids = new Map<string, number>(), deg: number[] = [], ends: number[] = []
  const vid = (o: number) => {
    const key = `${segs[o]},${segs[o + 1]},${segs[o + 2]}`
    let x = ids.get(key)
    if (x === undefined) { x = deg.length; ids.set(key, x); deg.push(0) }
    deg[x]++
    return x
  }
  for (let s = 0; s < n; s++) ends.push(vid(s * 8), vid(s * 8 + 3))
  const par = Array.from({ length: n }, (_, i) => i)
  const find = (i: number): number => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i] } return i }
  const at = new Map<number, number[]>()
  for (let s = 0; s < n; s++) for (const x of [ends[2 * s], ends[2 * s + 1]]) { const l = at.get(x); if (l) l.push(s); else at.set(x, [s]) }
  for (const [x, l] of at) {
    if (deg[x] === 2 && l.length === 2) { par[find(l[0])] = find(l[1]); continue }
    if (deg[x] < 3) continue
    // Each segment's direction away from the fork, and its radius there.
    const away = (s: number) => {
      const o = s * 8, here = ends[2 * s] === x ? o : o + 3, there = here === o ? o + 3 : o
      const dx = segs[there] - segs[here], dy = segs[there + 1] - segs[here + 1], dz = segs[there + 2] - segs[here + 2], L = Math.hypot(dx, dy, dz) || 1
      return [dx / L, dy / L, dz / L, segs[here === o ? o + 6 : o + 7]]
    }
    let best = -0.85, pick: [number, number] | null = null
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const a = away(l[i]), b = away(l[j]), c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], w = Math.min(a[3], b[3]) / Math.max(a[3], b[3], 1e-12)
      if (w > 0.6 && c < best) { best = c; pick = [l[i], l[j]] }
    }
    if (pick) par[find(pick[0])] = find(pick[1])
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((p, q) => find(p) - find(q) || p - q)
  const sorted = new Float64Array(segs.length), limbOf = new Int32Array(n)
  order.forEach((s, i) => { sorted.set(segs.subarray(s * 8, s * 8 + 8), i * 8); limbOf[i] = find(s) })
  return { segs: sorted, limbOf }
}

export function tubeSkin(segsIn: Float64Array, options: TubeOptions): TubeSkin {
  const v = options.voxel, smooth = options.smooth ?? 2, blend = Math.max(0, options.blend ?? 0)
  const maxSamples = options.maxSamples ?? (blend > 0 ? BLEND_MAX_SAMPLES : MAX_SAMPLES)
  if (!segsIn.length) return { mesh: { positions: new Float32Array(0), indices: new Uint32Array(0) }, voxel: v, bricks: 0, samples: 0, cavities: 0, pinches: 0, problems: 0 }
  if (!(v > 0)) throw new Error('The grid spacing must be positive.')
  const { segs, limbOf } = blend > 0 ? limbs(segsIn) : { segs: segsIn, limbOf: null }
  const { m, band, origin, ni, nj, nk, bx, by, bz, box } = layout(segs, v, blendReach(segs, blend))
  if (bx * by * bz > 64_000_000) throw new TubeBudgetError('The veins span too wide a space for this grid spacing.')
  const table = new Int32Array(bx * by * bz).fill(-1)
  // Bricks the boxes touch, and how many segments each holds.
  let slots = 0
  const counts: number[] = []
  const slotBrick: number[] = []
  for (let s = 0; s < m; s++) {
    for (let k = box[s * 6 + 2] >> SHIFT; k <= box[s * 6 + 5] >> SHIFT; k++)
      for (let j = box[s * 6 + 1] >> SHIFT; j <= box[s * 6 + 4] >> SHIFT; j++)
        for (let i = box[s * 6] >> SHIFT; i <= box[s * 6 + 3] >> SHIFT; i++) {
          const b = i + bx * (j + by * k)
          if (table[b] < 0) { table[b] = slots++; counts.push(0); slotBrick.push(b) }
          counts[table[b]]++
        }
  }
  if (slots * B3 > maxSamples) {
    throw new TubeBudgetError(`The skin would need ${(slots * B3 / 1e6).toFixed(0)} million grid points; the limit is ${(maxSamples / 1e6).toFixed(0)} million. Use a coarser grid, wider tips or fewer veins.`)
  }
  const start = new Int32Array(slots + 1)
  for (let q = 0; q < slots; q++) start[q + 1] = start[q] + counts[q]
  const refs = new Int32Array(start[slots])
  const fill = start.slice(0, slots)
  for (let s = 0; s < m; s++) {
    for (let k = box[s * 6 + 2] >> SHIFT; k <= box[s * 6 + 5] >> SHIFT; k++)
      for (let j = box[s * 6 + 1] >> SHIFT; j <= box[s * 6 + 4] >> SHIFT; j++)
        for (let i = box[s * 6] >> SHIFT; i <= box[s * 6 + 3] >> SHIFT; i++) refs[fill[table[i + bx * (j + by * k)]]++] = s
  }
  // The field: far (the band) everywhere, then the nearest cone at every sample in a segment's box. With fillets, each
  // limb's own nearest cone (T, with that cone's radius in RT) is joined to the field with a smooth minimum as wide as
  // the blend share of the thinner of the two tubes (RF holds the radius of the tube nearest each sample).
  const F = new Float32Array(slots * B3).fill(band)
  // Bricks where the field was changed below are no longer a true distance, so the skips that rely on that are off
  // there and next to them. A fillet's width changes from one tube to the next, so near one the field can change faster
  // than a distance does.
  const dirty = new Uint8Array(slots)
  const T = new Float32Array(B3).fill(Infinity), RT = new Float32Array(B3), touched: number[] = []
  const RF = limbOf ? new Float32Array(slots * B3) : null
  for (let q = 0; q < slots; q++) {
    const b = slotBrick[q]
    const bi = (b % bx) * B, bj = (Math.floor(b / bx) % by) * B, bk = Math.floor(b / (bx * by)) * B
    const base = q * B3
    const flush = () => {
      for (const li of touched) {
        const g = base + li, t2 = T[li], rt = RT[li]
        T[li] = Infinity
        if (RF![g] === 0) { if (t2 < F[g]) { F[g] = t2; RF![g] = rt } continue }
        const a2 = F[g], kk = blend * Math.min(RF![g], rt), h = kk > 0 ? Math.max(kk - Math.abs(a2 - t2), 0) / kk : 0
        if (h > 0) dirty[q] = 1
        F[g] = Math.min(a2, t2) - (h * h * kk) / 4
        if (t2 < a2) RF![g] = rt
      }
      touched.length = 0
    }
    let cur = -1
    for (let r = start[q]; r < start[q + 1]; r++) {
      const s = refs[r]
      if (limbOf && limbOf[s] !== cur) { if (cur >= 0) flush(); cur = limbOf[s] }
      const rs = Math.max(1e-6, Math.min(segs[s * 8 + 6], segs[s * 8 + 7]))
      const i0 = Math.max(bi, box[s * 6]), i1 = Math.min(bi + B - 1, box[s * 6 + 3])
      const j0 = Math.max(bj, box[s * 6 + 1]), j1 = Math.min(bj + B - 1, box[s * 6 + 4])
      const k0 = Math.max(bk, box[s * 6 + 2]), k1 = Math.min(bk + B - 1, box[s * 6 + 5])
      for (let k = k0; k <= k1; k++) {
        const pz = origin[2] + k * v
        for (let j = j0; j <= j1; j++) {
          const py = origin[1] + j * v
          const lrow = ((j - bj) << SHIFT) + ((k - bk) << (2 * SHIFT)) - bi, row = base + lrow
          for (let i = i0; i <= i1; i++) {
            const d = roundCone(origin[0] + i * v, py, pz, segs, s * 8)
            if (!limbOf) { if (d < F[row + i]) F[row + i] = d; continue }
            const li = lrow + i
            if (T[li] === Infinity) touched.push(li)
            if (d < T[li]) { T[li] = d; RT[li] = rs }
          }
        }
      }
    }
    if (limbOf) flush()
  }
  const slotOf = (i: number, j: number, k: number) => {
    if (i < 0 || j < 0 || k < 0 || i >= ni || j >= nj || k >= nk) return -1
    return table[(i >> SHIFT) + bx * ((j >> SHIFT) + by * (k >> SHIFT))]
  }
  const local = (i: number, j: number, k: number) => (i & MASK) + ((j & MASK) << SHIFT) + ((k & MASK) << (2 * SHIFT))
  const at = (i: number, j: number, k: number) => {
    const q = slotOf(i, j, k)
    return q < 0 ? band : F[q * B3 + local(i, j, k)]
  }
  const brickOrigin = (q: number): [number, number, number] => {
    const b = slotBrick[q]
    return [(b % bx) * B, (Math.floor(b / bx) % by) * B, Math.floor(b / (bx * by)) * B]
  }

  // A flat base: the field is the farther of the tubes' surface and the plane, so below it is outside.
  if (options.floor !== undefined) {
    const zf = options.floor
    for (let q = 0; q < slots; q++) {
      const bk = Math.floor(slotBrick[q] / (bx * by)) * B
      for (let kk = 0; kk < B; kk++) {
        const dz = zf - (origin[2] + (bk + kk) * v)
        if (dz <= -band) continue
        for (let jj = 0; jj < B; jj++) for (let ii = 0; ii < B; ii++) {
          const o = q * B3 + ii + (jj << SHIFT) + (kk << (2 * SHIFT))
          if (dz > F[o]) { F[o] = dz; dirty[q] = 1 }
        }
      }
    }
  }
  // Pinches: a square of four samples alternating inside, outside, inside, outside would join four faces along one
  // edge. The outside corner nearest the surface moves just inside, as Growth Studio's joinPinches does. The first
  // pass looks at every square near the skin; later passes only at squares round the samples just moved.
  let pinches = 0
  const axes: [number, number, number][] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
  const planes: [number, number][] = [[1, 2], [0, 2], [0, 1]]
  let moved: number[] = []
  const square = (i: number, j: number, k: number, u: [number, number, number], w: [number, number, number]) => {
    const fa = at(i, j, k), fb = at(i + u[0], j + u[1], k + u[2])
    const fc = at(i + u[0] + w[0], j + u[1] + w[1], k + u[2] + w[2]), fd = at(i + w[0], j + w[1], k + w[2])
    const a = fa < 0, b = fb < 0, c = fc < 0, d = fd < 0
    if (a !== c || b !== d || a === b) return
    // The two outside corners: b and d when a is inside, else a and c.
    const pick: [number, number, number] = a
      ? (fb <= fd ? [i + u[0], j + u[1], k + u[2]] : [i + w[0], j + w[1], k + w[2]])
      : (fa <= fc ? [i, j, k] : [i + u[0] + w[0], j + u[1] + w[1], k + u[2] + w[2]])
    const pq = slotOf(...pick)
    if (pq < 0) return
    F[pq * B3 + local(...pick)] = -1e-6
    dirty[pq] = 1
    pinches++
    moved.push(...pick)
  }
  const near = 1.5 * v
  for (let q = 0; q < slots; q++) {
    const [bi, bj, bk] = brickOrigin(q)
    for (let lk = 0; lk < B; lk++) for (let lj = 0; lj < B; lj++) for (let li = 0; li < B; li++) {
      const fa = F[q * B3 + li + (lj << SHIFT) + (lk << (2 * SHIFT))]
      // A true distance changes by at most the distance moved, so a sample this far from the skin starts no square
      // that changes sign. Bubbles filled above are small and near zero, so they are never skipped. A fillet's field
      // isn't a true distance: its bricks are looked at whole.
      if (!dirty[q] && (fa > near || fa < -near)) continue
      for (const [ua, va] of planes) square(bi + li, bj + lj, bk + lk, axes[ua], axes[va])
    }
  }
  for (let pass = 0; pass < 16 && moved.length; pass++) {
    const last = moved
    moved = []
    for (let p = 0; p < last.length; p += 3) {
      const i = last[p], j = last[p + 1], k = last[p + 2]
      for (const [ua, va] of planes) {
        const u = axes[ua], w = axes[va]
        square(i, j, k, u, w)
        square(i - u[0], j - u[1], k - u[2], u, w)
        square(i - w[0], j - w[1], k - w[2], u, w)
        square(i - u[0] - w[0], j - u[1] - w[1], k - u[2] - w[2], u, w)
      }
    }
  }
  // Sealed bubbles: positive samples the outside can't reach. This comes after the pinches, as joining a pinch can seal
  // a bubble of a single sample. The outside is every sample outside the bricks, so any
  // positive sample next to a missing brick or the grid's edge starts the flood.
  const reached = new Uint8Array(slots * B3)
  const queue = new Int32Array(slots * B3)
  let head = 0, tail = 0
  const steps: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
  for (let q = 0; q < slots; q++) {
    const [bi, bj, bk] = brickOrigin(q)
    for (let lk = 0; lk < B; lk++) for (let lj = 0; lj < B; lj++) for (let li = 0; li < B; li++) {
      if (li > 0 && li < B - 1 && lj > 0 && lj < B - 1 && lk > 0 && lk < B - 1) continue
      const g = q * B3 + li + (lj << SHIFT) + (lk << (2 * SHIFT))
      if (!(F[g] > 0) || reached[g]) continue
      const i = bi + li, j = bj + lj, k = bk + lk
      if (steps.some(([di, dj, dk]) => slotOf(i + di, j + dj, k + dk) < 0)) { reached[g] = 1; queue[tail++] = g }
    }
  }
  while (head < tail) {
    const g = queue[head++], q = g >> (3 * SHIFT), l = g & (B3 - 1)
    const [bi, bj, bk] = brickOrigin(q)
    const i = bi + (l & MASK), j = bj + ((l >> SHIFT) & MASK), k = bk + (l >> (2 * SHIFT))
    for (const [di, dj, dk] of steps) {
      const nq = slotOf(i + di, j + dj, k + dk)
      if (nq < 0) continue
      const ng = nq * B3 + local(i + di, j + dj, k + dk)
      if (!reached[ng] && F[ng] > 0) { reached[ng] = 1; queue[tail++] = ng }
    }
  }
  let cavities = 0
  for (let g = 0; g < F.length; g++) if (F[g] > 0 && !reached[g]) { F[g] = -Math.min(F[g], 0.5 * v); cavities++; dirty[g >> (3 * SHIFT)] = 1 }

  // A brick's cells and edges reach into the bricks after it along each axis.
  const changedNear = new Uint8Array(slots)
  for (let q = 0; q < slots; q++) {
    if (dirty[q]) { changedNear[q] = 1; continue }
    const [bi, bj, bk] = brickOrigin(q)
    for (let c = 1; c < 8 && !changedNear[q]; c++) {
      const nq = slotOf(bi + (c & 1 ? B : 0), bj + (c & 2 ? B : 0), bk + (c & 4 ? B : 0))
      if (nq >= 0 && dirty[nq]) changedNear[q] = 1
    }
  }

  // Surface nets: one vertex in each cell the skin passes through, at the average of its edge crossings.
  const vertexOf = new Int32Array(slots * B3).fill(-1)
  let positions = new Float32Array(1 << 16), count = 0
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  const val = new Float32Array(8)
  for (let q = 0; q < slots; q++) {
    const [bi, bj, bk] = brickOrigin(q)
    for (let lk = 0; lk < B; lk++) for (let lj = 0; lj < B; lj++) for (let li = 0; li < B; li++) {
      const i = bi + li, j = bj + lj, k = bk + lk
      if (i >= ni - 1 || j >= nj - 1 || k >= nk - 1) continue
      const f000 = F[q * B3 + li + (lj << SHIFT) + (lk << (2 * SHIFT))]
      // Every corner is within 1.74 grid steps of this one, so in a true distance field they all share its sign.
      if (!changedNear[q] && (f000 > 1.8 * v || f000 < -1.8 * v)) continue
      let neg = 0
      if (li < B - 1 && lj < B - 1 && lk < B - 1) {
        const g = q * B3 + li + (lj << SHIFT) + (lk << (2 * SHIFT))
        for (let c = 0; c < 8; c++) { const [a, b, d] = corner[c]; val[c] = F[g + a + (b << SHIFT) + (d << (2 * SHIFT))]; if (val[c] < 0) neg++ }
      } else {
        for (let c = 0; c < 8; c++) { const [a, b, d] = corner[c]; val[c] = at(i + a, j + b, k + d); if (val[c] < 0) neg++ }
      }
      if (neg === 0 || neg === 8) continue
      let x = 0, y = 0, z = 0, n = 0
      for (const [p, r] of edges) {
        const fp = val[p], fq = val[r]
        if ((fp < 0) === (fq < 0)) continue
        const t = fp / (fp - fq), A = corner[p], C = corner[r]
        x += A[0] + t * (C[0] - A[0]); y += A[1] + t * (C[1] - A[1]); z += A[2] + t * (C[2] - A[2]); n++
      }
      if (count * 3 + 3 > positions.length) { const grown = new Float32Array(positions.length * 2); grown.set(positions); positions = grown }
      vertexOf[q * B3 + li + (lj << SHIFT) + (lk << (2 * SHIFT))] = count
      positions[count * 3] = origin[0] + (i + x / n) * v
      positions[count * 3 + 1] = origin[1] + (j + y / n) * v
      positions[count * 3 + 2] = origin[2] + (k + z / n) * v
      count++
    }
  }
  const cell = (i: number, j: number, k: number) => {
    const q = slotOf(i, j, k)
    return q < 0 ? -1 : vertexOf[q * B3 + local(i, j, k)]
  }
  let tri = new Uint32Array(1 << 16), t = 0
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (t + 6 > tri.length) { const grown = new Uint32Array(tri.length * 2); grown.set(tri); tri = grown }
    if (flip) { tri[t++] = a; tri[t++] = c; tri[t++] = b; tri[t++] = a; tri[t++] = d; tri[t++] = c }
    else { tri[t++] = a; tri[t++] = b; tri[t++] = c; tri[t++] = a; tri[t++] = c; tri[t++] = d }
  }
  for (let q = 0; q < slots; q++) {
    const [bi, bj, bk] = brickOrigin(q)
    for (let lk = 0; lk < B; lk++) for (let lj = 0; lj < B; lj++) for (let li = 0; li < B; li++) {
      const i = bi + li, j = bj + lj, k = bk + lk
      const f0 = F[q * B3 + li + (lj << SHIFT) + (lk << (2 * SHIFT))]
      if (!changedNear[q] && (f0 > 1.1 * v || f0 < -1.1 * v)) continue
      if (j >= 1 && k >= 1) {
        const f1 = at(i + 1, j, k)
        if ((f0 < 0) !== (f1 < 0)) quad(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k), !(f0 < 0))
      }
      if (i >= 1 && k >= 1) {
        const f1 = at(i, j + 1, k)
        if ((f0 < 0) !== (f1 < 0)) quad(cell(i - 1, j, k - 1), cell(i - 1, j, k), cell(i, j, k), cell(i, j, k - 1), !(f0 < 0))
      }
      if (i >= 1 && j >= 1) {
        const f1 = at(i, j, k + 1)
        if ((f0 < 0) !== (f1 < 0)) quad(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k), !(f0 < 0))
      }
    }
  }
  let mesh: MeshData = makeManifold({ positions: positions.slice(0, count * 3), indices: tri.slice(0, t) })
  // The flat base: a corner of a cell the floor passes through sits up to a cell above it, as each corner is the average
  // of where its cell crosses the surface, so the base would be flat only well inside its edge, and not at all under a
  // vein a few cells wide. Corners within half a cell of the floor go onto it. Moving corners only up and down keeps
  // every face that looks down looking down.
  const zf = options.floor
  let onBase: Uint8Array | null = null
  if (zf !== undefined) {
    const P = mesh.positions
    onBase = new Uint8Array(P.length / 3)
    for (let i = 0; i < onBase.length; i++) if (P[i * 3 + 2] < zf + 0.5 * v) { P[i * 3 + 2] = zf; onBase[i] = 1 }
  }
  if (smooth > 0) mesh = { positions: taubin(mesh.positions, meshNeighbors(mesh.indices, mesh.positions.length / 3), smooth), indices: mesh.indices }
  // Smoothing moves the base a hair off its plane: put it back, and nothing below it.
  if (zf !== undefined) for (let i = 0; i * 3 < mesh.positions.length; i++) if (onBase![i] || mesh.positions[i * 3 + 2] < zf) mesh.positions[i * 3 + 2] = zf
  return { mesh, voxel: v, bricks: slots, samples: slots * B3, cavities, pinches, problems: edgeProblems(mesh.indices) }
}
