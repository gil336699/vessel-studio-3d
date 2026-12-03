// Curves prepared for MultiPipe (Forks: Rhino, Curves: Spline). MultiPipe puts a ring at every point of a curve and
// turns it with the bend there, so grown veins, with a point every segment, make lumpy tubes. Here each vein, between
// its forks, tips and kinks, becomes a cubic spline through every one of its points (centripetal Catmull–Rom, which
// never loops or overshoots, so the vein stays where it grew), and then points along that spline about `spacing` tube
// radii apart (2.4 is a quarter of a 4-point ring's way round, so the faces come out square), and closer wherever it
// turns more than `turn` degrees. Each new point's width is the grown points' widths along the vein. Forks, tips and
// kinks (where a vein bends sharper than MultiPipe's KinkAngle) stay where they are, with their widths.
// segs: [ax, ay, az, bx, by, bz, ra, rb] each, as MultiPipe takes them; the same comes out.
type V3 = [number, number, number]
export type SplineFit = { spacing: number; turn: number; kink: number }
export const SPLINE_FIT: SplineFit = { spacing: 2.4, turn: 15, kink: 0.6 }

const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const lerp = (a: V3, b: V3, ta: number, tb: number, u: number): V3 => {
  const f = (u - ta) / (tb - ta)
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
}
// The angle (rad) a path turns through at b, from a to c.
const turning = (a: V3, b: V3, c: V3) => {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]]
  const nu = Math.hypot(u[0], u[1], u[2]), nv = Math.hypot(v[0], v[1], v[2])
  if (nu < 1e-12 || nv < 1e-12) return 0
  return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (nu * nv))))
}
// A point on the centripetal Catmull–Rom span from p1 to p2 (Barry and Goldman's pyramid), t from 0 to 1.
function catmullRom(p0: V3, p1: V3, p2: V3, p3: V3, t: number): V3 {
  const knot = (ti: number, a: V3, b: V3) => ti + Math.sqrt(Math.max(1e-12, dist(a, b)))
  const t0 = 0, t1 = knot(t0, p0, p1), t2 = knot(t1, p1, p2), t3 = knot(t2, p2, p3), u = t1 + (t2 - t1) * t
  const a1 = lerp(p0, p1, t0, t1, u), a2 = lerp(p1, p2, t1, t2, u), a3 = lerp(p2, p3, t2, t3, u)
  return lerp(lerp(a1, a2, t0, t2, u), lerp(a2, a3, t1, t3, u), t1, t2, u)
}

export function splineCurves(segs: Float64Array, fit: SplineFit = SPLINE_FIT): Float64Array {
  // The graph, welded as MultiPipe welds it; each point's width the largest of its segments' there.
  const ids = new Map<string, number>(), X: V3[] = [], R: number[] = [], nb: number[][] = []
  const id = (p: V3, r: number) => {
    const key = p.map(v => v.toFixed(6)).join()
    let v = ids.get(key)
    if (v === undefined) { v = X.length; ids.set(key, v); X.push(p); R.push(r); nb.push([]) } else R[v] = Math.max(R[v], r)
    return v
  }
  const out: number[] = []
  for (let s = 0; s + 7 < segs.length; s += 8) {
    const a = id([segs[s], segs[s + 1], segs[s + 2]], segs[s + 6]), b = id([segs[s + 3], segs[s + 4], segs[s + 5]], segs[s + 7])
    if (a !== b && !nb[a].includes(b)) { nb[a].push(b); nb[b].push(a) }
  }
  const anchor = (v: number) => nb[v].length !== 2 || turning(X[nb[v][0]], X[v], X[nb[v][1]]) > fit.kink
  // Runs: from an anchor along a vein to the next anchor; a loop with none starts anywhere.
  const runs: number[][] = [], walked = new Set<string>()
  const walk = (v: number, w: number) => {
    if (walked.has(`${v}>${w}`)) return
    const run = [v, w]
    while (!anchor(run[run.length - 1]) && run[run.length - 1] !== v) {
      const u = run[run.length - 1], prev = run[run.length - 2]
      run.push(nb[u][0] === prev ? nb[u][1] : nb[u][0])
    }
    for (let k = 0; k + 1 < run.length; k++) { walked.add(`${run[k]}>${run[k + 1]}`); walked.add(`${run[k + 1]}>${run[k]}`) }
    runs.push(run)
  }
  for (let v = 0; v < X.length; v++) if (anchor(v)) for (const w of nb[v]) walk(v, w)
  for (let v = 0; v < X.length; v++) for (const w of nb[v]) if (!walked.has(`${v}>${w}`)) walk(v, w)
  const push = (a: V3, ra: number, b: V3, rb: number) => out.push(a[0], a[1], a[2], b[0], b[1], b[2], ra, rb)
  const SAMPLES = 24, turnCap = (fit.turn * Math.PI) / 180
  for (const run of runs) {
    const m = run.length - 1
    if (m < 2) { push(X[run[0]], R[run[0]], X[run[1]], R[run[1]]); continue }
    // The spline, densely: past each end, a point carried on the curve's own bend (the parabola through its last three
    // points), so the end pieces bend as the rest does. A closed loop wraps round.
    const closed = run[0] === run[m]
    const past = (a: V3, b: V3, c: V3): V3 => [3 * a[0] - 3 * b[0] + c[0], 3 * a[1] - 3 * b[1] + c[1], 3 * a[2] - 3 * b[2] + c[2]]
    const at = (k: number): V3 => {
      if (closed) return X[run[((k % m) + m) % m]]
      if (k < 0) return past(X[run[0]], X[run[1]], X[run[2]])
      if (k > m) return past(X[run[m]], X[run[m - 1]], X[run[m - 2]])
      return X[run[k]]
    }
    const P: V3[] = [], W: number[] = []
    for (let k = 0; k < m; k++) for (let j = 0; j < SAMPLES; j++) {
      const t = j / SAMPLES
      P.push(j === 0 ? X[run[k]] : catmullRom(at(k - 1), at(k), at(k + 1), at(k + 2), t))
      W.push(R[run[k]] + (R[run[k + 1]] - R[run[k]]) * t)
    }
    P.push(X[run[m]]); W.push(R[run[m]])
    const S = [0]
    for (let i = 1; i < P.length; i++) S.push(S[i - 1] + dist(P[i - 1], P[i]))
    // Points along it: the next when the length since the last reaches spacing × the width there, or the spline has
    // turned turn degrees since the last (but not closer than a fifth of the spacing); the last one dropped if it would
    // sit closer to the end than half the spacing and the piece left would still turn less than turn degrees.
    const keep = [0]
    let turned = 0
    for (let i = 1; i + 1 < P.length; i++) {
      turned += turning(P[i - 1], P[i], P[i + 1])
      const since = S[i] - S[keep[keep.length - 1]], want = fit.spacing * W[i]
      if (since >= want || (turned >= turnCap && since >= 0.2 * want)) { keep.push(i); turned = 0 }
    }
    if (keep.length > 1 && S[P.length - 1] - S[keep[keep.length - 1]] < 0.5 * fit.spacing * W[P.length - 1]) {
      let left = 0
      for (let i = keep[keep.length - 2] + 1; i + 1 < P.length; i++) left += turning(P[i - 1], P[i], P[i + 1])
      if (left < turnCap) keep.pop()
    }
    keep.push(P.length - 1)
    for (let q = 0; q + 1 < keep.length; q++) push(P[keep[q]], W[keep[q]], P[keep[q + 1]], W[keep[q + 1]])
  }
  return Float64Array.from(out)
}
