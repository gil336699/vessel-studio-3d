// Smoothing for the view and the exports (the contest QA's refine.ts, made safe to print): smooth centre lines, and a
// smooth taper in which side branches start at their own width. Both follow veins as paths: from a root, each vein
// runs on through its forks along the straightest branch of a like width, as a trunk runs on through its forks, and
// every other branch starts a path of its own.

// Each point's through child: the kept child that carries its vein on, or -1. At a fork, the straightest child within
// 46° of the vein coming in whose width is at least half the vein's, or else the widest child. A root starts a path for
// each of its children, so it has none.
export function throughChildren(x: ArrayLike<number>, y: ArrayLike<number>, z: ArrayLike<number>, parent: ArrayLike<number>, n: number,
  keep: Uint8Array | null, widths: ArrayLike<number>, isRoot: (v: number) => boolean): Int32Array {
  const through = new Int32Array(n).fill(-1), best = new Float64Array(n).fill(-Infinity), widest = new Float64Array(n).fill(-1)
  const fallback = new Int32Array(n).fill(-1)
  for (let c = 0; c < n; c++) {
    const v = parent[c]
    if (v < 0 || (keep && (!keep[c] || !keep[v])) || isRoot(c)) continue
    if (widths[c] > widest[v]) { widest[v] = widths[c]; fallback[v] = c }
    const p = parent[v]
    if (isRoot(v) || p < 0) continue
    const ax = x[v] - x[p], ay = y[v] - y[p], az = z[v] - z[p], bx = x[c] - x[v], by = y[c] - y[v], bz = z[c] - z[v]
    const cos = (ax * bx + ay * by + az * bz) / (Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz) || 1)
    if (cos > 0.7 && widths[c] >= 0.5 * widths[v] && cos > best[v]) { best[v] = cos; through[v] = c }
  }
  for (let v = 0; v < n; v++) if (through[v] < 0 && !isRoot(v) && parent[v] >= 0) through[v] = fallback[v]
  return through
}

// Smooth centre lines: each point that runs on along its path moves part way (lambda) toward the middle of its two
// neighbours there, a few times over. Tips, roots and points with a join stay put, so loops and the network's ends keep
// their places. A point moves at most `cap` from where it grew, which keeps it inside the model's wall by the edge
// clearance less the cap. With Min rise (`sin`, its sine), a move is made only if no grown segment at the point ends up
// climbing less than that, or less than it did. Returns new positions.
export function smoothLines(x: ArrayLike<number>, y: ArrayLike<number>, z: ArrayLike<number>, parent: ArrayLike<number>, n: number,
  keep: Uint8Array | null, through: Int32Array, still: Uint8Array, opts: { cap: number; sin: number; iterations?: number; lambda?: number }) {
  const X = Float64Array.from({ length: n }, (_, i) => x[i]), Y = Float64Array.from({ length: n }, (_, i) => y[i]), Z = Float64Array.from({ length: n }, (_, i) => z[i])
  const kids: number[][] = Array.from({ length: n }, () => [])
  for (let c = 0; c < n; c++) if (parent[c] >= 0 && (!keep || (keep[c] && keep[parent[c]]))) kids[parent[c]].push(c)
  const rise = (a: number, b: number) => { const dz = Z[b] - Z[a], d = Math.hypot(X[b] - X[a], Y[b] - Y[a], dz); return d > 0 ? dz / d : 1 }
  const it = opts.iterations ?? 4, lambda = opts.lambda ?? 0.45, cap2 = opts.cap * opts.cap
  for (let pass = 0; pass < it; pass++) {
    for (let v = 0; v < n; v++) {
      const p = parent[v], c = through[v]
      if (still[v] || p < 0 || c < 0 || (keep && !keep[v])) continue
      let nx = X[v] + lambda * ((X[p] + X[c]) / 2 - X[v]), ny = Y[v] + lambda * ((Y[p] + Y[c]) / 2 - Y[v]), nz = Z[v] + lambda * ((Z[p] + Z[c]) / 2 - Z[v])
      const dx = nx - x[v], dy = ny - y[v], dz = nz - z[v], d2 = dx * dx + dy * dy + dz * dz
      if (d2 > cap2) { const k = Math.sqrt(cap2 / d2); nx = x[v] + dx * k; ny = y[v] + dy * k; nz = z[v] + dz * k }
      if (opts.sin > 0) {
        const before = [rise(p, v), ...kids[v].map(k => rise(v, k))]
        const ox = X[v], oy = Y[v], oz = Z[v]
        X[v] = nx; Y[v] = ny; Z[v] = nz
        const after = [rise(p, v), ...kids[v].map(k => rise(v, k))]
        if (after.some((r, i) => r < Math.min(opts.sin, before[i]) - 1e-12)) { X[v] = ox; Y[v] = oy; Z[v] = oz }
        continue
      }
      X[v] = nx; Y[v] = ny; Z[v] = nz
    }
  }
  return { x: X, y: Y, z: Z }
}

// A smooth taper: along each path, the width at each point is the mean over `window` mm of path round it, so a vein
// narrows evenly instead of stepping down at each fork. A side branch starts at its own width rather than the width of
// the vein it leaves, so a fork is a clean Y, and a path keeps its widths at its two ends. At a root, the widest child
// carries the root's width on and the others start at their own. Returns each point's new
// width, and the radius each point's segment starts at, where that isn't its parent's.
export function taperWidths(x: ArrayLike<number>, y: ArrayLike<number>, z: ArrayLike<number>, parent: ArrayLike<number>, n: number,
  keep: Uint8Array | null, widths: ArrayLike<number>, through: Int32Array, isRoot: (v: number) => boolean, window: number) {
  const out = Float64Array.from({ length: n }, (_, i) => widths[i]), start = new Float64Array(n).fill(-1)
  const kids: number[][] = Array.from({ length: n }, () => [])
  for (let c = 0; c < n; c++) if (parent[c] >= 0 && (!keep || (keep[c] && keep[parent[c]]))) kids[parent[c]].push(c)
  const walk = (from: number, first: number, side: boolean) => {
    const path = [from, first]
    for (let v = first; through[v] >= 0;) { v = through[v]; path.push(v) }
    const m = path.length - 1, X = [0]
    for (let k = 1; k <= m; k++) { const a = path[k - 1], b = path[k]; X.push(X[k - 1] + Math.hypot(x[b] - x[a], y[b] - y[a], z[b] - z[a])) }
    // The width just after each point, joined up between points: a side branch starts at its own.
    const R = path.map((v, k) => (k === 0 && side ? widths[path[1]] : widths[v]))
    const avg = (at: number) => {
      const lo = Math.max(0, at - window / 2), hi = Math.min(X[m], at + window / 2)
      if (!(hi - lo > 1e-9)) return R[Math.max(0, X.findIndex(t => t >= at))]
      let sum = 0
      for (let k = 0; k < m; k++) { const a = Math.max(lo, X[k]), b = Math.min(hi, X[k + 1]); if (b > a) sum += ((b - a) * (R[k] + R[k + 1])) / 2 }
      return sum / (hi - lo)
    }
    for (let k = 1; k <= m; k++) out[path[k]] = k === m ? widths[path[m]] : avg(X[k])
    start[path[1]] = R[0] / 2
  }
  for (let v = 0; v < n; v++) {
    if (keep && !keep[v]) continue
    // A root's widest child carries its width on; any other starts at its own, as a side branch does.
    if (isRoot(v)) {
      let main = -1
      for (const c of kids[v]) if (main < 0 || widths[c] > widths[main]) main = c
      for (const c of kids[v]) walk(v, c, c !== main)
      continue
    }
    for (const c of kids[v]) if (c !== through[v]) walk(v, c, true)
  }
  return { widths: out, start }
}
