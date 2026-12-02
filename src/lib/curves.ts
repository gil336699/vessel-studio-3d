// Shaping the curve network after Smooth centre lines (lib/shape): Resample spaces each curve's points evenly, then Bevel
// cuts or rounds the corner at each point. Both work on the segments the view draws and MultiPipe takes in, welded where
// they meet exactly, as MultiPipe welds them, and split into curves: each runs from a node (three segments or more), an
// open end or a pinned point (a root or an entry point) to the next, and a curve also ends wherever the system, the kind
// of segment (grown, a join, a root) or the width changes. A curve's two ends never move, so the network stays joined
// as before, and each curve keeps its widths, read along its length.
//
// Neither makes a segment climb less steeply than the curve under it, so Min rise holds: a chord along a path that
// climbs at least s for every unit of its length climbs at least s for every unit of its own, which is shorter, and so
// does each piece of a circular arc tangent to two segments that climb at least s.

export type CurveShape = {
  // How far apart the points along each curve are, in mm, between the points Resample keeps (below); 0 leaves them
  // where they are.
  spacing: number
  // How far back from each corner the bevel starts on both sides, in mm, at most half of each segment there; 0 is none.
  bevel: number
  // The pieces round a right-angle corner: 1 cuts it straight (a chamfer), more round it (a fillet). A gentler corner
  // takes fewer, in proportion to the angle it turns, and at least one.
  segments: number
}

// What shaping made: curves between nodes and ends, points along them (their ends counted once), corners bevelled, the
// median segment length, the median spacing of the points Resample placed between those it keeps (0 when it's off),
// and the bevel size each corner had room for at the median (half the median segment it starts from; a larger Bevel
// size is held to it).
export type CurveStats = { curves: number; points: number; corners: number; spacing: number; between: number; bevelRoom: number }

// Segments as the view holds them (lib/view): [ax, ay, az, bx, by, bz, ra, rb] each, the first `grown` grown from a vein
// point's parent to it, and the last `roots` Tree mode's roots.
export type CurveSegs = { segs: Float64Array; system: Uint8Array; count: number; grown: number; roots: number }

type V3 = [number, number, number]
const GROWN = 0, OTHER = 1, ROOT = 2
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const addS = (a: V3, b: V3, s: number): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const median = (a: number[]) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] }

// Resample keeps a curve's corners sharper than this where they grew, so a bend stays where it was, sharp until Bevel
// rounds it, rather than cut across by the even points.
const CORNER = (35 * Math.PI) / 180

// Points every `h` along a stretch of curve, as many as its length rounds to (one at least), its two ends exactly where
// they were. pieces: each new segment's length is added to it.
function evenly(P: V3[], r: number[], h: number, pieces: number[] = []): { P: V3[]; r: number[] } {
  const m = P.length - 1, S = [0]
  for (let k = 1; k <= m; k++) S.push(S[k - 1] + len(sub(P[k], P[k - 1])))
  const L = S[m]
  if (!(L > 0)) return { P, r }
  const n = Math.max(1, Math.round(L / h))
  for (let j = 0; j < n; j++) pieces.push(L / n)
  const out: V3[] = [P[0]], rad = [r[0]]
  let k = 0
  for (let j = 1; j < n; j++) {
    const s = (L * j) / n
    while (k < m - 1 && S[k + 1] < s) k++
    const l = S[k + 1] - S[k], f = l > 0 ? Math.min(1, Math.max(0, (s - S[k]) / l)) : 0
    out.push(addS(P[k], sub(P[k + 1], P[k]), f)); rad.push(r[k] + (r[k + 1] - r[k]) * f)
  }
  out.push(P[m]); rad.push(r[m])
  return { P: out, r: rad }
}

// Resample: points every `h` between the points a curve keeps. It keeps its ends, the point next to each end, so it
// leaves its node or end along the segment it grew (moving that direction turned forks into folds where they crowd), and
// its corners sharper than CORNER. So a loop keeps three segments at least, and two curves between the same two nodes
// never fall onto one segment.
function resample(P: V3[], r: number[], h: number, pieces: number[]): { P: V3[]; r: number[] } {
  if (P.length <= 3) return { P, r }
  const stops = [1], cos = Math.cos(CORNER)
  for (let k = 2; k < P.length - 2; k++) {
    const a = sub(P[k], P[k - 1]), b = sub(P[k + 1], P[k])
    if (dot(a, b) < cos * len(a) * len(b)) stops.push(k)
  }
  stops.push(P.length - 2)
  const out: V3[] = [P[0]], rad = [r[0]]
  for (let j = 0; j + 1 < stops.length; j++) {
    const piece = evenly(P.slice(stops[j], stops[j + 1] + 1), r.slice(stops[j], stops[j + 1] + 1), h, pieces)
    // One point at a time: a stretch can hold more points than a call takes arguments.
    for (let k = 0; k + 1 < piece.P.length; k++) { out.push(piece.P[k]); rad.push(piece.r[k]) }
  }
  out.push(P[P.length - 2], P[P.length - 1]); rad.push(r[r.length - 2], r[r.length - 1])
  return { P: out, r: rad }
}

// The corner at each point inside a curve, cut back by `size` along both its segments (at most half of each, so two
// corners never overlap) and closed with a chamfer or a circular arc tangent to both. Returns the new points, and how
// many corners were bevelled.
function bevelCorners(P: V3[], r: number[], size: number, segments: number): { P: V3[]; r: number[]; corners: number } {
  const m = P.length - 1
  if (m < 2) return { P, r, corners: 0 }
  const out: V3[] = [P[0]], rad = [r[0]]
  let corners = 0, scale = 0
  for (let k = 1; k <= m; k++) scale = Math.max(scale, len(sub(P[k], P[k - 1])))
  // Two bevels that each take half the segment between them meet at its middle: one point, not two. So do two that
  // leave a sliver between them, as on smoothed curves, whose segments differ in length by a hair: points closer than
  // a micron for each millimetre of segment are one.
  // A curve's two ends stay exactly where they were, with their widths, as the next curve welds to them there.
  const push = (p: V3, q: number, end = false) => {
    const last = out[out.length - 1]
    if (len(sub(p, last)) <= 1e-3 * scale) {
      if (end) { out[out.length - 1] = p; rad[rad.length - 1] = q } else if (out.length > 1) rad[rad.length - 1] = (rad[rad.length - 1] + q) / 2
      return
    }
    out.push(p); rad.push(q)
  }
  for (let i = 1; i < m; i++) {
    const a = sub(P[i], P[i - 1]), b = sub(P[i + 1], P[i]), la = len(a), lb = len(b)
    const ua: V3 = [a[0] / la, a[1] / la, a[2] / la], ub: V3 = [b[0] / lb, b[1] / lb, b[2] / lb]
    const c = Math.min(1, Math.max(-1, dot(ua, ub))), turn = Math.acos(c)
    if (!(la > 0 && lb > 0) || !(turn > 1e-3)) { push(P[i], r[i]); continue }
    const d = Math.min(size, 0.5 * la, 0.5 * lb)
    const A = addS(P[i], ua, -d), B = addS(P[i], ub, d)
    const rA = r[i] + ((r[i - 1] - r[i]) * d) / la, rB = r[i] + ((r[i + 1] - r[i]) * d) / lb
    push(A, rA)
    // An arc of radius d / tan(turn / 2), from A along ua and curving toward ub. A hairpin's arc would be a point: cut.
    const k = turn > Math.PI - 1e-3 ? 1 : Math.max(1, Math.min(segments, Math.ceil((segments * turn) / (Math.PI / 2) - 1e-9)))
    if (k > 1) {
      const R = d / Math.tan(turn / 2), w = sub(ub, [ua[0] * c, ua[1] * c, ua[2] * c]), lw = len(w)
      const n: V3 = [w[0] / lw, w[1] / lw, w[2] / lw]
      for (let j = 1; j < k; j++) {
        const phi = (turn * j) / k
        push(addS(addS(A, ua, R * Math.sin(phi)), n, R * (1 - Math.cos(phi))), rA + ((rB - rA) * j) / k)
      }
    }
    push(B, rB)
    corners++
  }
  push(P[m], r[m], true)
  return { P: out, r: rad, corners }
}

// pinned: points that stay put, [x, y, z] each, matched exactly.
export function shapeCurves(input: CurveSegs, pinned: ArrayLike<number>, shape: CurveShape): CurveSegs & { stats: CurveStats } {
  const S = input.segs
  const ids = new Map<string, number>()
  const X: number[] = [], Y: number[] = [], Z: number[] = []
  const vert = (o: number) => {
    const k = `${S[o]},${S[o + 1]},${S[o + 2]}`
    let v = ids.get(k)
    if (v === undefined) { v = X.length; ids.set(k, v); X.push(S[o]); Y.push(S[o + 1]); Z.push(S[o + 2]) }
    return v
  }
  // The graph, as MultiPipe welds it: a segment with both ends at one point, or between two points already joined, is
  // left out.
  const ea: number[] = [], eb: number[] = [], ra: number[] = [], rb: number[] = [], sys: number[] = [], kind: number[] = []
  const pairs = new Set<string>()
  for (let i = 0; i < input.count; i++) {
    const o = i * 8, a = vert(o), b = vert(o + 3)
    if (a === b) continue
    const key = a < b ? `${a} ${b}` : `${b} ${a}`
    if (pairs.has(key)) continue
    pairs.add(key)
    ea.push(a); eb.push(b); ra.push(S[o + 6]); rb.push(S[o + 7]); sys.push(input.system[i])
    kind.push(i < input.grown ? GROWN : i >= input.count - input.roots ? ROOT : OTHER)
  }
  const V = X.length, E = ea.length
  const inc: number[][] = Array.from({ length: V }, () => [])
  for (let e = 0; e < E; e++) { inc[ea[e]].push(e); inc[eb[e]].push(e) }
  const other = (e: number, v: number) => (ea[e] === v ? eb[e] : ea[e])
  const radiusAt = (e: number, v: number) => (ea[e] === v ? ra[e] : rb[e])
  // Where curves end.
  const end = new Uint8Array(V)
  for (let v = 0; v < V; v++) {
    const l = inc[v]
    if (l.length !== 2) { end[v] = 1; continue }
    const p = radiusAt(l[0], v), q = radiusAt(l[1], v)
    if (sys[l[0]] !== sys[l[1]] || kind[l[0]] !== kind[l[1]] || Math.abs(p - q) > 1e-9 * Math.max(1, p, q)) end[v] = 1
  }
  for (let i = 0; i + 2 < pinned.length; i += 3) {
    const v = ids.get(`${pinned[i]},${pinned[i + 1]},${pinned[i + 2]}`)
    if (v !== undefined) end[v] = 1
  }
  // The curves: from each end along each of its segments to the next end; then rings with no end, each from a point of
  // its own, which stays put.
  type Curve = { v: number[]; r: number[]; sys: number; kind: number }
  const curves: Curve[] = [], used = new Uint8Array(E)
  const walk = (start: number, first: number) => {
    const vs = [start], rs = [radiusAt(first, start)]
    for (let v = start, e = first; ;) {
      used[e] = 1
      const w = other(e, v)
      vs.push(w); rs.push(radiusAt(e, w))
      if (end[w]) break
      e = inc[w][0] === e ? inc[w][1] : inc[w][0]
      v = w
    }
    curves.push({ v: vs, r: rs, sys: sys[first], kind: kind[first] })
  }
  for (let v = 0; v < V; v++) if (end[v]) for (const e of inc[v]) if (!used[e]) walk(v, e)
  for (let e = 0; e < E; e++) if (!used[e]) { end[ea[e]] = 1; walk(ea[e], e) }
  const spacing = shape.spacing > 0 ? shape.spacing : 0, bevel = shape.bevel > 0 ? shape.bevel : 0
  const segments = Math.max(1, Math.round(shape.segments))
  const out: number[][] = [[], [], []], outSys: number[][] = [[], [], []]
  const lengths: number[] = [], legs: number[] = [], pieces: number[] = []
  let corners = 0, inner = 0
  for (const c of curves) {
    let P: V3[] = c.v.map(v => [X[v], Y[v], Z[v]]), r = c.r
    if (spacing) ({ P, r } = resample(P, r, spacing, pieces))
    for (let k = 1; k < P.length; k++) legs.push(len(sub(P[k], P[k - 1])))
    if (bevel) { const b = bevelCorners(P, r, bevel, segments); P = b.P; r = b.r; corners += b.corners }
    // The ends exactly as they were, so the curves weld to each other and to the nodes again.
    const first = c.v[0], last = c.v[c.v.length - 1]
    P[0] = [X[first], Y[first], Z[first]]; P[P.length - 1] = [X[last], Y[last], Z[last]]
    inner += P.length - 2
    const list = out[c.kind], tag = outSys[c.kind]
    for (let k = 0; k + 1 < P.length; k++) {
      const a = P[k], b = P[k + 1]
      list.push(a[0], a[1], a[2], b[0], b[1], b[2], r[k], r[k + 1]); tag.push(c.sys)
      lengths.push(len(sub(b, a)))
    }
  }
  let fixedPoints = 0
  for (let v = 0; v < V; v++) if (end[v]) fixedPoints++
  const segs = Float64Array.from([...out[GROWN], ...out[OTHER], ...out[ROOT]])
  const system = Uint8Array.from([...outSys[GROWN], ...outSys[OTHER], ...outSys[ROOT]])
  return {
    segs, system, count: system.length, grown: outSys[GROWN].length, roots: outSys[ROOT].length,
    stats: { curves: curves.length, points: fixedPoints + inner, corners, spacing: median(lengths), between: median(pieces), bevelRoom: 0.5 * median(legs) },
  }
}
