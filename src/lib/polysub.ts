// One Catmull–Clark step for a net of faces of any number of sides (3 or more), with open rims, as a SubD's first
// level: every face becomes as many quads as it has corners, so what follows (subdivide, limitPositions, the STEP
// writer) works on quads alone. A net of quads comes out exactly as subdivide makes it.
import type { QuadNet } from './subd'

// creases: sharp edges (pairs of point indices), as a flat cap's rim.
// The crease edges at each point: how many, and the sum of the points across them.
export function creaseNeighbours(V: number, P: ArrayLike<number>, creases?: ArrayLike<number>) {
  const n = new Uint32Array(V), sum = new Float64Array(V * 3)
  if (creases) for (let c = 0; c + 1 < creases.length; c += 2) for (const [v, w] of [[creases[c], creases[c + 1]], [creases[c + 1], creases[c]]]) {
    n[v]++
    for (let a = 0; a < 3; a++) sum[v * 3 + a] += P[w * 3 + a]
  }
  return { n, sum }
}

export type PolyNet = { positions: Float64Array; faces: number[][]; open?: boolean; creases?: number[] }

export function polySubdivide(net: PolyNet): QuadNet {
  const P = net.positions, F = net.faces, V = P.length / 3
  // Edges, each with its one or two faces.
  const edgeOf = new Map<number, number>()
  const e0: number[] = [], e1: number[] = [], f0: number[] = [], f1: number[] = []
  const fe: number[][] = F.map(() => [])
  F.forEach((face, f) => {
    for (let k = 0; k < face.length; k++) {
      const a = face[k], b = face[(k + 1) % face.length], key = a < b ? a * V + b : b * V + a
      let e = edgeOf.get(key)
      if (e === undefined) { e = e0.length; edgeOf.set(key, e); e0.push(a); e1.push(b); f0.push(f); f1.push(-1) } else f1[e] = f
      fe[f].push(e)
    }
  })
  const E = e0.length, FP = V + E
  const out = new Float64Array((V + E + F.length) * 3)
  // Face points: each face's centroid.
  F.forEach((face, f) => {
    for (let a = 0; a < 3; a++) { let s = 0; for (const v of face) s += P[v * 3 + a]; out[(FP + f) * 3 + a] = s / face.length }
  })
  // Edge points: the mean of the edge's ends and its two faces' points; a rim edge's midpoint.
  const sharp = new Uint8Array(E)
  if (net.creases) for (let c = 0; c + 1 < net.creases.length; c += 2) {
    const a = net.creases[c], b = net.creases[c + 1], e = edgeOf.get(a < b ? a * V + b : b * V + a)
    if (e !== undefined) sharp[e] = 1
  }
  for (let e = 0; e < E; e++) for (let a = 0; a < 3; a++) {
    const mid = P[e0[e] * 3 + a] + P[e1[e] * 3 + a]
    out[(V + e) * 3 + a] = f1[e] < 0 || sharp[e] ? mid / 2 : (mid + out[(FP + f0[e]) * 3 + a] + out[(FP + f1[e]) * 3 + a]) / 4
  }
  // Vertex points. Inside: (Q + 2R + (n − 3)S) / n, Q the mean of its faces' points, R of its edges' midpoints, n its
  // valence (fewer than 3 edges: it stays). On an open rim, a cubic B-spline of its own: (N1 + 6S + N2) / 8 over its two
  // rim neighbours; a point where rims meet stays put. As subdivide does.
  const faceSum = new Float64Array(V * 3), faceN = new Uint32Array(V)
  const edgeSum = new Float64Array(V * 3), edgeN = new Uint32Array(V)
  const rimSum = new Float64Array(V * 3), rimN = new Uint32Array(V)
  F.forEach((face, f) => { for (const v of face) { faceN[v]++; for (let a = 0; a < 3; a++) faceSum[v * 3 + a] += out[(FP + f) * 3 + a] } })
  for (let e = 0; e < E; e++) for (const [v, w] of [[e0[e], e1[e]], [e1[e], e0[e]]]) {
    edgeN[v]++
    for (let a = 0; a < 3; a++) edgeSum[v * 3 + a] += (P[v * 3 + a] + P[w * 3 + a]) / 2
    if (f1[e] < 0) { rimN[v]++; for (let a = 0; a < 3; a++) rimSum[v * 3 + a] += P[w * 3 + a] }
  }
  for (let v = 0; v < V; v++) for (let a = 0; a < 3; a++) {
    const S = P[v * 3 + a], n = edgeN[v]
    out[v * 3 + a] = n < 3 || !faceN[v] ? S : (faceSum[v * 3 + a] / faceN[v] + (2 * edgeSum[v * 3 + a]) / n + (n - 3) * S) / n
    if (rimN[v]) out[v * 3 + a] = rimN[v] === 2 ? (rimSum[v * 3 + a] + 6 * S) / 8 : S
  }
  // On a crease, as on a rim.
  let creases: Uint32Array | undefined
  if (net.creases?.length) {
    const c = creaseNeighbours(V, P, net.creases)
    for (let v = 0; v < V; v++) if (c.n[v] >= 2) for (let a = 0; a < 3; a++) out[v * 3 + a] = c.n[v] === 2 ? (c.sum[v * 3 + a] + 6 * P[v * 3 + a]) / 8 : P[v * 3 + a]
    const next: number[] = []
    for (let e = 0; e < E; e++) if (sharp[e]) next.push(e0[e], V + e, V + e, e1[e])
    creases = Uint32Array.from(next)
  }
  // A quad for each corner of each face: the corner, its next edge's point, the face point, its last edge's point.
  const quads: number[] = []
  F.forEach((face, f) => {
    const n = face.length
    for (let k = 0; k < n; k++) quads.push(face[k], V + fe[f][k], FP + f, V + fe[f][(k + n - 1) % n])
  })
  return { positions: out, quads: Uint32Array.from(quads), ...(net.open ? { open: true } : {}), ...(creases ? { creases } : {}) }
}
