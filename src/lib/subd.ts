// SubD pipes: an all-quad control net round the veins, in the spirit of Rhino's MultiPipe, and its smooth Catmull–Clark
// surface for printing. Rhino (ToSubD), Blender (a Subdivision Surface modifier) and Fusion (Quad mesh to T-Splines)
// can open the net and keep editing it.
//
// The veins are welded back into a graph and split into limbs. At every fork the straightest, widest pair of veins runs
// through as one tube, and every other vein there grows out of that tube's side, through a smaller face inset into one of
// its faces (a branch at least half its tube's width takes the whole face, for a smooth crotch), where it leaves the
// tube. So every face is a quad, trunks stay round through their forks, and close forks don't fight over the same
// stretch of trunk. (In grown networks a fork comes every two to four segments, about the sum of the two forks' tube
// radii; junctions built round each fork point, as MultiPipe's are, need several radii of trunk each.)
//
// Each ring is a square, sized so that the smooth surface is as wide as the vein: the limit of a square ring is
// RING_LIMIT of its radius. A tube's faces are turned, a little at a time, so that a face looks straight at each branch
// that leaves it.
import type { MeshData } from './mesh'

// The radius of a long tube's limit surface over the radius of its square rings: between 0.648 (at a face's middle) and
// 0.667 (at a ring's corner); this middle value keeps the width within 1.5 %.
export const RING_LIMIT = 0.6574

export type QuadNet = { positions: Float64Array; quads: Uint32Array }
export type PipeStats = {
  // Tubes, and the branches grown out of another tube's side.
  limbs: number; branches: number
  // Short twigs wholly inside the tube they leave (the tube covers them), and branches that took a face beside the one
  // that looks straight at them because another branch had it.
  inside: number; beside: number
  // Branch ends that found no face free on their tube, so are capped beside it.
  loose: number
}

type V3 = [number, number, number]
const QUARTER = Math.PI / 2
// A branch at least this share of its tube's width grows out of a whole face.
const FULL = 0.5
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const addS = (a: V3, b: V3, s: number): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
// A unit vector square to t, the same for the same t.
const perp = (t: V3): V3 => unit(cross(t, Math.abs(t[0]) < 0.6 ? [1, 0, 0] : [0, 1, 0]))
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const median = (a: number[]) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] }

// A limb's centre line: its points, the arc length at each, and each segment's radius at its two ends.
class Path {
  readonly S: number[]
  readonly total: number
  constructor(readonly P: V3[], readonly r0: number[], readonly r1: number[], readonly closed: boolean) {
    this.S = [0]
    for (let i = 0; i + 1 < P.length; i++) this.S.push(this.S[i] + len(sub(P[i + 1], P[i])))
    this.total = this.S[this.S.length - 1]
  }
  private locate(x: number): [number, number] {
    x = this.closed ? ((x % this.total) + this.total) % this.total : Math.min(Math.max(x, 0), this.total)
    let lo = 0, hi = this.P.length - 2
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.S[mid] <= x) lo = mid; else hi = mid - 1 }
    const l = this.S[lo + 1] - this.S[lo]
    return [lo, l > 0 ? Math.min(1, (x - this.S[lo]) / l) : 0]
  }
  at(x: number): V3 { const [i, f] = this.locate(x); return addS(this.P[i], sub(this.P[i + 1], this.P[i]), f) }
  radius(x: number) { const [i, f] = this.locate(x); return this.r0[i] + (this.r1[i] - this.r0[i]) * f }
  // The direction along the line, over a window either side, so a ring isn't tipped by one small kink.
  tangent(x: number, w: number): V3 {
    let a = x - w, b = x + w
    if (!this.closed) {
      if (a < 0) { b = Math.min(this.total, b - a); a = 0 }
      if (b > this.total) { a = Math.max(0, a - (b - this.total)); b = this.total }
    }
    const d = sub(this.at(b), this.at(a))
    if (len(d) > 1e-9) return unit(d)
    const [i] = this.locate(x)
    return unit(sub(this.P[i + 1], this.P[i]))
  }
  // Nearest distance from p to the line between arc lengths lo and hi, and the radius there.
  near(p: V3, lo: number, hi: number): { d: number; r: number; x: number } {
    const m = this.P.length - 1
    let i0 = 0, count = m
    if (!this.closed) { i0 = this.locate(lo)[0]; count = this.locate(hi)[0] - i0 + 1 }
    else if (hi - lo < this.total) { i0 = this.locate(lo)[0]; count = ((this.locate(hi)[0] - i0 + m) % m) + 1 }
    let best = Infinity, r = 0, x = 0
    for (let q = 0; q < count; q++) {
      const i = (i0 + q) % m
      const a = this.P[i], ab = sub(this.P[i + 1], a)
      const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const d = len(sub(p, addS(a, ab, t)))
      if (d < best) { best = d; r = this.r0[i] + (this.r1[i] - this.r0[i]) * t; x = this.S[i] + (this.S[i + 1] - this.S[i]) * t }
    }
    return { d: best, r, x }
  }
}

// Where a branch grows out of a tube: the branch (limb), which of its ends, the tube it leaves (host) at arc length s,
// the direction it leaves in, its own radius, how far along itself it clears the tube, and the face cut for it.
type Attach = {
  limb: number; atStart: boolean; host: number; s: number; dir: V3; rs: number; clear: number
  inner: number[] | null
}
type Station = { x: number; c: V3; t: V3; rho: number; R: number; r: V3; phi: number }
type Limb = {
  verts: number[]; edges: number[]; closed: boolean; path: Path
  start: Attach | null; end: Attach | null; capStart: boolean; capEnd: boolean
  hosted: Attach[]; dropped: boolean
  stations: Station[]; rings: number[][]; done: 0 | 1 | 2
  // Faces of this tube with a branch's face inset into them: key interval * 4 + side.
  cut: Map<number, number[]>
}

// For tests and probes: which limb, and which part of it, made each quad.
export type PipeTrace = { limb: number[]; part: string[]; why?: string[]; limbs?: { closed: boolean; start: number; end: number; verts: number; at: number[][] }[] }

export function pipeNet(segs: Float64Array, trace?: PipeTrace): { net: QuadNet; stats: PipeStats } {
  // The graph: segment ends welded where they meet exactly, as the veins share their points.
  const ids = new Map<string, number>()
  const X: number[] = [], Y: number[] = [], Z: number[] = []
  const vert = (o: number) => {
    const k = `${segs[o]},${segs[o + 1]},${segs[o + 2]}`
    let v = ids.get(k)
    if (v === undefined) { v = X.length; ids.set(k, v); X.push(segs[o]); Y.push(segs[o + 1]); Z.push(segs[o + 2]) }
    return v
  }
  const ea: number[] = [], eb: number[] = [], ra: number[] = [], rb: number[] = []
  const pairs = new Set<string>()
  for (let o = 0; o + 7 < segs.length; o += 8) {
    const a = vert(o), b = vert(o + 3)
    if (a === b) continue
    const k = a < b ? `${a} ${b}` : `${b} ${a}`
    if (pairs.has(k)) continue
    pairs.add(k)
    ea.push(a); eb.push(b); ra.push(Math.max(1e-4, segs[o + 6])); rb.push(Math.max(1e-4, segs[o + 7]))
  }
  const V = X.length, E = ea.length
  const pos = (v: number): V3 => [X[v], Y[v], Z[v]]
  const inc: number[][] = Array.from({ length: V }, () => [])
  for (let e = 0; e < E; e++) { inc[ea[e]].push(e); inc[eb[e]].push(e) }
  const other = (e: number, v: number) => (ea[e] === v ? eb[e] : ea[e])
  const radiusAt = (e: number, v: number) => (ea[e] === v ? ra[e] : rb[e])
  const seg = median(Array.from({ length: E }, (_, e) => len(sub(pos(eb[e]), pos(ea[e]))))) || 1

  // At each point, the pair of veins that runs through: the straightest, favouring two of a like width.
  const thru = new Int32Array(V * 2).fill(-1)
  for (let v = 0; v < V; v++) {
    const es = inc[v]
    if (es.length < 2) continue
    if (es.length === 2) { thru[2 * v] = es[0]; thru[2 * v + 1] = es[1]; continue }
    const p = pos(v)
    const dirs = es.map(e => unit(sub(pos(other(e, v)), p)))
    const far = es.map(e => radiusAt(e, other(e, v)))
    let best = -Infinity
    for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
      const score = ((1 - dot(dirs[i], dirs[j])) / 2) * (0.25 + 0.75 * Math.min(far[i], far[j]) / Math.max(far[i], far[j]))
      if (score > best + 1e-12) { best = score; thru[2 * v] = es[i]; thru[2 * v + 1] = es[j] }
    }
  }
  const next = (v: number, e: number) => (thru[2 * v] === e ? thru[2 * v + 1] : thru[2 * v + 1] === e ? thru[2 * v] : -1)

  // Limbs: runs of veins that pass straight through every point on the way.
  const limbOf = new Int32Array(E).fill(-1)
  const limbs: Limb[] = []
  for (let e0 = 0; e0 < E; e0++) {
    if (limbOf[e0] >= 0) continue
    const id = limbs.length
    limbOf[e0] = id
    const vs = [ea[e0], eb[e0]], es = [e0]
    let closed = false
    for (let v = eb[e0], e = e0; ;) {
      const f = next(v, e)
      if (f < 0) break
      if (f === e0) { closed = true; break }
      if (limbOf[f] >= 0) break
      limbOf[f] = id; es.push(f); v = other(f, v); vs.push(v); e = f
    }
    if (!closed) {
      const bv: number[] = [], be: number[] = []
      for (let v = ea[e0], e = e0; ;) {
        const f = next(v, e)
        if (f < 0 || limbOf[f] >= 0) break
        limbOf[f] = id; be.push(f); v = other(f, v); bv.push(v); e = f
      }
      vs.unshift(...bv.reverse()); es.unshift(...be.reverse())
    }
    limbs.push({
      verts: vs, edges: es, closed, path: null as unknown as Path, start: null, end: null, capStart: false, capEnd: false,
      hosted: [], dropped: false, stations: [], rings: [], done: 0, cut: new Map(),
    })
  }
  // Which limb runs through each point, and (once every limb faces its final way) where along it.
  const hostLimb = new Int32Array(V).fill(-1), hostAt = new Int32Array(V).fill(-1)
  const through = (record: (v: number, id: number, i: number) => void) => limbs.forEach((L, id) => {
    const m = L.edges.length
    for (let i = 0; i <= m; i++) {
      const v = L.verts[i]
      const ePrev = i > 0 ? L.edges[i - 1] : L.closed ? L.edges[m - 1] : -1
      const eNext = i < m ? L.edges[i] : L.closed ? L.edges[0] : -1
      if (ePrev >= 0 && eNext >= 0 && next(v, ePrev) === eNext) record(v, id, L.closed && i === m ? 0 : i)
    }
  })
  through((v, id) => { if (hostLimb[v] < 0) hostLimb[v] = id })
  // Ends: a cap where a vein ends, a branch where it leaves another tube. A limb with one branch end starts there.
  for (const L of limbs) {
    if (!L.closed) {
      const branchy = (v: number) => inc[v].length >= 2 && hostLimb[v] >= 0
      if (!branchy(L.verts[0]) && branchy(L.verts[L.verts.length - 1])) { L.verts.reverse(); L.edges.reverse() }
    }
    const P = L.verts.map(pos)
    const r0 = L.edges.map((e, i) => radiusAt(e, L.verts[i])), r1 = L.edges.map((e, i) => radiusAt(e, L.verts[i + 1]))
    L.path = new Path(P, r0, r1, L.closed)
  }
  through((v, id, i) => { if (hostLimb[v] === id && hostAt[v] < 0) hostAt[v] = i })
  const farOnOwnSide = (L: Limb, s: number, atStart: boolean) => (atStart ? s : L.path.total - s) > Math.max(6 * seg, L.path.total / 3)
  limbs.forEach((L, id) => {
    if (L.closed) return
    for (const atStart of [true, false]) {
      const v = atStart ? L.verts[0] : L.verts[L.verts.length - 1]
      const host = hostLimb[v]
      // A limb that ends on its own side (a lasso) joins it there, unless that is near the end that joins: then the
      // face would be its own last ring's, and it is capped.
      if (inc[v].length < 2 || host < 0 || host === id && !farOnOwnSide(L, L.path.S[hostAt[v]], atStart)) {
        if (atStart) L.capStart = true; else L.capEnd = true
        if (trace) (trace.why ??= []).push(`${id} ${atStart ? 'start' : 'end'}: ${inc[v].length < 2 ? 'tip' : host < 0 ? 'no tube through' : 'own side'}`)
        continue
      }
      const H = limbs[host]
      const a: Attach = { limb: id, atStart, host, s: H.path.S[hostAt[v]], dir: [0, 0, 1], rs: 0, clear: 0, inner: null }
      if (atStart) L.start = a; else L.end = a
    }
  })

  // How far along a branch its ring clears the tube it leaves: every point of a square ring of the branch's radius
  // outside that tube, with a little room.
  const clearOf = (a: Attach): number => {
    const L = limbs[a.limb], H = limbs[a.host], path = L.path
    const along = (d: number) => (a.atStart ? d : path.total - d)
    const rh = H.path.radius(a.s)
    // The branch's own radius, past the segment where it narrows from the vein it leaves.
    a.rs = path.radius(along(Math.min(path.total, 1.5 * seg)))
    const Rs = a.rs / RING_LIMIT, w = Math.max(0.5 * seg, Math.min(2 * seg, 0.5 * Rs))
    a.dir = unit(sub(path.at(along(Math.min(path.total, Math.max(seg, rh)))), path.at(along(0))))
    const W = 4 * Math.max(rh, a.rs) + 3 * seg
    for (let k = 1; ; k++) {
      const d = k * 0.2 * seg
      if (d > path.total) return path.total // never clears: all of it is inside
      const c = path.at(along(d)), t = path.tangent(along(d), w)
      const b1 = perp(t), b2 = cross(t, b1)
      let ok = true
      for (let q = 0; q < 8 && ok; q++) {
        const p = addS(addS(c, b1, Rs * Math.cos(q * Math.PI / 4)), b2, Rs * Math.sin(q * Math.PI / 4))
        const n = H.path.near(p, a.s - W, a.s + W)
        if (n.d < n.r + 0.4 * a.rs) ok = false
      }
      if (ok) {
        // The branch grows out of the tube where it leaves it: opposite its first clear ring, facing it. A branch that
        // runs along its tube a while (a shallow one) is merged into the tube till then, as the solid skin merges it.
        const n = H.path.near(c, a.s - W, a.s + W)
        if (!H.closed) n.x = Math.min(H.path.total, Math.max(0, n.x))
        const foot = H.path.at(n.x)
        if (len(sub(c, foot)) > 1e-9) { a.s = n.x; a.dir = unit(sub(c, foot)) }
        return d
      }
    }
  }
  // Twigs wholly inside the tube they leave are dropped, and the branches they carry move onto that tube.
  const stats: PipeStats = { limbs: 0, branches: 0, inside: 0, beside: 0, loose: 0 }
  const attaches: Attach[] = limbs.flatMap(L => [L.start, L.end].filter((a): a is Attach => a !== null))
  for (const a of attaches) a.clear = clearOf(a)
  const room = (L: Limb) => L.path.total - (L.start ? L.start.clear : 0) - (L.end ? L.end.clear : 0)
  const order = limbs.map((_, i) => i)
  let changed = true
  while (changed) {
    changed = false
    for (const id of order) {
      const L = limbs[id]
      // Only twigs (a branch start and a free tip): a bridge between two tubes always stays, so nothing it holds on
      // to comes loose.
      if (L.dropped || L.closed || !L.start || L.end || room(L) > 0.25 * seg) continue
      L.dropped = true; changed = true; stats.inside++
      // Its own branches now grow out of the tube it left, where it left it.
      for (const a of attaches) if (a.host === id && !limbs[a.limb].dropped) {
        if (L.start.host === a.limb && !farOnOwnSide(limbs[a.limb], L.start.s, a.atStart)) {
          if (trace) (trace.why ??= []).push(`${a.limb} ${a.atStart ? 'start' : 'end'}: moved onto its own side`)
          // It would grow out of its own side: capped, as a lasso is.
          const B = limbs[a.limb]
          if (a.atStart) { B.start = null; B.capStart = true } else { B.end = null; B.capEnd = true }
          a.host = a.limb
          continue
        }
        a.host = L.start.host; a.s = L.start.s; a.clear = clearOf(a)
      }
    }
  }
  const live = (a: Attach) => (a.atStart ? limbs[a.limb].start : limbs[a.limb].end) === a
  for (const a of attaches) if (live(a) && !limbs[a.limb].dropped && !limbs[a.host].dropped) limbs[a.host].hosted.push(a)
  for (const a of attaches) if (live(a) && limbs[a.host].dropped) {
    // A branch whose new tube was also dropped (a chain of twigs inside one tube) caps instead.
    const L = limbs[a.limb]
    if (trace) (trace.why ??= []).push(`${a.limb} ${a.atStart ? 'start' : 'end'}: its tube was dropped`)
    if (a.atStart) { L.start = null; L.capStart = true } else { L.end = null; L.capEnd = true }
  }

  const positions: number[] = []
  const addPoint = (p: V3) => { positions.push(p[0], p[1], p[2]); return positions.length / 3 - 1 }
  const P3 = (i: number): V3 => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]

  // A limb's rings: stations along it, framed so they don't twist, turned so faces look at their branches.
  const finish = (id: number) => {
    const L = limbs[id]
    if (L.done === 2 || L.dropped) return
    if (L.done === 1) return // a loop of branches growing out of each other: this one starts unaligned
    L.done = 1
    if (L.start && limbs[L.start.host].done === 0) finish(L.start.host)
    const path = L.path
    const R = (x: number) => path.radius(x) / RING_LIMIT
    const h = (x: number) => Math.min(3 * seg, Math.max(0.8 * seg, R(x)))
    let x0 = L.start ? L.start.clear : 0
    let x1 = L.closed ? NaN : path.total - (L.end ? L.end.clear : 0)
    // A bridge too short to clear both its tubes keeps one ring, in the middle of the overlap; two, a face's length
    // apart, if branches grow out of it.
    if (!L.closed && x1 < x0) { x0 = x1 = Math.min(path.total, Math.max(0, (x0 + x1) / 2)) }
    // Each branch needs a stretch of this tube between two rings for its face.
    const zones: { s: number; L: number; a: Attach[] }[] = []
    for (const a of [...L.hosted].sort((p, q) => p.s - q.s || q.rs - p.rs)) {
      // A branch at least half this tube's width takes a whole face (its edge shared with the next ring, for a smooth
      // crotch); a thinner one a face inset into it.
      const Rs = a.rs / RING_LIMIT, full = Rs >= FULL * R(a.s)
      const need = Math.max(0.6 * seg, (full ? 1.41 : 1.86) * Rs)
      const last = zones[zones.length - 1]
      if (last && Math.abs(last.s - a.s) < 1e-9) { last.L = Math.max(last.L, need); last.a.push(a) } else zones.push({ s: a.s, L: need, a: [a] })
    }
    if (!L.closed && zones.length) {
      const need = Math.max(...zones.map(z => z.L))
      if (x1 - x0 < need) {
        const mid = (x0 + x1) / 2, half = Math.min(need / 2, path.total / 2)
        x0 = Math.max(0, Math.min(path.total - 2 * half, mid - half)); x1 = x0 + 2 * half
      }
    }
    let end = x1
    if (L.closed) {
      // Start a loop in its widest gap between branches.
      let gapAt = 0, gap = -1
      for (let i = 0; i < zones.length; i++) {
        const s0 = zones[i].s, s1 = i + 1 < zones.length ? zones[i + 1].s : zones[0].s + path.total
        if (s1 - s0 > gap) { gap = s1 - s0; gapAt = (s0 + s1) / 2 }
      }
      x0 = zones.length ? gapAt : 0
      end = x0 + path.total
      for (const z of zones) if (z.s < x0) z.s += path.total
      zones.sort((p, q) => p.s - q.s)
    } else {
      for (const z of zones) z.s = Math.min(Math.max(z.s, x0 + Math.min(z.L / 2, (end - x0) / 2)), end - Math.min(z.L / 2, (end - x0) / 2))
      // Branches moved onto the same spot (near this limb's own start or end) share one stretch.
      for (let i = zones.length - 1; i > 0; i--) if (zones[i].s - zones[i - 1].s < 1e-9) {
        zones[i - 1].L = Math.max(zones[i - 1].L, zones[i].L); zones[i - 1].a.push(...zones[i].a); zones.splice(i, 1)
      }
    }
    const xs: number[] = [x0]
    const push = (x: number) => { if (x > xs[xs.length - 1] + 1e-6 * seg) xs.push(x) }
    const fill = (a: number, b: number) => {
      push(a)
      const span = b - Math.max(a, xs[xs.length - 1])
      if (span <= 1e-6 * seg) return
      const from = xs[xs.length - 1], n = Math.max(1, Math.round(span / h((from + b) / 2)))
      for (let k = 1; k <= n; k++) push(from + (span * k) / n)
    }
    let prevHi = x0, prevS = -Infinity
    for (const z of zones) {
      const lo = z.s - z.L / 2, hi = z.s + z.L / 2
      if (lo > prevHi + 1e-6 * seg) fill(prevHi, lo)
      else if (prevS > -Infinity) push((prevS + z.s) / 2)
      prevHi = Math.max(hi, xs[xs.length - 1]); prevS = z.s
    }
    if (prevHi < end - 1e-6 * seg) fill(prevHi, end)
    else push(end)
    if (L.closed && xs.length > 1) xs.pop() // the loop's last station is its first
    if (L.closed && xs.length < 3) { const n = 3; xs.length = 0; for (let k = 0; k < n; k++) xs.push(x0 + (path.total * k) / n) }
    const w = (x: number) => Math.max(0.5 * seg, Math.min(6 * seg, R(x)))
    const st: Station[] = xs.map(x => ({ x, c: path.at(x), t: path.tangent(x, w(x)), rho: path.radius(x), R: R(x), r: [0, 0, 0], phi: 0 }))
    // Rotation-minimising frames, by double reflection.
    st[0].r = perp(st[0].t)
    for (let i = 0; i + 1 < st.length; i++) {
      const v1 = sub(st[i + 1].c, st[i].c), c1 = dot(v1, v1)
      let rL = st[i].r, tL = st[i].t
      if (c1 > 1e-18) { rL = addS(rL, v1, -2 * dot(v1, rL) / c1); tL = addS(tL, v1, -2 * dot(v1, tL) / c1) }
      const v2 = sub(st[i + 1].t, tL), c2 = dot(v2, v2)
      const rn = c2 > 1e-18 ? addS(rL, v2, -2 * dot(v2, rL) / c2) : rL
      st[i + 1].r = unit(addS(rn, st[i + 1].t, -dot(rn, st[i + 1].t)))
    }
    const azimuth = (i: number, d: V3) => Math.atan2(dot(d, cross(st[i].t, st[i].r)), dot(d, st[i].r))
    const intervalOf = (s: number) => { let k = 0; while (k + 2 < st.length && st[k + 1].x <= s) k++; return k }
    // Phase keys: the first ring meets the face cut for it; each branch's interval turns a face to it.
    const keys: { i: number; phi: number; hard: boolean }[] = []
    if (L.start && limbs[L.start.host].done === 2 && L.start.inner) {
      const O = L.start.inner.map(P3)
      let sx = 0, sy = 0
      O.forEach((p, k) => { const a = azimuth(0, sub(p, st[0].c)) - k * QUARTER; sx += Math.cos(a); sy += Math.sin(a) })
      keys.push({ i: 0, phi: Math.atan2(sy, sx), hard: true })
    }
    for (const z of zones) {
      const k = intervalOf(z.s)
      const phi = azimuth(k, z.a[0].dir) - QUARTER / 2
      keys.push({ i: k, phi, hard: false }, { i: k + 1, phi, hard: false })
    }
    keys.sort((p, q) => p.i - q.i || Number(q.hard) - Number(p.hard))
    const MAX_TWIST = 0.12
    for (let k = 1; k < keys.length; k++) {
      const prev = keys[k - 1], key = keys[k]
      let phi = prev.phi + wrap((key.phi - prev.phi) * 4) / 4
      const room = MAX_TWIST * Math.max(0, key.i - prev.i)
      if (!key.hard) phi = Math.min(prev.phi + room, Math.max(prev.phi - room, phi))
      key.phi = phi
    }
    for (let i = 0; i < st.length; i++) {
      if (!keys.length) break
      let k = 0
      while (k + 1 < keys.length && keys[k + 1].i <= i) k++
      const a = keys[k], b = keys[k + 1]
      st[i].phi = !b || i <= a.i ? (i < a.i ? keys[0].phi : a.phi) : a.phi + (b.phi - a.phi) * (i - a.i) / Math.max(1, b.i - a.i)
    }
    L.stations = st
    L.rings = st.map(s => {
      const b2 = cross(s.t, s.r)
      return [0, 1, 2, 3].map(k => {
        const a = s.phi + k * QUARTER
        return addPoint(addS(addS(s.c, s.r, s.R * Math.cos(a)), b2, s.R * Math.sin(a)))
      })
    })
    // Cut a face for each branch: the one looking most straight at it, a smaller face inset into it.
    const takenAt = new Map<number, Set<number>>()
    for (const z of zones) {
      if (st.length < 2) break // no face to cut: its branches cap beside it
      const k = intervalOf(z.s), k1 = (k + 1) % st.length
      const taken = takenAt.get(k) ?? new Set<number>()
      takenAt.set(k, taken)
      for (const a of z.a) {
        const phi = (st[k].phi + st[k1].phi) / 2
        const psi = Math.atan2(dot(a.dir, cross(st[k].t, st[k].r)), dot(a.dir, st[k].r))
        const order = [0, 1, 2, 3].sort((p, q) => Math.abs(wrap(psi - phi - (p + 0.5) * QUARTER)) - Math.abs(wrap(psi - phi - (q + 0.5) * QUARTER)))
        const m = order.find(o => !taken.has(o))
        if (m === undefined) { continue }
        if (m !== order[0]) stats.beside++
        taken.add(m)
        const A = L.rings[k][m], B = L.rings[k][(m + 1) & 3], C = L.rings[k1][(m + 1) & 3], D = L.rings[k1][m]
        const PA = P3(A), PB = P3(B), PC = P3(C), PD = P3(D)
        const Rf = (st[k].R + st[k1].R) / 2, Rs = a.rs / RING_LIMIT
        const along = Math.max(1e-9, k1 === 0 ? st[0].x + path.total - st[k].x : st[k1].x - st[k].x)
        // Two bridges that each end on the other's end stretch would share a band through whole faces: inset instead.
        const mutual = (k === 0 && L.start?.host === a.limb) || (k1 === st.length - 1 && L.end?.host === a.limb)
        if (Rs >= FULL * Rf && !mutual) {
          L.cut.set(k * 4 + m, [A, B, C, D])
          a.inner = [A, B, C, D]
          stats.branches++
          continue
        }
        const hu = Math.min(0.3, Rs / (2 * Rf)), hw = Math.min(0.3, 0.707 * Rs / along)
        const frac = ((wrap(psi - phi - m * QUARTER) + 2 * Math.PI) % (2 * Math.PI)) / QUARTER
        const uc = Math.min(0.85 - hu, Math.max(0.15 + hu, frac))
        const wc = Math.min(0.85 - hw, Math.max(0.15 + hw, k1 === 0 ? 0.5 : (z.s - st[k].x) / along))
        const bil = (u: number, v: number): V3 => {
          const p0 = addS(PA, sub(PB, PA), u), p1 = addS(PD, sub(PC, PD), u)
          return addS(p0, sub(p1, p0), v)
        }
        const inner = [bil(uc - hu, wc - hw), bil(uc + hu, wc - hw), bil(uc + hu, wc + hw), bil(uc - hu, wc + hw)].map(addPoint)
        L.cut.set(k * 4 + m, [A, B, C, D, ...inner])
        a.inner = inner
        stats.branches++
      }
    }
    L.done = 2
  }
  for (let id = 0; id < limbs.length; id++) finish(id)

  // The quads.
  const quads: number[] = []
  let owner = -1, part = ''
  const quad = (a: number, b: number, c: number, d: number) => { quads.push(a, b, c, d); if (trace) { trace.limb.push(owner); trace.part.push(part) } }
  // A band of four quads from ring a to ring b (b ahead), with b's corners turned to meet a's best.
  const band = (a: number[], b: number[]) => {
    let shift = 0, best = Infinity
    for (let q = 0; q < 4; q++) {
      let d = 0
      for (let k = 0; k < 4; k++) { const u = sub(P3(a[k]), P3(b[(k + q) & 3])); d += dot(u, u) }
      if (d < best - 1e-12) { best = d; shift = q }
    }
    for (let k = 0; k < 4; k++) quad(a[k], a[(k + 1) & 3], b[(k + 1 + shift) & 3], b[(k + shift) & 3])
  }
  const cap = (ring: number[], s: Station, forward: boolean) => {
    const b2 = cross(s.t, s.r), out = forward ? 0.45 : -0.45
    const c = addS(s.c, s.t, out * s.R)
    const inner = [0, 1, 2, 3].map(k => {
      const a = s.phi + k * QUARTER
      return addPoint(addS(addS(c, s.r, 0.55 * s.R * Math.cos(a)), b2, 0.55 * s.R * Math.sin(a)))
    })
    if (forward) { band(ring, inner); quad(inner[0], inner[1], inner[2], inner[3]) } else { band(inner, ring); quad(inner[3], inner[2], inner[1], inner[0]) }
  }
  for (const [id, L] of limbs.entries()) {
    if (L.dropped || !L.rings.length) continue
    stats.limbs++
    owner = id; part = 'tube'
    const n = L.rings.length, last = L.closed ? n : n - 1
    for (let i = 0; i < last; i++) {
      const j = (i + 1) % n
      // A loop closes onto its first ring, turned to match. It starts in its widest gap, so no branch leaves there.
      if (L.closed && j === 0) { part = 'close'; band(L.rings[i], L.rings[0]); part = 'tube'; continue }
      for (let k = 0; k < 4; k++) {
        const cut = L.cut.get(i * 4 + k)
        if (cut?.length === 4) continue // the whole face is a branch's opening
        if (cut) {
          const [A, B, C, D, IA, IB, IC, ID] = cut
          part = 'border'
          quad(A, B, IB, IA); quad(B, C, IC, IB); quad(C, D, ID, IC); quad(D, A, IA, ID)
          part = 'tube'
        } else quad(L.rings[i][k], L.rings[i][(k + 1) & 3], L.rings[j][(k + 1) & 3], L.rings[j][k])
      }
    }
    const first = L.rings[0], end = L.rings[n - 1]
    if (!L.closed) {
      part = 'start'
      if (L.start?.inner) band(L.start.inner, first)
      else { if (L.start) stats.loose++; cap(first, L.stations[0], false) }
      part = 'end'
      if (L.end?.inner) band(end, [L.end.inner[0], L.end.inner[3], L.end.inner[2], L.end.inner[1]])
      else { if (L.end) stats.loose++; cap(end, L.stations[n - 1], true) }
    }
  }
  if (trace) trace.limbs = limbs.map(L => ({ closed: L.closed, start: L.start ? L.start.host : -1, end: L.end ? L.end.host : -1, verts: L.verts.length, at: L.verts.map(v => [X[v], Y[v], Z[v]]) }))
  return { net: { positions: Float64Array.from(positions), quads: Uint32Array.from(quads) }, stats }
}

// One step of Catmull–Clark subdivision of a closed all-quad net: every quad becomes four.
export function subdivide(net: QuadNet): QuadNet {
  const P = net.positions, Q = net.quads
  const V = P.length / 3, F = Q.length / 4
  const edgeOf = new Map<number, number>()
  const fe = new Uint32Array(F * 4)
  const e0: number[] = [], e1: number[] = [], f0: number[] = [], f1: number[] = []
  for (let f = 0; f < F; f++) for (let k = 0; k < 4; k++) {
    const a = Q[f * 4 + k], b = Q[f * 4 + ((k + 1) & 3)]
    const key = a < b ? a * V + b : b * V + a
    let e = edgeOf.get(key)
    if (e === undefined) { e = e0.length; edgeOf.set(key, e); e0.push(a); e1.push(b); f0.push(f); f1.push(-1) } else f1[e] = f
    fe[f * 4 + k] = e
  }
  const E = e0.length, FP = V + E
  const out = new Float64Array((V + E + F) * 3)
  for (let f = 0; f < F; f++) for (let a = 0; a < 3; a++) {
    out[(FP + f) * 3 + a] = (P[Q[f * 4] * 3 + a] + P[Q[f * 4 + 1] * 3 + a] + P[Q[f * 4 + 2] * 3 + a] + P[Q[f * 4 + 3] * 3 + a]) / 4
  }
  for (let e = 0; e < E; e++) for (let a = 0; a < 3; a++) {
    const mid = P[e0[e] * 3 + a] + P[e1[e] * 3 + a]
    out[(V + e) * 3 + a] = f1[e] < 0 ? mid / 2 : (mid + out[(FP + f0[e]) * 3 + a] + out[(FP + f1[e]) * 3 + a]) / 4
  }
  const nf = new Uint32Array(V), ne = new Uint32Array(V), sf = new Float64Array(V * 3), se = new Float64Array(V * 3)
  for (let f = 0; f < F; f++) for (let k = 0; k < 4; k++) {
    const v = Q[f * 4 + k]
    nf[v]++
    for (let a = 0; a < 3; a++) sf[v * 3 + a] += out[(FP + f) * 3 + a]
  }
  for (let e = 0; e < E; e++) for (const v of [e0[e], e1[e]]) {
    ne[v]++
    for (let a = 0; a < 3; a++) se[v * 3 + a] += (P[e0[e] * 3 + a] + P[e1[e] * 3 + a]) / 2
  }
  for (let v = 0; v < V; v++) {
    const n = ne[v]
    for (let a = 0; a < 3; a++) {
      out[v * 3 + a] = n < 3 ? P[v * 3 + a] : (sf[v * 3 + a] / nf[v] + 2 * se[v * 3 + a] / n + (n - 3) * P[v * 3 + a]) / n
    }
  }
  const quads = new Uint32Array(F * 16)
  for (let f = 0; f < F; f++) for (let k = 0; k < 4; k++) {
    const o = (f * 4 + k) * 4
    quads[o] = Q[f * 4 + k]; quads[o + 1] = V + fe[f * 4 + k]; quads[o + 2] = FP + f; quads[o + 3] = V + fe[f * 4 + ((k + 3) & 3)]
  }
  return { positions: out, quads }
}

// Each corner of an all-quad net moved to where the smooth surface passes it: (n²P + 4·Σedge + Σdiagonal) / n(n+5).
export function limitPositions(net: QuadNet): Float64Array {
  const P = net.positions, Q = net.quads, V = P.length / 3
  const n = new Uint32Array(V), sum = new Float64Array(V * 3)
  for (let f = 0; f < Q.length; f += 4) for (let k = 0; k < 4; k++) {
    const v = Q[f + k], b = Q[f + ((k + 1) & 3)], c = Q[f + ((k + 2) & 3)], d = Q[f + ((k + 3) & 3)]
    n[v]++
    // Each edge neighbour is met by two faces: 2 each, so 4 in all; the diagonal once.
    for (let a = 0; a < 3; a++) sum[v * 3 + a] += 2 * (P[b * 3 + a] + P[d * 3 + a]) + P[c * 3 + a]
  }
  const out = new Float64Array(V * 3)
  for (let v = 0; v < V; v++) for (let a = 0; a < 3; a++) {
    out[v * 3 + a] = n[v] ? (n[v] * n[v] * P[v * 3 + a] + sum[v * 3 + a]) / (n[v] * (n[v] + 5)) : P[v * 3 + a]
  }
  return out
}

// Two triangles a quad, split along its shorter diagonal.
export function triangulate(quads: Uint32Array, positions: ArrayLike<number>): MeshData {
  const indices = new Uint32Array((quads.length / 4) * 6)
  const d2 = (i: number, j: number) => (positions[i * 3] - positions[j * 3]) ** 2 + (positions[i * 3 + 1] - positions[j * 3 + 1]) ** 2 + (positions[i * 3 + 2] - positions[j * 3 + 2]) ** 2
  for (let f = 0, o = 0; f < quads.length; f += 4) {
    const a = quads[f], b = quads[f + 1], c = quads[f + 2], d = quads[f + 3]
    if (d2(a, c) <= d2(b, d)) { indices.set([a, b, c, a, c, d], o) } else { indices.set([a, b, d, b, c, d], o) }
    o += 6
  }
  return { positions: Float32Array.from(positions), indices }
}

export type SubdSkin = { net: QuadNet; mesh: MeshData; stats: PipeStats }

// The printable skin: the net subdivided `levels` times, each corner on the smooth surface.
export function subdSkin(segs: Float64Array, levels = 2): SubdSkin {
  const { net, stats } = pipeNet(segs)
  let q = net
  for (let l = 0; l < levels; l++) q = subdivide(q)
  return { net, mesh: triangulate(q.quads, limitPositions(q)), stats }
}
