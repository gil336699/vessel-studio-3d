// For tests: small closed shapes that are hard on the remesh engine's search for the nearest triangle (from Remesh
// Studio). On grids, points are as near to one triangle as to another; needles are triangles so thin that their own
// plane is mostly rounding. Made with + − × ÷ and √ only, which every processor rounds the same way (Math.sin and Math.cos
// differ between Apple and Intel chips), so one set of fingerprints holds everywhere.
export type Shape = { positions: Float64Array; indices: Uint32Array }
export type BitCase = Shape & { sharp: number; aim: number; lock: Uint8Array; cad: Int32Array | null }

const rng = (seed: number) => { let s = seed | 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296 } }
const steps = (n: number, w: number) => Array.from({ length: n + 1 }, (_, i) => (w * i) / n - w / 2)

// A ball made from an octahedron, each face split into k² triangles.
export function ball(r: number, k: number): Shape {
  const V = [[1, 0], [0, 1], [-1, 0], [0, -1]], P: number[] = [], I: number[] = [], at = new Map<string, number>()
  const point = (x: number, y: number, z: number) => {
    const key = `${x},${y},${z}`, had = at.get(key)
    if (had !== undefined) return had
    const l = r / Math.sqrt(x * x + y * y + z * z), i = P.length / 3
    P.push(x * l, y * l, z * l); at.set(key, i)
    return i
  }
  for (const s of [1, -1]) for (let q = 0; q < 4; q++) {
    const a = V[q], b = V[(q + 1) % 4]
    const p = (i: number, j: number) => point(a[0] * i + b[0] * j, a[1] * i + b[1] * j, s * (k - i - j))
    const tri = (u: number, v: number, w: number) => { if (s > 0) I.push(u, v, w); else I.push(u, w, v) }
    for (let i = 0; i < k; i++) for (let j = 0; i + j < k; j++) {
      tri(p(i, j), p(i + 1, j), p(i, j + 1))
      if (i + j < k - 1) tri(p(i + 1, j), p(i + 1, j + 1), p(i, j + 1))
    }
  }
  return { positions: Float64Array.from(P), indices: Uint32Array.from(I) }
}

// A closed slab of n by m squares, w by d and t thick, bent into a saddle.
export function slab(n: number, m: number, w: number, d: number, t: number, bend = 0): Shape {
  const xs = steps(n, w), ys = steps(m, d), P: number[] = [], I: number[] = [], at = (s: number, i: number, j: number) => (s * (m + 1) + j) * (n + 1) + i
  for (const s of [0, 1]) for (const y of ys) for (const x of xs) P.push(x, y, (bend * (x * x - y * y)) / 1000 + s * t)
  const quad = (a: number, b: number, c: number, e: number) => I.push(a, b, c, a, c, e)
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    quad(at(1, i, j), at(1, i + 1, j), at(1, i + 1, j + 1), at(1, i, j + 1))
    quad(at(0, i, j), at(0, i, j + 1), at(0, i + 1, j + 1), at(0, i + 1, j))
  }
  for (let i = 0; i < n; i++) { quad(at(0, i, 0), at(0, i + 1, 0), at(1, i + 1, 0), at(1, i, 0)); quad(at(0, i + 1, m), at(0, i, m), at(1, i, m), at(1, i + 1, m)) }
  for (let j = 0; j < m; j++) { quad(at(0, n, j), at(0, n, j + 1), at(1, n, j + 1), at(1, n, j)); quad(at(0, 0, j + 1), at(0, 0, j), at(1, 0, j), at(1, 0, j + 1)) }
  return { positions: Float64Array.from(P), indices: Uint32Array.from(I) }
}

// The shape with needles let in: a triangle gets a point near the middle of its first edge, off that edge by a share off()
// of the triangle's height (0: none), so a needle that flat lies along the edge. The shape stays closed.
function needles(s: Shape, off: () => number): Shape {
  const P = Array.from(s.positions), I: number[] = []
  for (let f = 0; f < s.indices.length; f += 3) {
    const [a, b, c] = s.indices.subarray(f, f + 3), h = off()
    if (!h) { I.push(a, b, c); continue }
    const v = P.length / 3
    for (let k = 0; k < 3; k++) { const mid = 0.47 * P[3 * a + k] + 0.53 * P[3 * b + k]; P.push(mid + h * (P[3 * c + k] - mid)) }
    I.push(a, v, c, v, b, c, a, b, v)
  }
  return { positions: Float64Array.from(P), indices: Uint32Array.from(I) }
}

// A random shape and random settings, the same for the same seed. thin: how flat its needles are, or 0 for none.
// The engine is asked as the app asks it for half of them; the others use the rest of what it can do (another sharp
// angle, points kept as they are, borders between numbered faces).
export function bitCase(seed: number, thin = 0): BitCase {
  const R = rng(seed * 7919 + 13), pick = <T>(l: T[]) => l[Math.floor(R() * l.length)], count = (n: number) => 1 + Math.floor(R() * n)
  let s = R() < 0.5 ? ball(20 + 15 * R(), count(5)) : slab(count(8), count(8), 50, 40, 0.3 + 20 * R(), 10 * R())
  const jitter = pick([0, 0, 1e-7, 1e-3, 0.3]), grid = pick([0, 0, 1, 0.5]), squash = pick([1, 1, 0.1, 3])
  s.positions = s.positions.map((x, i) => { const y = (x + jitter * (R() - 0.5)) * (i % 3 === 2 ? squash : 1); return grid ? Math.round(y / grid) * grid : y })
  if (thin) s = needles(s, () => (R() < 0.4 ? thin * (0.1 + R()) : 0))
  const nv = s.positions.length / 3, nf = s.indices.length / 3, aim = 60 * (0.05 + 0.1 * R())
  if (R() < 0.5) return { ...s, positions: Float64Array.from(Float32Array.from(s.positions)), sharp: 60, aim, lock: new Uint8Array(nv), cad: null }
  const z = 30 * (R() - 0.7), keep = R() < 0.4
  return { ...s, sharp: pick([0, 10, 30, 60]), aim, lock: Uint8Array.from({ length: nv }, (_, i) => (keep && s.positions[3 * i + 2] < z ? 1 : 0)), cad: R() < 0.3 ? Int32Array.from({ length: nf }, () => Math.floor(2 * R())) : null }
}
