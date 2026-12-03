// MultiPipe: SubD tubes round a vein network built as Rhino's MultiPipe (the Grasshopper component) builds them,
// worked out by running it (local/qa/ring6/multipipe). r is the vein's radius at a point, ρ = 1.5 r (a SubD's limit
// surface passes 2/3 of the way to its control ring).
//
// Every point where veins meet, or where a vein bends more than Kink angle, is a node. A node has no faces of its own:
// the tubes' mouths share its points edge to edge.
//  - Two veins (a bend): two poles off the bend's plane, ρ out, and a seam inside and outside the bend.
//  - Three: two poles on the normal of the plane through the three tips, (8/9)ρ / √(1 − h²) out (h, that plane's
//    distance from the node), and a seam between each two neighbours.
//  - Four or more whose tips lie within 0.001 of their least-squares plane: built flat, as Rhino's plane fit allows,
//    each seam at the height of the vein before it round the plane's normal.
//  - Four or more otherwise: one corner a face of the convex hull of the veins' directions (a spherical Voronoi), ρ
//    from its veins; vein by vein, round each clockwise from its first-listed neighbour, each hull edge's two corners
//    fused at their midpoint when closer than ρ. Fused into two
//    poles shared by every vein (a lune): those poles where fusing put them. Then a side between two veins takes a
//    point where the two tubes' cylinders meet, aimed at the middle of its edge's two corners as they were before
//    fusing, when that point lies more than ρ from both those corners (Rhino leaves out short edges; a fused corner
//    has an order-dependent exception, see clears()); any mouth still short of 4 points takes its widest gaps.
// A seam point lies on the two veins' bisector, ρ / sin(half the angle between them) out: where their cylinders meet.
//
// Tubes: a mouth's points in order round its vein. The first loop sits EndOffset × r past the mouth's reach; points
// along a vein that bends less than Kink angle each carry a ring, mitred. A tube carries the smaller of its two ends'
// counts; the larger end steps down with triangles. A tip is open, or capped round (a ring 0.375 r out, a fan to a point
// (1.975 − 0.075 m) r out, for a ring of m points) or flat (one face). Faces of 3 and more sides, as Rhino's SubD; polySubdivide turns them into quads.
import { polySubdivide, type PolyNet } from './polysub'
import type { QuadNet } from './subd'

type V3 = [number, number, number]
export type MultiPipeRun = { from: number[]; to: number[]; length: number; points: number; reachA: number; reachB: number; loops: number[] }
// strutSize: the rings along the tubes (loops, points, tips) at this many times their radius; nodes keep theirs.
// segment: no gap between two loops or points longer than this (0: any), filled with evenly spaced rings.
// nodeSize: every point this size (MultiPipe's one NodeSize), rather than the veins' own widths. sizePoints: sizes at
// points (MultiPipe's NodeSize list and SizePoints): each to the network's point nearest it, the rest spread from
// them. cubeFit: MultiPipe's CubeFit: a node whose veins each leave through their own face of a cube, within it,
// is built as that cube.
// flatEnds: tips [x, y, z, …] capped flat even with round caps (where the vessel comes in through the model's skin).
export type MultiPipeOptions = { endOffset?: number; kink?: number; caps?: 'none' | 'round' | 'flat'; strutSize?: number; segment?: number; nodeSize?: number; sizePoints?: { points: number[]; sizes: number[] }; cubeFit?: number; flatEnds?: number[]; trace?: MultiPipeRun[] }
export type MultiPipeStats = { nodes: number; tubes: number; triangles: number; faces: number; rings: Record<number, number> }

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const angle = (a: V3, b: V3) => Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b)))))
// The farthest a node's point may sit from the node, in ρ. Its seams, sides, hull corners and poles are placed at ρ over
// the sine of an angle (half the angle between two veins, a corner's angle to its veins), which grows without end as
// two veins leave the node side by side or a vein folds back on itself: two veins 4° apart put a seam 28 ρ out, a spike
// through everything round it (a Voronoi lattice in Remesh Studio grew a 36 mm cone so). A seam sits 2.6 ρ out at a 45°
// fork and 8 ρ at 14°. Rhino's own nodes reach 7.6 ρ (two nearly parallel branches in the test sweep) and 7.1 ρ (450
// random hull forks); 8 ρ leaves every one as Rhino builds it (1.21.3: 6 ρ, from 1.21.1, made those differ) and still
// stops the spikes: the Voronoi box lattice reaches 1.5 mm out of its box, against 13.4 mm with no cap.
export const NODE_REACH = 8
// ρ over the sine s, kept within NODE_REACH ρ.
const capped = (rho: number, s: number) => rho / Math.max(1 / NODE_REACH, s)
// A ring of m points whose SubD limit is a circle of radius r: its B-spline passes (4 + 2 cos(2π/m)) / 6 of the way out.
const ringRadius = (m: number, r: number) => (3 * r) / (2 + Math.cos((2 * Math.PI) / m))
// A unit vector square to t.
const perp = (t: V3): V3 => unit(Math.abs(t[0]) < 0.9 ? cross(t, [1, 0, 0]) : cross(t, [0, 1, 0]))
// The angle of v round axis t, from a frame fixed by t.
const azimuth = (t: V3, v: V3) => { const e1 = perp(t), e2 = cross(t, e1); return Math.atan2(dot(v, e2), dot(v, e1)) }

// A node's points (relative to the node) and, for each vein leaving it, its mouth: point indices in order
// anticlockwise round the vein's way out.
// faces: the node's own faces (a cube's sides no vein leaves through), as point indices.
type Node = { pts: V3[]; mouths: number[][]; kind?: string; faces?: number[][] }

// n: for two veins running straight on through each other, the seam goes square to them, turned a quarter round n
// from a (the gap's own side).
function seamPoint(a: V3, b: V3, rho: number, n?: V3): V3 {
  const th = angle(a, b)
  let dir = add(a, b)
  if (len(dir) < 1e-6 * len(a)) dir = n ? cross(n, a) : perp(a)
  return add([0, 0, 0], unit(dir), capped(rho, Math.sin(th / 2)))
}

// A side's point: on the seam where the two veins' cylinders (radius ρ) meet, in the direction of the side's middle
// (in the plane halfway between the veins, where both its corners lie).
function sidePoint(a: V3, b: V3, A: V3, B: V3, rho: number): V3 {
  const w = unit(sub(a, b))
  let M: V3 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2]
  M = add(M, w, -dot(M, w))
  const ax = Math.sqrt(Math.max(0, dot(M, M) - dot(M, a) ** 2))
  // ρ / ax along M is ρ over the sine of M's angle to the vein, times |M|.
  return ax < 1e-6 * rho ? seamPoint(a, b, rho) : add([0, 0, 0], unit(M), capped(rho, ax / len(M)))
}

// Orders each vein's points round it, anticlockwise round its way out.
function orderMouths(D: V3[], pts: V3[], member: number[][]): number[][] {
  return D.map((t, i) => member[i].slice().sort((p, q) => azimuth(t, pts[p]) - azimuth(t, pts[q])))
}

// A pole node's seam between a and the next vein b anticlockwise round n. Flattened onto the node's plane (square to
// n), the gap between the two veins is bisected (on whichever side it lies, past 180° too); that bisector is tipped
// back up onto a's cone (as far off the plane as a is), and the seam sits where it meets the two veins' cylinders
// (radius ρ), in the plane halfway between them. In a flat node the veins are equally far off the plane; in one
// nearly flat (as Rhino's plane fit allows), the vein before sets the height.
function flatSeam(a: V3, b: V3, n: V3, rho: number): V3 {
  const ha = Math.max(-0.999, Math.min(0.999, dot(a, n)))
  const af = unit(add(a, n, -dot(a, n))), bf = unit(add(b, n, -dot(b, n)))
  let g = Math.atan2(dot(cross(af, bf), n), dot(af, bf))
  if (g <= 0) g += 2 * Math.PI
  const flat = add(add([0, 0, 0], af, Math.cos(g / 2)), cross(n, af), Math.sin(g / 2))
  const d = unit(add(add([0, 0, 0], flat, Math.sqrt(1 - ha * ha)), n, ha))
  return sidePoint(a, b, d, d, rho)
}

// Two poles on ±n and a seam between each two veins next to each other round n: the node of 2 and 3 veins, and of
// more when its tips lie in a plane. A lune (hull corners fused into two poles) gives its own poles and seams.
function poleNode(D: V3[], n: V3, poleR: number, rho: number, lune?: { poles: [V3, V3]; seam: (i: number, j: number) => V3 }): Node {
  const pts: V3[] = lune ? [lune.poles[0], lune.poles[1]] : [add([0, 0, 0], n, poleR), add([0, 0, 0], n, -poleR)]
  const member: number[][] = D.map(() => [0, 1])
  const order = D.map((d, i) => i).sort((p, q) => azimuth(n, D[p]) - azimuth(n, D[q]))
  for (let q = 0; q < order.length; q++) {
    const i = order[q], j = order[(q + 1) % order.length]
    pts.push(lune ? lune.seam(i, j) : flatSeam(D[i], D[j], n, rho))
    member[i].push(pts.length - 1); member[j].push(pts.length - 1)
  }
  return { pts, mouths: orderMouths(D, pts, member) }
}

// The convex hull of unit directions, by brute force (a node has few veins): its faces and their outward normals.
function hull(D: V3[]) {
  const k = D.length, faces: { f: number[]; n: V3 }[] = []
  for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) for (let c = b + 1; c < k; c++) {
    const nn = cross(sub(D[b], D[a]), sub(D[c], D[a]))
    if (len(nn) < 1e-12) continue
    const n = unit(nn), s = D.map(d => dot(n, sub(d, D[a])))
    // Each face's veins anticlockwise round its outward normal.
    if (s.every(x => x <= 1e-9)) faces.push({ f: [a, b, c], n })
    else if (s.every(x => x >= -1e-9)) faces.push({ f: [a, c, b], n: [-n[0], -n[1], -n[2]] })
  }
  return faces
}

function hullNode(D: V3[], rho: number, fuse = true): Node {
  const k = D.length
  // Corners: each hull face's normal, ρ from its veins.
  const faces = hull(D)
  const base = faces.map(({ f, n }) => {
    const a = Math.min(...f.map(i => angle(n, D[i])))
    return add([0, 0, 0], n, capped(rho, Math.sin(a)))
  })
  // Fusing, as Rhino does it: vein by vein in their given order, round each vein clockwise (seen from outside) from its
  // first-listed neighbour, each hull edge to a later vein once (an edge placed round the vein by the middle of its two
  // corners). The edge's two faces' corners, as fused so far, are fused at their midpoint when closer than ρ: a corner
  // fused twice is the midpoint of a midpoint, not the mean of all three.
  const cl = base.map((p, q) => ({ s: new Set(faces[q].f), p, faces: [q] }))
  if (fuse) {
    const byEdge = new Map<string, number[]>()
    faces.forEach(({ f }, q) => { for (let t = 0; t < 3; t++) { const i = f[t], j = f[(t + 1) % 3], key = i < j ? `${i},${j}` : `${j},${i}`; (byEdge.get(key) ?? byEdge.set(key, []).get(key)!).push(q) } })
    const keys: string[] = [], tau = 2 * Math.PI
    for (let v = 0; v < k; v++) {
      const nbs: { w: number; az: number }[] = []
      for (const [key, fs] of byEdge) {
        const [i, j] = key.split(',').map(Number)
        if (fs.length === 2 && (i === v || j === v)) nbs.push({ w: i === v ? j : i, az: azimuth(D[v], add(base[fs[0]], base[fs[1]])) })
      }
      if (!nbs.length) continue
      const s = nbs.reduce((m, x) => (x.w < m.w ? x : m)), cw = (x: { az: number }) => (((s.az - x.az) % tau) + tau) % tau
      nbs.sort((x, y) => cw(x) - cw(y))
      for (const { w } of nbs) if (w > v) keys.push(`${v},${w}`)
    }
    for (const key of keys) {
      const fs = byEdge.get(key)!
      if (fs.length !== 2) continue
      const a = cl.findIndex(c => c.faces.includes(fs[0])), b = cl.findIndex(c => c.faces.includes(fs[1]))
      if (a === b || len(sub(cl[a].p, cl[b].p)) >= rho) continue
      const lo = Math.min(a, b), hi = Math.max(a, b)
      cl[lo] = { s: new Set([...cl[a].s, ...cl[b].s]), p: [(cl[a].p[0] + cl[b].p[0]) / 2, (cl[a].p[1] + cl[b].p[1]) / 2, (cl[a].p[2] + cl[b].p[2]) / 2], faces: [...cl[a].faces, ...cl[b].faces] }
      cl.splice(hi, 1)
    }
  }
  // The hull's two faces on either side of the edge between veins i and j: their corners as they were before fusing.
  const unfused = (i: number, j: number) => faces.map(({ f }, q) => (f.includes(i) && f.includes(j) ? base[q] : null)).filter((p): p is V3 => p !== null)
  // Fused into two poles shared by every vein (a lune): the poles where fusing put them, and between each two veins
  // next to each other round them a seam on both cylinders, toward the middle of that edge's two unfused corners.
  if (cl.length === 2 && cl.every(c => c.s.size === k)) {
    const n = unit(sub(cl[0].p, cl[1].p))
    const seam = (i: number, j: number) => { const ab = unfused(i, j); return ab.length === 2 ? sidePoint(D[i], D[j], ab[0], ab[1], rho) : flatSeam(D[i], D[j], n, rho) }
    return { ...poleNode(D, n, 0, rho, { poles: [cl[0].p, cl[1].p], seam }), kind: 'lune' }
  }
  const pts: V3[] = cl.map(c => c.p)
  const clusterOf = new Map<number, number>()
  cl.forEach((c, q) => c.faces.forEach(f => clusterOf.set(f, q)))
  // The hull's edges: two veins and the two faces on either side. A side is an edge whose two faces' corners didn't
  // fuse: it lies between those two corners, and only its two veins have it.
  const edgeFaces = new Map<string, number[]>()
  faces.forEach(({ f }, q) => { for (let a = 0; a < 3; a++) { const i = f[a], j = f[(a + 1) % 3], key = i < j ? `${i},${j}` : `${j},${i}`; (edgeFaces.get(key) ?? edgeFaces.set(key, []).get(key)!).push(q) } })
  // A side's corners: A, B where fusing put them; A0, B0 as they were before (its point is placed from those).
  type Side = { i: number; j: number; A: V3; B: V3; A0: V3; B0: V3; fA: number; fB: number; gap: Map<number, number> }
  const sides = new Map<string, Side>()
  for (const [key, fs] of edgeFaces) {
    if (fs.length !== 2) return fuse ? hullNode(D, rho, false) : hullNode(D.map((d, q) => unit(add(d, perp(d), 1e-6 * (q + 1)))), rho, false)
    const ca = clusterOf.get(fs[0])!, cb = clusterOf.get(fs[1])!
    if (ca === cb) continue
    const [i, j] = key.split(',').map(Number)
    sides.set(key, { i, j, A: pts[ca], B: pts[cb], A0: base[fs[0]], B0: base[fs[1]], fA: fs[0], fB: fs[1], gap: new Map() })
  }
  // Each vein's mouth, in the hull's own order round it: anticlockwise round its way out, the next face is the one
  // across the edge coming into the vein in this face's own (anticlockwise) order. Corners fused into one taken once.
  const ring: number[][] = [], ringEdges: string[][] = []
  const faceWith = (i: number, j: number, not: number) => faces.findIndex(({ f }, q) => q !== not && f.includes(i) && f.includes(j))
  for (let i = 0; i < k; i++) {
    const first = faces.findIndex(({ f }) => f.includes(i))
    const order: number[] = [], via: string[] = []
    let q = first
    do {
      const f = faces[q].f, at = f.indexOf(i), y = f[(at + 2) % 3]
      order.push(q); via.push(i < y ? `${i},${y}` : `${y},${i}`)
      q = faceWith(i, y, q)
      if (q < 0 || order.length > faces.length) return fuse ? hullNode(D, rho, false) : poleNode(D, perp(D[0]), rho, rho)
    } while (q !== first)
    const cs: number[] = [], es: string[] = []
    order.forEach((q, t) => { const c = clusterOf.get(q)!; if (cs[cs.length - 1] !== c) { cs.push(c); es.push(via[t]) } else es[es.length - 1] = via[t] })
    if (cs.length > 1 && cs[0] === cs[cs.length - 1]) { cs.pop(); es.pop() }
    if (new Set(cs).size !== cs.length) return fuse ? hullNode(D, rho, false) : poleNode(D, perp(D[0]), rho, rho)
    ring.push(cs); ringEdges.push(es)
    // Each side's gap round this vein.
    for (let t = 0; t < cs.length; t++) {
      const side = sides.get(es[t]); if (!side) continue
      const a = azimuth(D[i], pts[cs[t]]), g = ((azimuth(D[i], pts[cs[(t + 1) % cs.length]]) - a + 4 * Math.PI) % (2 * Math.PI)) || 2 * Math.PI
      side.gap.set(i, g)
    }
  }
  // A side takes its point when the point lies more than ρ from both its corners as they were before fusing: any
  // nearer and its edge to that corner would be short, and Rhino leaves it out. A corner that fused still lets the
  // point stand if the point clears the fused corner too and that corner's hull face, its veins in their given order,
  // starts at the vein off this side and runs clockwise seen from outside (Rhino's result there depends on the order;
  // hull() keeps a face's smallest vein first, and turns it anticlockwise by swapping the other two).
  const clears = (s: Side) => {
    const p = sidePoint(D[s.i], D[s.j], s.A0, s.B0, rho)
    return ([[s.fA, s.A0, s.A], [s.fB, s.B0, s.B]] as const).every(([f, X0, X]) => {
      if (len(sub(p, X0)) > rho) return true
      const F = faces[f].f, t = F.find(v => v !== s.i && v !== s.j)
      return cl[clusterOf.get(f)!].faces.length > 1 && len(sub(p, X)) > rho && F[0] === t && F[1] > F[2]
    })
  }
  const split = new Set<string>()
  for (const [key, s] of sides) if (clears(s)) split.add(key)
  const count = D.map((_, i) => ring[i].length + [...split].filter(key => sides.get(key)!.i === i || sides.get(key)!.j === i).length)
  // A mouth still short of 4, vein by vein in order: the side with the widest gap round it, one at a time.
  for (let i = 0; i < k; i++) {
    while (count[i] < 4) {
      const opts = [...sides].filter(([key, s]) => !split.has(key) && (s.i === i || s.j === i)).sort((x, y) => (y[1].gap.get(i) ?? 0) - (x[1].gap.get(i) ?? 0))
      if (!opts.length) break
      const [key, s] = opts[0]
      split.add(key); count[s.i]++; count[s.j]++
    }
  }
  const sideAt = new Map<string, number>()
  for (const key of split) { const s = sides.get(key)!; pts.push(sidePoint(D[s.i], D[s.j], s.A0, s.B0, rho)); sideAt.set(key, pts.length - 1) }
  // Mouths: the corners round each vein with the side points between them.
  const mouths = ring.map((cs, i) => cs.flatMap((c, t) => (sideAt.has(ringEdges[i][t]) ? [c, sideAt.get(ringEdges[i][t])!] : [c])))
  return { pts, mouths, kind: fuse ? 'hull' : 'hull-unfused' }
}

// CubeFit: a node whose veins each leave through their own face of a cube. The cube's frame starts from the veins most
// nearly opposite (or the first) and the vein most square to them, and is then turned to fit them best: each of its
// axes pulled toward its veins' mean direction, weighted by how well they lie on it to start with (Horn's quaternion
// fit). The cube is built if every vein lies within atan(0.4 × CubeFit) of its face's axis: its corners 0.707ρ out along
// the axes, each vein's mouth the four corners of its face, the faces no vein leaves through closed.
function cubeNode(D: V3[], rho: number, cf: number): Node | null {
  const k = D.length
  if (k > 6 || k < 2) return null
  let x0: V3 = D[0], pairMin = -0.5
  for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) if (dot(D[a], D[b]) < pairMin) { pairMin = dot(D[a], D[b]); x0 = unit(sub(D[a], D[b])) }
  let y0: V3 | null = null, best = 0.2
  for (const d of D) { const q = add(d, x0, -dot(d, x0)); if (len(q) > best) { best = len(q); y0 = unit(q) } }
  if (!y0) return null
  const z0 = unit(cross(x0, y0)); y0 = cross(z0, x0)
  const E0 = [x0, y0, z0]
  // Each vein's face: the axis (and side) it lies nearest.
  const face = D.map(d => { let ax = 0, bd = -1; E0.forEach((e, q) => { if (Math.abs(dot(d, e)) > bd) { bd = Math.abs(dot(d, e)); ax = q } }); return { ax, sign: Math.sign(dot(d, E0[ax])) || 1 } })
  if (new Set(face.map(f => `${f.ax}${f.sign}`)).size !== k) return null
  // The fit: maximise Σ w (R e)·a over rotations R, a each axis's veins' mean direction, w how well they lie on it.
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
  for (let q = 0; q < 3; q++) {
    const mine = face.map((f, i) => (f.ax === q ? i : -1)).filter(i => i >= 0)
    if (!mine.length) continue
    const a = mine.reduce((t, i) => add(t, D[i], face[i].sign), [0, 0, 0] as V3), w = mine.reduce((t, i) => t + face[i].sign * dot(D[i], E0[q]), 0) / mine.length
    const au = unit(a)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[i][j] += w * E0[q][i] * au[j]
  }
  const [Sxx, Sxy, Sxz] = M[0], [Syx, Syy, Syz] = M[1], [Szx, Szy, Szz] = M[2]
  const N = [[Sxx + Syy + Szz, Syz - Szy, Szx - Sxz, Sxy - Syx], [Syz - Szy, Sxx - Syy - Szz, Sxy + Syx, Szx + Sxz], [Szx - Sxz, Sxy + Syx, -Sxx + Syy - Szz, Syz + Szy], [Sxy - Syx, Szx + Sxz, Syz + Szy, -Sxx - Syy + Szz]]
  let qv = [1, 0, 0, 0]
  for (let it = 0; it < 200; it++) {
    const nq = N.map((row, i) => row.reduce((t, c, j) => t + c * qv[j], 0) + 4 * qv[i])
    const l = Math.hypot(...nq); qv = nq.map(c => c / l)
  }
  const [w0, x, y, z] = qv
  const rot = (v: V3): V3 => {
    const t: V3 = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])]
    return [v[0] + w0 * t[0] + (y * t[2] - z * t[1]), v[1] + w0 * t[1] + (z * t[0] - x * t[2]), v[2] + w0 * t[2] + (x * t[1] - y * t[0])]
  }
  const E = E0.map(rot)
  const worst = Math.max(...D.map((d, i) => angle(d, add([0, 0, 0], E[face[i].ax], face[i].sign))))
  if (Math.tan(worst) > 0.4 * cf) return null
  // Rhino's cube is 0.707 ρ from its middle to each face (0.707, not √½: its own rounded constant).
  const h = 0.707 * rho, pts: V3[] = []
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) pts.push(add(add(add([0, 0, 0], E[0], sx * h), E[1], sy * h), E[2], sz * h))
  const corners = (ax: number, sign: number) => pts.map((p, i) => i).filter(i => Math.sign(dot(pts[i], E[ax])) === sign)
  const round = (ids: number[], n: V3) => ids.slice().sort((a, b) => azimuth(n, pts[a]) - azimuth(n, pts[b]))
  const mouths = D.map((d, i) => round(corners(face[i].ax, face[i].sign), d))
  const faces: number[][] = []
  for (let ax = 0; ax < 3; ax++) for (const sign of [-1, 1]) if (!face.some(f => f.ax === ax && f.sign === sign)) faces.push(round(corners(ax, sign), add([0, 0, 0], E[ax], sign)))
  return { pts, mouths, faces, kind: 'cube' }
}

// The least-squares plane through points: its normal (the spread's smallest eigenvector, by Jacobi rotations), their
// centroid, and the farthest point's distance from it.
export function fitPlane(P: V3[]): { n: V3; c: V3; dev: number } {
  const c: V3 = [0, 1, 2].map(k => P.reduce((s, p) => s + p[k], 0) / P.length) as V3
  const A = [0, 1, 2].map(i => [0, 1, 2].map(j => P.reduce((s, p) => s + (p[i] - c[i]) * (p[j] - c[j]), 0)))
  const E = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
  for (let sweep = 0; sweep < 50 && A[0][1] ** 2 + A[0][2] ** 2 + A[1][2] ** 2 > 1e-30; sweep++) {
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) {
      if (Math.abs(A[p][q]) < 1e-300) continue
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), cs = 1 / Math.sqrt(t * t + 1), sn = t * cs
      for (const M of [A, E]) for (let k = 0; k < 3; k++) { const a = M[k][p], b = M[k][q]; M[k][p] = cs * a - sn * b; M[k][q] = sn * a + cs * b }
      for (let k = 0; k < 3; k++) { const a = A[p][k], b = A[q][k]; A[p][k] = cs * a - sn * b; A[q][k] = sn * a + cs * b }
    }
  }
  const m = [0, 1, 2].reduce((b, i) => (A[i][i] < A[b][b] ? i : b), 0), n = unit([E[0][m], E[1][m], E[2][m]])
  return { n, c, dev: Math.max(...P.map(p => Math.abs(dot(sub(p, c), n)))) }
}

// Veins whose tips lie in one plane: a pole node, its poles on the plane's normal r(k+1)/k out, over √(1 − h²) for a
// plane h from the node. Any two or three tips do; four or more count as flat as Rhino does, when every tip lies
// within 0.001 of their least-squares plane (Rhino builds a node tipped 0.004 out of flat as flat, and 0.00425 as a
// hull, at any NodeSize and strut length).
export function nodeOf(D: V3[], r: number): Node {
  const rho = 1.5 * r, k = D.length
  let n: V3 | null = null
  if (k === 2) n = len(cross(D[0], D[1])) < 1e-9 ? perp(D[0]) : unit(cross(D[0], D[1]))
  else {
    for (let a = 1; a < k && !n; a++) for (let b = a + 1; b < k && !n; b++) {
      const c = cross(sub(D[a], D[0]), sub(D[b], D[0]))
      if (len(c) > 1e-6) n = unit(c)
    }
    if (!n) n = perp(D[0])
    if (k > 3) {
      const fit = fitPlane(D)
      if (fit.dev > 0.001) return hullNode(D, rho)
      // The fitted normal, turned the way the first three tips go round (seams take the height of the vein before).
      const nf: V3 = dot(fit.n, n) < 0 ? [-fit.n[0], -fit.n[1], -fit.n[2]] : fit.n, h0 = dot(nf, fit.c)
      return { ...poleNode(D, nf, (r * (k + 1)) / k / Math.sqrt(1 - Math.min(0.999, Math.abs(h0)) ** 2), rho), kind: 'flat' }
    }
  }
  const h = Math.min(0.999, Math.abs(dot(n, D[0])))
  return poleNode(D, n, (r * (k + 1)) / k / Math.sqrt(1 - h * h), rho)
}

export function multiPipeCage(segs: Float64Array, options: MultiPipeOptions = {}): { net: PolyNet; stats: MultiPipeStats } {
  const endOffset = options.endOffset ?? 1, kink = options.kink ?? 0.6, caps = options.caps ?? 'round'
  const strutSize = options.strutSize ?? 1, segment = options.segment ?? 0, cubeFit = options.cubeFit ?? 0
  // The graph, welded where segment ends meet exactly; each point's radius the largest of its segments' there.
  const ids = new Map<string, number>(), X: V3[] = [], R: number[] = [], nb: number[][] = []
  const at = (p: V3, r: number) => {
    const key = p.map(v => v.toFixed(6)).join()
    let i = ids.get(key)
    if (i === undefined) { i = X.length; ids.set(key, i); X.push(p); R.push(0); nb.push([]) }
    R[i] = Math.max(R[i], r)
    return i
  }
  for (let s = 0; s + 7 < segs.length; s += 8) {
    const a = at([segs[s], segs[s + 1], segs[s + 2]], segs[s + 6]), b = at([segs[s + 3], segs[s + 4], segs[s + 5]], segs[s + 7])
    if (a !== b && !nb[a].includes(b)) { nb[a].push(b); nb[b].push(a) }
  }
  const V = X.length
  // Sizes: one NodeSize everywhere; or SizePoints, each giving its size to the network's point nearest it, every other
  // point starting at its nearest given size and then, 20 times over, taking the mean of its neighbours'.
  if (options.sizePoints && options.sizePoints.points.length >= 3 && options.sizePoints.sizes.length) {
    const { points: SP, sizes } = options.sizePoints, given = new Map<number, number>()
    for (let q = 0; q * 3 + 2 < SP.length; q++) {
      const p: V3 = [SP[q * 3], SP[q * 3 + 1], SP[q * 3 + 2]]
      // A SizePoint on a point of the network is that point (as with a SizePoint at every point); others, the nearest.
      let best = ids.get(p.map(v => v.toFixed(6)).join()) ?? 0, bd = ids.has(p.map(v => v.toFixed(6)).join()) ? 0 : Infinity
      if (bd > 0) for (let v = 0; v < V; v++) { const d = len(sub(X[v], p)); if (d < bd) { bd = d; best = v } }
      if (!given.has(best)) given.set(best, sizes[Math.min(q, sizes.length - 1)])
    }
    const fixed = [...given]
    let s = X.map((x, v) => given.get(v) ?? fixed.reduce((b, [u, r]) => (len(sub(X[u], x)) < b[0] ? [len(sub(X[u], x)), r] : b), [Infinity, 0])[1])
    for (let it = 0; it < 20; it++) s = s.map((r, v) => (given.has(v) || !nb[v].length ? r : nb[v].reduce((t, w) => t + s[w], 0) / nb[v].length))
    for (let v = 0; v < V; v++) R[v] = s[v]
  } else if (options.nodeSize !== undefined) for (let v = 0; v < V; v++) R[v] = options.nodeSize
  // Nodes: three or more veins, or a bend sharper than Kink angle.
  const isNode = (v: number) => nb[v].length >= 3 || (nb[v].length === 2 && Math.PI - angle(sub(X[nb[v][0]], X[v]), sub(X[nb[v][1]], X[v])) > kink)
  const positions: number[] = [], faces: number[][] = [], creases: number[] = []
  const P = (p: V3) => { positions.push(p[0], p[1], p[2]); return positions.length / 3 - 1 }
  const pt = (i: number): V3 => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]
  // Each node's points, and the mouth (point ids) it gives each of its veins, keyed by the neighbour.
  const mouthOf = new Map<string, number[]>()
  let nodes = 0
  for (let v = 0; v < V; v++) {
    if (!isNode(v)) continue
    nodes++
    const D = nb[v].map(w => unit(sub(X[w], X[v])))
    const node = (cubeFit > 0 && cubeNode(D, 1.5 * R[v], cubeFit)) || nodeOf(D, R[v])
    const id = node.pts.map(p => P(add(X[v], p)))
    nb[v].forEach((w, i) => mouthOf.set(`${v}>${w}`, node.mouths[i].map(q => id[q])))
    for (const f of node.faces ?? []) faces.push(f.map(q => id[q]))
  }
  // Runs: from a node or a tip along points of two veins (not nodes) to a node or a tip.
  const done = new Set<string>()
  const runs: number[][] = []
  for (let v = 0; v < V; v++) {
    if (nb[v].length === 2 && !isNode(v)) continue
    for (const w0 of nb[v]) {
      if (done.has(`${v}>${w0}`)) continue
      const run = [v, w0]
      while (nb[run[run.length - 1]].length === 2 && !isNode(run[run.length - 1])) {
        const u = run[run.length - 1], prev = run[run.length - 2]
        const next = nb[u][0] === prev ? nb[u][1] : nb[u][0]
        run.push(next)
        if (next === v) break
      }
      done.add(`${v}>${w0}`); done.add(`${run[run.length - 1]}>${run[run.length - 2]}`)
      // From a node to a tip, never the other way: its rings keep the mouth's turn all the way out.
      runs.push(!isNode(v) && isNode(run[run.length - 1]) ? run.reverse() : run)
    }
  }
  // A band from ring a to ring b (b ahead), both anticlockwise round the way along: quads where they match, and the
  // larger ring's extra points taken up by triangles, spread evenly; b turned to start nearest a's first point.
  let triangles = 0
  const band = (a: number[], b: number[], axis?: { c: V3; t: V3 }) => {
    const ca = axis?.c ?? centroid(a), cb = axis?.c ?? centroid(b), t = axis?.t ?? unit(sub(cb, ca))
    const az = (i: number, c: V3) => azimuth(t, sub(pt(i), c))
    const a0 = az(a[0], ca)
    let s = 0, bd = Infinity
    b.forEach((x, j) => { const g = Math.abs(Math.atan2(Math.sin(az(x, cb) - a0), Math.cos(az(x, cb) - a0))); if (g < bd) { bd = g; s = j } })
    const B = [...b.slice(s), ...b.slice(0, s)], m = a.length, n = B.length
    if (m === n) { for (let k = 0; k < m; k++) faces.push([a[k], a[(k + 1) % m], B[(k + 1) % m], B[k]]); return }
    // Rings of different counts: each point of the larger joins the smaller's point nearest it in angle round the tube;
    // two in a row on the same point make a triangle.
    {
      const aBig = m > n, P = aBig ? a : b, Q = aBig ? b : a, cP = aBig ? ca : cb, cQ = aBig ? cb : ca
      const qa = Q.map(x => az(x, cQ))
      const near = P.map(x => { const p = az(x, cP); let best = 0, bd = Infinity; qa.forEach((q, k) => { const g = Math.abs(Math.atan2(Math.sin(q - p), Math.cos(q - p))); if (g < bd) { bd = g; best = k } }); return best })
      let ok = true, steps = 0
      for (let i = 0; i < P.length; i++) { const d = (near[(i + 1) % P.length] - near[i] + Q.length) % Q.length; if (d > 1) ok = false; steps += d }
      if (ok && steps === Q.length) {
        for (let i = 0; i < P.length; i++) {
          const i1 = (i + 1) % P.length, k = near[i], k1 = near[i1]
          if (aBig) { if (k === k1) { faces.push([P[i], P[i1], Q[k]]); triangles++ } else faces.push([P[i], P[i1], Q[k1], Q[k]]) }
          else if (k === k1) { faces.push([Q[k], P[i1], P[i]]); triangles++ } else faces.push([Q[k], Q[k1], P[i1], P[i]])
        }
        return
      }
    }
    const big = Math.max(m, n), small = Math.min(m, n), extra = big - small
    let i = 0, j = 0
    for (let q = 0; q < big; q++) {
      const tri = Math.floor(((q + 1) * extra) / big) > Math.floor((q * extra) / big)
      if (tri && m > n) { faces.push([a[i % m], a[(i + 1) % m], B[j % n]]); i++; triangles++ }
      else if (tri) { faces.push([a[i % m], B[(j + 1) % n], B[j % n]]); j++; triangles++ }
      else { faces.push([a[i % m], a[(i + 1) % m], B[(j + 1) % n], B[j % n]]); i++; j++ }
    }
  }
  const centroid = (ring: number[]): V3 => { const c: V3 = [0, 0, 0]; for (const i of ring) for (let q = 0; q < 3; q++) c[q] += pt(i)[q] / ring.length; return c }
  // A ring of m points round c, square to t, ρ out, its first point along e (square to t); mitred across the plane
  // whose normal is mt (a bend's halfway plane), when given.
  const ringPts = (c: V3, t: V3, e: V3, m: number, rho: number, mt?: V3) => {
    const e2 = cross(t, e), out: V3[] = []
    for (let k = 0; k < m; k++) {
      const th = (2 * Math.PI * k) / m
      let p = add(add(c, e, rho * Math.cos(th)), e2, rho * Math.sin(th))
      if (mt) { const off = sub(p, c), s = dot(off, mt) / Math.max(1e-6, dot(t, mt)); p = add(p, t, -s) }
      out.push(p)
    }
    return out
  }
  const ring = (c: V3, t: V3, e: V3, m: number, rho: number, mt?: V3) => ringPts(c, t, e, m, rho, mt).map(P)
  // The way halfway round the axis (c, t) between a ring and a mouth: the sum of the radial vectors of their two
  // closest points, one from each, as seen along the axis (in the plane square to it). Not the closest in angle: a
  // fork's poles sit nearer the axis than its seams, so a pole a degree farther round can be the nearer point. Of
  // pairs as near (within 1e-9), the closer in angle, then in space.
  const between = (c: V3, t: V3, A: V3[], B: V3[]): V3 => {
    const e = perp(t), e2 = cross(t, e), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
    const polar = (p: V3) => { const d = sub(p, c), x = dot(d, e), y = dot(d, e2); return { x, y, a: Math.atan2(y, x), p } }
    const pa = A.map(polar), pb = B.map(polar), pairs: { flat: number; d: number; gap: number; v: V3 }[] = []
    for (const x of pa) for (const y of pb) pairs.push({ flat: Math.hypot(x.x - y.x, x.y - y.y), d: Math.abs(wrap(y.a - x.a)), gap: len(sub(x.p, y.p)), v: [x.x + y.x, x.y + y.y, 0] })
    const fMin = Math.min(...pairs.map(q => q.flat)), best = pairs.filter(q => q.flat <= fMin + 1e-9).sort((x, y) => x.d - y.d || x.gap - y.gap)[0]
    return unit(add(add([0, 0, 0], e, best.v[0]), e2, best.v[1]))
  }
  const ringCounts: Record<number, number> = {}
  for (const run of runs) {
    const v0 = run[0], v1 = run[run.length - 1]
    const startNode = isNode(v0), endNode = isNode(v1) && run.length > 1
    const mA = startNode ? mouthOf.get(`${v0}>${run[1]}`)! : null
    const mB = endNode ? mouthOf.get(`${v1}>${run[run.length - 2]}`)! : null
    // A tube's rings: as many points as its mouths have (the fewer), on a single segment; 4 along a run with points.
    const m = run.length > 2 ? 4 : mA && mB ? Math.min(mA.length, mB.length) : mA ? mA.length : mB ? mB.length : 4
    ringCounts[m] = (ringCounts[m] ?? 0) + 1
    // Arc length along the run, and where the loops go.
    const S = [0]
    for (let q = 1; q < run.length; q++) S.push(S[q - 1] + len(sub(X[run[q]], X[run[q - 1]])))
    const L = S[S.length - 1]
    const pointAt = (s: number) => {
      let q = 0
      while (q + 2 < S.length && S[q + 1] < s) q++
      const f = (s - S[q]) / Math.max(1e-12, S[q + 1] - S[q])
      // A segment's tube is one size along it: the mean of its two ends' sizes.
      return { c: add(X[run[q]], sub(X[run[q + 1]], X[run[q]]), f), t: unit(sub(X[run[q + 1]], X[run[q]])), r: (R[run[q]] + R[run[q + 1]]) / 2 }
    }
    const reachOf = (mouth: number[] | null, v: number, d: V3) => (mouth ? Math.max(...mouth.map(i => dot(sub(pt(i), X[v]), d))) : 0)
    const dA = unit(sub(X[run[1]], X[v0])), dB = unit(sub(X[run[run.length - 2]], X[v1]))
    // A node's loop: EndOffset × r past its mouth's reach (its want), along the run's first (or last) segment, when
    // that segment is at least as long as the want and as reach + want / 4.
    //  - Toward a tip: there.
    //  - Toward a point of the run: there if that's within 2/3 of the segment, else in its middle.
    //  - Toward another node, on one segment (both wants and both minimums must fit): both, if they take up no more
    //    than 2/3 of it, else one loop in the middle.
    const L1 = S[1], Ln = L - S[S.length - 2]
    const rA = mA ? reachOf(mA, v0, dA) : 0, rB = mB ? reachOf(mB, v1, dB) : 0
    const wantA = mA && endOffset > 0 ? rA + endOffset * R[v0] : null, wantB = mB && endOffset > 0 ? rB + endOffset * R[v1] : null
    const fA = wantA === null ? 0 : rA + wantA / 4, fB = wantB === null ? 0 : rB + wantB / 4
    const third = (x: number, len: number) => x <= (2 * len) / 3 + 1e-9
    let sA: number | null = null, sB: number | null = null
    if (run.length === 2) {
      if (wantA !== null && wantB !== null) {
        if (L >= Math.max(wantA + wantB, fA + fB) - 1e-9) {
          if (third(wantA + wantB, L)) { sA = wantA; sB = L - wantB } else sA = L / 2
        }
      } else if (wantA !== null && !mB) { if (wantA < L - 1e-9 && fA <= L) sA = wantA }
      else if (wantB !== null && !mA) { if (wantB < L - 1e-9 && fB <= L) sB = L - wantB }
    } else {
      if (wantA !== null && L1 >= Math.max(wantA, fA) - 1e-9) sA = third(wantA, L1) ? wantA : L1 / 2
      if (wantB !== null && Ln >= Math.max(wantB, fB) - 1e-9) sB = L - (third(wantB, Ln) ? wantB : Ln / 2)
    }
    options.trace?.push({ from: [...X[v0]], to: [...X[v1]], length: L, points: run.length, reachA: mA ? rA : -1, reachB: mB ? rB : -1, loops: [sA, sB].filter((x): x is number => x !== null) })
    // Stations: the first loop or tip, the points of the run, the last loop or tip.
    type Station = { c: V3; t: V3; r: number; mitre?: V3; tip?: boolean; bend?: V3; loop?: 'A' | 'B'; fill?: boolean }
    const st: Station[] = []
    if (sA !== null) { const q = pointAt(sA); st.push({ c: q.c, t: q.t, r: q.r, loop: 'A' }) }
    if (!mA) st.push({ c: X[v0], t: dA, r: (R[v0] + R[run[1]]) / 2 })
    for (let q = 1; q + 1 < run.length; q++) {
      const tin = unit(sub(X[run[q]], X[run[q - 1]])), tout = unit(sub(X[run[q + 1]], X[run[q]]))
      // A point's ring points one corner along the way the curve bends there, as Rhino's does.
      const k = add(tout, tin, -dot(tout, tin))
      st.push({ c: X[run[q]], t: tin, r: R[run[q]], mitre: unit(add(tin, tout)), ...(len(k) > 1e-9 ? { bend: unit(k) } : {}) })
    }
    if (sB !== null) { const q = pointAt(sB); st.push({ c: q.c, t: q.t, r: q.r, loop: 'B' }) }
    if (!mB) st.push({ c: X[v1], t: unit(sub(X[v1], X[run[run.length - 2]])), r: (R[v1] + R[run[run.length - 2]]) / 2, tip: true })
    if (!mA && st.length) st[0].tip = true
    // Segment: a gap between two stations (neither a tip) longer than it gets evenly spaced rings.
    if (segment > 0) {
      for (let q = 0; q + 1 < st.length; q++) {
        const a = st[q], b = st[q + 1], d = len(sub(b.c, a.c))
        if (a.tip || b.tip || d <= segment + 1e-9) continue
        const n = Math.ceil(d / segment - 1e-9), fill: Station[] = []
        for (let k = 1; k < n; k++) { const f = k / n; fill.push({ c: add(a.c, sub(b.c, a.c), f), t: unit(sub(b.c, a.c)), r: a.r + (b.r - a.r) * f, fill: true }) }
        st.splice(q + 1, 0, ...fill); q += fill.length
      }
    }
    // Frames carried along without twist (rotation-minimising: two reflections a step), from the start node's own axis
    // (the vein out of it) through every station to the end node's axis.
    const axes: { c: V3; t: V3 }[] = []
    if (mA) axes.push({ c: X[v0], t: dA })
    axes.push(...st)
    if (mB) axes.push({ c: X[v1], t: unit(sub(X[v1], X[run[run.length - 2]])) })
    const reflect = (v: V3, n: V3, nn: number): V3 => sub(v, [(n[0] * 2 * dot(n, v)) / nn, (n[1] * 2 * dot(n, v)) / nn, (n[2] * 2 * dot(n, v)) / nn])
    const carried: V3[] = []
    let e = perp(axes[0].t)
    axes.forEach((s, q) => {
      if (q) {
        const v1x = sub(s.c, axes[q - 1].c), c1 = dot(v1x, v1x)
        let r = e, tl = axes[q - 1].t
        if (c1 > 1e-18) { r = reflect(r, v1x, c1); tl = reflect(tl, v1x, c1) }
        const v2 = sub(s.t, tl), c2 = dot(v2, v2)
        if (c2 > 1e-18) r = reflect(r, v2, c2)
        e = unit(add(r, s.t, -dot(r, s.t)))
      }
      carried.push(e)
    })
    const frames = carried.slice(mA ? 1 : 0, (mA ? 1 : 0) + st.length)
    // The rings' turn, the same all along (in those frames), from the mouths measured round their own veins:
    //  - between two nodes, along the sum of the radial vectors of the two points, one a mouth, closest in angle round
    //    the tube (a tie to the pair closest in space). Here closest in angle, not as seen along the tube as a loop's
    //    pair below: that way the tree's 4-vein forks differ from Rhino's;
    //  - from a node to a tip, the mean of the mouth's points' angles, each less its place round the ring.
    const step = (2 * Math.PI) / m, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
    const polar = (i: number, q: number) => {
      const s = axes[q], d = sub(pt(i), s.c), e2 = cross(s.t, carried[q]), x = dot(d, carried[q]), y = dot(d, e2)
      return { a: Math.atan2(y, x), r: Math.hypot(x, y) }
    }
    let phase = 0
    if (mA && mB) {
      const pairs: { d: number; gap: number; a: number; ra: number; b: number; rb: number }[] = []
      for (const i of mA) for (const j of mB) {
        const pa = polar(i, 0), pb = polar(j, axes.length - 1)
        pairs.push({ d: Math.abs(wrap(pb.a - pa.a)), gap: len(sub(pt(i), pt(j))), a: pa.a, ra: pa.r, b: pa.a + wrap(pb.a - pa.a), rb: pb.r })
      }
      // Ties: within 1e-4 rad (a symmetric node's mouths tie, short of rounding).
      const dMin = Math.min(...pairs.map(q => q.d))
      const best = pairs.filter(q => q.d <= dMin + 1e-4).sort((x, y) => x.gap - y.gap)[0]
      phase = Math.atan2(best.ra * Math.sin(best.a) + best.rb * Math.sin(best.b), best.ra * Math.cos(best.a) + best.rb * Math.cos(best.b))
    } else if (mA || mB) {
      const q = mA ? 0 : axes.length - 1, angles = (mA ?? mB)!.map(i => polar(i, q).a).sort((x, y) => x - y)
      const off = angles.map((a, k) => a - step * k)
      phase = off.reduce((acc, o) => acc + off[0] + wrap(o - off[0]), 0) / off.length
    }
    // Each ring's first point:
    //  - at a point of the curve that bends, along the bend;
    //  - a node's loop next to such a point: halfway between the mouth and that point's ring, from the mouth's point and
    //    the ring's nearest each other as seen along the tube (between());
    //  - otherwise the first ring takes the turn the mouths set, and the rest the ring before's, carried on without twist.
    const firsts: V3[] = []
    const rho = (s: Station) => strutSize * ringRadius(m, s.r)
    const bentRing = (k: number) => { const s = st[k]; return s?.bend ? ringPts(s.c, s.t, s.bend, m, rho(s), s.mitre) : null }
    const beside = (q: number, d: number) => { let k = q + d; while (st[k]?.fill) k += d; return bentRing(k) }
    st.forEach((s, q) => {
      if (s.bend) { firsts.push(s.bend); return }
      const next = s.loop === 'A' ? beside(q, 1) : s.loop === 'B' ? beside(q, -1) : null
      if (next) { const mouth = (s.loop === 'A' ? mA : mB)!.map(pt); firsts.push(s.loop === 'A' ? between(s.c, s.t, mouth, next) : between(s.c, s.t, next, mouth)); return }
      if (!q) { const e2 = cross(s.t, frames[0]); firsts.push(unit(add(add([0, 0, 0], frames[0], Math.cos(phase)), e2, Math.sin(phase)))); return }
      const a = st[q - 1], v1x = sub(s.c, a.c), c1 = dot(v1x, v1x)
      let r = firsts[q - 1], tl = a.t
      if (c1 > 1e-18) { r = reflect(r, v1x, c1); tl = reflect(tl, v1x, c1) }
      const v2 = sub(s.t, tl), c2 = dot(v2, v2)
      if (c2 > 1e-18) r = reflect(r, v2, c2)
      firsts.push(unit(add(r, s.t, -dot(r, s.t))))
    })
    const rings = st.map((s, q) => ring(s.c, s.t, firsts[q], m, rho(s), s.mitre))
    // Bands: start mouth to the first ring, ring to ring, last ring to the end mouth; mouths joined directly when there's
    // no ring between them.
    const seq: number[][] = []
    if (mA) seq.push(mA)
    seq.push(...rings)
    if (mB) seq.push([...mB].reverse())
    // A mouth's band is measured round its node's own vein.
    for (let q = 0; q + 1 < seq.length; q++) band(seq[q], seq[q + 1], mA && q === 0 ? axes[0] : mB && q === seq.length - 2 ? { c: X[v1], t: axes[axes.length - 1].t } : undefined)
    // Tips.
    for (const [isTip, rg, tip, out] of [[!mA, rings[0], X[v0], -1], [!mB, rings[rings.length - 1], X[v1], 1]] as const) {
      if (!isTip || !rg || caps === 'none') continue
      const s = out < 0 ? st[0] : st[st.length - 1], dir = add([0, 0, 0], s.t, out), rs = strutSize * s.r
      const ordered = out < 0 ? [...rg].reverse() : rg
      const fe = options.flatEnds, flatHere = !!fe && Array.from({ length: fe.length / 3 }, (_, i) => i).some(i => Math.abs(fe[i * 3] - tip[0]) < 1e-6 && Math.abs(fe[i * 3 + 1] - tip[1]) < 1e-6 && Math.abs(fe[i * 3 + 2] - tip[2]) < 1e-6)
      if (caps === 'flat' || flatHere) { faces.push([...ordered]); ordered.forEach((i, k) => creases.push(i, ordered[(k + 1) % ordered.length])); continue }
      // A round cap: a ring as wide as the tip's, 0.375 r past it, and a fan to a point (1.975 − 0.075 m) r past it.
      const capRing = ordered.map(i => P(add(pt(i), dir, 0.375 * rs)))
      band(ordered, capRing)
      const apex = P(add(tip, dir, (1.975 - 0.075 * ordered.length) * rs))
      for (let k = 0; k < capRing.length; k++) { faces.push([capRing[k], capRing[(k + 1) % capRing.length], apex]); triangles++ }
    }
  }
  // A flat cap's rim is a crease, as in Rhino: the cap stays flat and its rim sharp.
  const net: PolyNet = { positions: Float64Array.from(positions), faces, ...(caps === 'none' ? { open: true } : {}), ...(creases.length ? { creases } : {}) }
  return { net, stats: { nodes, tubes: runs.length, triangles, faces: faces.length, rings: ringCounts } }
}

export function multiPipe(segs: Float64Array, options: MultiPipeOptions = {}): { net: QuadNet; stats: MultiPipeStats } {
  const { net, stats } = multiPipeCage(segs, options)
  return { net: polySubdivide(net), stats }
}
