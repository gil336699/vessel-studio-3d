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
//
// Where forks crowd, two rules keep the bands from a branch's face to its first ring from passing through other tubes.
// A vein too short to clear both tubes it joins, at a fork where it runs on straighter into one of the two veins there
// than they run through each other, runs on into that one: it is no bridge with its one ring inside both tubes. And a
// branch that leaves its tube where that tube is still inside the tube it leaves in turn, so far in that its face would
// sit PUSH of its radii or more along from its fork, grows out of that tube instead, its first ring clear of both.
import type { MeshData } from './mesh'
import { multiPipe, type MultiPipeOptions } from './multipipe'
import { creaseNeighbours } from './polysub'
import { SPLINE_FIT, splineCurves } from './splinecurves'

// The radius of a long tube's limit surface over the radius of its square rings: between 0.648 (at a face's middle) and
// 0.667 (at a ring's corner); this middle value keeps the width within 1.5 %.
export const RING_LIMIT = 0.6574
// The same for 6-point rings.
export const RING_LIMIT6 = 0.832

// open: the net has open rims (Cap type None), which subdivide and limitPositions treat as boundaries.
// creases: sharp edges (pairs of point indices), as a flat cap's rim: each side ends on the crease as on an open rim,
// and the net stays closed.
export type QuadNet = { positions: Float64Array; quads: Uint32Array; open?: boolean; creases?: Uint32Array }
export type PipeStats = {
  // Tubes, and the branches grown out of another tube's side.
  limbs: number; branches: number
  // Twigs wholly inside the tube they leave (the tube covers them), and branches that took a face beside the one that
  // looks straight at them because another branch had it.
  inside: number; beside: number
  // Twigs too short to clear their tube but sticking out of it: bumps grown out of a face of the tube, as the solid skin
  // shows them; and the rare one whose tip is on the tube's centre line, a capped tube of its own from its fork,
  // overlapping the tube.
  bumps: number; stubs: number
  // Branch ends that found no face free on their tube: they start at their own fork, inside the tube, instead.
  loose: number
  // Bends sharper than Kink angle, turned at a mitred ring.
  kinks: number
  // Forks built with shared seams (Forks: Shared): three tubes of like width meeting with room round them.
  seams: number
}

type V3 = [number, number, number]
const QUARTER = Math.PI / 2
// A branch at least this share of its tube's width grows out of a whole face.
const FULL = 0.5
// A branch whose face would sit this many of its radii along its tube from its fork, past that tube's first ring (where
// the tube is still inside the tube it leaves), grows out of that tube instead.
const PUSH = 4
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
    else if (hi - lo < this.total) {
      i0 = this.locate(lo)[0]; count = ((this.locate(hi)[0] - i0 + m) % m) + 1
      // A window nearly the whole way round a loop can end in the segment it starts in: it covers them all.
      const end = i0 + count, covered = end <= m ? this.S[end] - this.S[i0] : this.total - this.S[i0] + this.S[end - m]
      if (covered < hi - lo) { i0 = 0; count = m }
    }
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
// the direction it leaves in, its own radius, how far along itself it clears the tube (and whether it ever does), and
// the face cut for it.
type Attach = {
  limb: number; atStart: boolean; host: number; s: number; dir: V3; rs: number; clear: number; cleared: boolean
  inner: number[] | null
  // Tubes it was moved off, which its ring must clear too, each with the stretch of it to look along.
  also?: { host: number; lo: number; hi: number }[]
}
// mitre: a ring at a kink, in the plane halfway between its two legs, stretched by k across the bend (along n) so the
// tube keeps its width round the corner.
type Station = { x: number; c: V3; t: V3; rho: number; R: number; r: V3; phi: number; mitre?: { n: V3; k: number } }
type Limb = {
  verts: number[]; edges: number[]; closed: boolean; path: Path
  start: Attach | null; end: Attach | null; capStart: boolean; capEnd: boolean
  // Ends that are a vein's free end (a tip or a root), closed as Cap type says. Other capped ends always close round.
  openStart: boolean; openEnd: boolean
  hosted: Attach[]; dropped: boolean
  // A twig too short to clear its tube: one ring just outside the face it grows out of, then its cap, as a bump.
  bump: { c: V3; t: V3 } | null
  stations: Station[]; rings: number[][]; done: 0 | 1 | 2
  // Faces of this tube with a branch's face inset into them: key interval * 4 + side.
  cut: Map<number, number[]>
  // Ends at a shared-seam fork, if any.
  seamStart: SeamEnd | null; seamEnd: SeamEnd | null
  // A twig that clears its tube only just short of its tip: mostly inside it.
  short?: boolean
}

// A shared-seam fork (Forks: Shared): its two poles, above and below its plane, and a seam point between each two
// neighbouring branches; for each branch (by its edge out of the fork), its ring of those points (indices into
// [up, down, seam 0, seam 1, seam 2]), anticlockwise round its way out, and how far along it its first ring sits.
type SeamFork = { up: V3; down: V3; seams: V3[]; pts?: V3[]; hubs?: number[]; branches: { e: number; idx: number[]; x: number; ring: number[] }[] }
// A limb's end at a shared-seam fork: the fork's ring it meets, anticlockwise round the limb's own way (from start to
// end), and how far along the limb its first ring sits.
type SeamEnd = { fork: SeamFork; branch: SeamFork['branches'][number]; ring: number[]; x: number }

// For tests and probes: which limb, and which part of it, made each quad.
export type PipeTrace = { limb: number[]; part: string[]; why?: string[]; limbs?: { closed: boolean; start: number; end: number; verts: number; at: number[][] }[]; seams?: number[][] }
// joint: Joint size, 0 to 1: how far out a branch's first ring sits past where it clears its tube, as MultiPipe's
// EndOffset sets its first loop. 0, the tightest, leaves 0.4 of the branch's radius; 1 leaves 2, for a long soft blend.
// The branch still grows out of its tube where it clears it at 0, and its ring moves out along it, at most as far as
// the room added and never past its tip: so a branch leaving at a shallow angle, which runs beside its tube a long way,
// isn't merged into it for longer, and a twig never becomes a bump.
// (The tubes' widths are the veins' own: MultiPipe's Node, Strut and End size are a width rule, in lib/view.)
// segment: how far apart the rings are along each tube, in mm, as MultiPipe's Segment. 0 is Auto: about a tube's
// width apart, between 0.8 and 3 of the veins' segments.
// kink: in degrees, a bend sharper than this turns at a mitred ring, rather than in a smooth curve; 180 is never.
// cap: how a vein's tip is closed: round, flat, or none (left open, to join it to something else in CAD).
// fit: rings moved so the smooth surface runs through the veins' centre lines, rather than cutting inside bends.
// forks: how forks are built. graft: the straightest pair runs through and the other vein grows out of its side, as
// above. seam: a fork of three veins of like width with room round it is built as the vessel papers build a
// bifurcation (Moriconi 2022, Ghaffari 2017): the three tubes end at it, and their last rings share their points, two
// poles above and below the fork's plane and a seam point between each two neighbouring branches. Other forks graft.
// node: Node smoothing, 0 to 1, for shared-seam forks: each seam in a gap narrower than a straight line moves out past
// where its two tubes meet, by up to half that far again in the narrowest gaps, filling the crotch.
// rhino: the whole net built as Rhino's MultiPipe (the Grasshopper component) builds it (lib/multipipe), with Joint size
// as its EndOffset, Segment (0 none), Kink angle and Cap type; Fit, Ring points, Round joints and Node smoothing don't
// apply.
export type CapType = 'round' | 'flat' | 'none'
export type ForkStyle = 'graft' | 'seam' | 'node' | 'rhino'
// round: Round joints. A branch at least half its tube's width grows out of a whole face, which is as wide as the tube's
// ring side but, by default, only as long as the branch is wide: a wide, short face, so the branch's tube starts flat
// along its trunk. With Round joints the face is as long as it is wide, a square, and the tube starts round. It takes
// more of the trunk, so crowded branches cross a little more (+2.5 % over 17 saved networks).
// rhino: Forks: Rhino's own settings, MultiPipe's (Grasshopper) inputs. sizes: where NodeSize comes from: veins, each
// point its own width (SizePoints at every point); one, NodeSize everywhere; gradient, two SizePoints at the network's
// a SizePoint at every point, sized evenly from `from` at the network's start along axis to `to` at its end (two
// SizePoints alone would split the network in two, as MultiPipe spreads them). kink in radians, as MultiPipe's.
// curves: the veins as grown, or a spline through them with points `spacing` tube radii apart (lib/splinecurves).
export type RhinoPipe = { sizes: 'veins' | 'one' | 'gradient'; nodeSize: number; axis: 'x' | 'y' | 'z'; from: number; to: number; endOffset: number; strutSize: number; segment: number; kink: number; cubeFit: number; curves: 'grown' | 'spline'; spacing: number }
export const RHINO_PIPE: RhinoPipe = { sizes: 'veins', nodeSize: 0.5, axis: 'x', from: 0.5, to: 1, endOffset: 1, strutSize: 1, segment: 0, kink: 0.6, cubeFit: 0, curves: 'spline', spacing: SPLINE_FIT.spacing }
// ends: points [x, y, z, …] where the vessel comes in through the model's skin (the roots' entry points). A vein ending
// at one ends flat there, flush with the skin, even with Cap type Round, so its tube doesn't bulge out of the model.
export type PipeOptions = { joint?: number; segment?: number; kink?: number; cap?: CapType; fit?: boolean; forks?: ForkStyle; node?: number; round?: boolean; ring?: 4 | 6; rhino?: RhinoPipe; ends?: number[] }
// Whether a point is one of the ends (to 1e-6 mm: the view never moves entry points).
export const isEnd = (ends: ArrayLike<number> | undefined, x: number, y: number, z: number) => {
  if (!ends) return false
  for (let i = 0; i + 2 < ends.length; i += 3) if (Math.abs(ends[i] - x) < 1e-6 && Math.abs(ends[i + 1] - y) < 1e-6 && Math.abs(ends[i + 2] - z) < 1e-6) return true
  return false
}
// MultiPipe's inputs for a network from Forks: Rhino's settings: the gradient's SizePoints at every point.
export function rhinoOptions(segs: Float64Array, rhino: RhinoPipe, cap: CapType): MultiPipeOptions {
  const base: MultiPipeOptions = { endOffset: rhino.endOffset, strutSize: rhino.strutSize, segment: rhino.segment, kink: rhino.kink, cubeFit: rhino.cubeFit, caps: cap }
  if (rhino.sizes === 'one') return { ...base, nodeSize: rhino.nodeSize }
  if (rhino.sizes !== 'gradient') return base
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (let s = 0; s + 7 < segs.length; s += 8) for (const o of [0, 3]) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], segs[s + o + a]); hi[a] = Math.max(hi[a], segs[s + o + a]) }
  const ax = { x: 0, y: 1, z: 2 }[rhino.axis], span = Math.max(1e-9, hi[ax] - lo[ax])
  const seen = new Set<string>(), points: number[] = [], sizes: number[] = []
  for (let s = 0; s + 7 < segs.length; s += 8) for (const o of [0, 3]) {
    const key = `${segs[s + o]},${segs[s + o + 1]},${segs[s + o + 2]}`
    if (seen.has(key)) continue
    seen.add(key); points.push(segs[s + o], segs[s + o + 1], segs[s + o + 2])
    sizes.push(rhino.from + ((rhino.to - rhino.from) * (segs[s + o + ax] - lo[ax])) / span)
  }
  return { ...base, sizePoints: { points, sizes } }
}
// The curves Forks: Rhino gives MultiPipe: as grown, or splined with points spaced to the tube MultiPipe will build there
// (its NodeSize, the gradient's size or the vein's own, times StrutSize).
export function rhinoCurves(segs: Float64Array, rhino: RhinoPipe): Float64Array {
  if (rhino.curves !== 'spline') return segs
  const strut = rhino.strutSize
  let size = (_p: number[], r: number) => r * strut
  if (rhino.sizes === 'one') size = () => rhino.nodeSize * strut
  else if (rhino.sizes === 'gradient') {
    const ax = { x: 0, y: 1, z: 2 }[rhino.axis]
    let lo = Infinity, hi = -Infinity
    for (let s = 0; s + 7 < segs.length; s += 8) for (const o of [0, 3]) { lo = Math.min(lo, segs[s + o + ax]); hi = Math.max(hi, segs[s + o + ax]) }
    const span = Math.max(1e-9, hi - lo)
    size = p => (rhino.from + ((rhino.to - rhino.from) * (p[ax] - lo)) / span) * strut
  }
  return splineCurves(segs, { spacing: rhino.spacing, turn: SPLINE_FIT.turn, kink: rhino.kink }, size)
}
// A shared-seam fork's veins: the thinnest at least this share of the widest.
export const SEAM_BALANCE = 0.6
// A node patch's veins all leave at least this far apart (radians), the thinnest at least NODE_BALANCE of the widest.
export const nodeApart = () => (Number(globalThis.process?.env?.NODE_APART ?? 40) * Math.PI) / 180
export const NODE_BALANCE = Number(globalThis.process?.env?.NODE_BALANCE ?? 0.5)
export const jointRoom = (joint = 0) => 0.4 + 1.6 * Math.min(1, Math.max(0, joint))

export function pipeNet(segs: Float64Array, trace?: PipeTrace, options: PipeOptions = {}): { net: QuadNet; stats: PipeStats } {
  if (options.forks === 'rhino') {
    const rp = options.rhino ?? RHINO_PIPE, curves = rhinoCurves(segs, rp)
    const { net, stats } = multiPipe(curves, { ...rhinoOptions(curves, rp, options.cap ?? 'round'), ...(options.ends?.length ? { flatEnds: options.ends } : {}) })
    return { net, stats: { limbs: stats.tubes, branches: 0, inside: 0, beside: 0, bumps: 0, stubs: 0, loose: 0, kinks: 0, seams: 0 } }
  }
  // A first look finds the short bridges that run on into a vein at a fork instead; then the net is built.
  const paired = new Map<number, [number, number]>()
  build(segs, undefined, options, paired, true)
  if (trace && paired.size) (trace.why ??= []).push(`${paired.size} short bridges run on through their forks`)
  return build(segs, trace, options, paired, false)!
}

// paired: forks whose pair of veins that runs through is set. look: only find the short bridges to pair, into paired.
function build(segs: Float64Array, trace: PipeTrace | undefined, options: PipeOptions, paired: Map<number, [number, number]>, look: boolean): { net: QuadNet; stats: PipeStats } | null {
  const jointGap = jointRoom(options.joint)
  // Ring points: 4 (square rings) or 6 (finer, rounder rings). A branch's whole-face opening is W faces of a stretch
  // side by side, so its ring has as many points as the tube's: one face of a square ring, two of a hexagon.
  const N = options.ring === 6 ? 6 : 4, STEP = (2 * Math.PI) / N, W = N / 2 - 1, RL = N === 6 ? RING_LIMIT6 : RING_LIMIT
  const IDX = Array.from({ length: N }, (_, k) => k)
  // The chord of a whole-face opening, in ring radii: √2 for one face of a square, √3 for two of a hexagon.
  // With 4 points, 1.18.0's own 1.41, so Ring points 4 builds exactly as it did.
  const CHORD = N === 4 ? 1.41 : 2 * Math.sin((W * Math.PI) / N)
  const capType: CapType = options.cap ?? 'round', fitRings = options.fit === true
  // Kink angle as the cosine of the turn between a point's two segments: a turn sharper than it is a kink. A hairpin
  // sharper than MAX_KINK can't be mitred, and flows round.
  const kinkCos = Math.cos((Math.min(180, Math.max(0, options.kink ?? 180)) * Math.PI) / 180), MAX_KINK = Math.cos((135 * Math.PI) / 180)
  // The graph: segment ends welded where they meet exactly, as the veins share their points.
  const ids = new Map<string, number>()
  const X: number[] = [], Y: number[] = [], Z: number[] = []
  const vert = (o: number) => {
    const k = `${segs[o]},${segs[o + 1]},${segs[o + 2]}`
    let v = ids.get(k)
    if (v === undefined) { v = X.length; ids.set(k, v); X.push(segs[o]); Y.push(segs[o + 1]); Z.push(segs[o + 2]) }
    return v
  }
  // A vein's open end: Cap type's, but flat where the vessel comes in through the model's skin (ends), so its tube stops
  // there rather than bulging out of the model.
  const flushAt = (v: number) => isEnd(options.ends, X[v], Y[v], Z[v])
  const endCap = (v: number): CapType => (capType === 'round' && flushAt(v) ? 'flat' : capType)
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
  // Segment: the rings' spacing along each tube, if it's set; never under a fifth of a vein's segment.
  const spacing = options.segment && options.segment > 0 ? Math.max(options.segment, 0.2 * seg) : 0

  // Shared-seam forks (Forks: Shared): a fork of three veins of like width, its branches not near its poles, with room
  // along each vein for its ring: half the vein to the next fork, or the vein less a ring and its cap to a tip.
  const seamForks = new Map<number, SeamFork>()
  if ((options.forks === 'seam' && N === 4) || options.forks === 'node') {
    const node = Math.min(1, Math.max(0, options.node ?? 0)), joint = Math.min(1, Math.max(0, options.joint ?? 0))
    // Along a vein from a fork, through points of two veins: its points, its length, and whether it ends at a tip.
    const walk = (v: number, e0: number) => {
      const P: V3[] = [pos(v)], edges = [e0]
      let cur = other(e0, v), edge = e0, L = len(sub(pos(cur), pos(v)))
      P.push(pos(cur))
      while (inc[cur].length === 2 && L < 64 * seg) {
        const f = inc[cur][0] === edge ? inc[cur][1] : inc[cur][0], nx = other(f, cur)
        if (nx === v) break
        L += len(sub(pos(nx), pos(cur))); P.push(pos(nx)); cur = nx; edge = f; edges.push(f)
      }
      return { P, L, tip: inc[cur].length === 1, edges, end: cur }
    }
    const along = (P: V3[], d: number): V3 => {
      for (let i = 0; i + 1 < P.length; i++) {
        const l = len(sub(P[i + 1], P[i]))
        if (d <= l || i + 2 === P.length) return addS(P[i], sub(P[i + 1], P[i]), l > 0 ? Math.min(1, d / l) : 0)
        d -= l
      }
      return P[P.length - 1]
    }
    // The veins in a grid, to find the tubes near a point.
    const cellSize = 4 * seg, cells = new Map<string, number[]>()
    const cellOf = (p: V3) => p.map(x => Math.floor(x / cellSize))
    for (let e = 0; e < E; e++) {
      const a = pos(ea[e]), b = pos(eb[e]), rr = Math.max(ra[e], rb[e]) / RL
      const lo = cellOf([Math.min(a[0], b[0]) - rr, Math.min(a[1], b[1]) - rr, Math.min(a[2], b[2]) - rr]), hi = cellOf([Math.max(a[0], b[0]) + rr, Math.max(a[1], b[1]) + rr, Math.max(a[2], b[2]) + rr])
      for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
        const key = `${i},${j},${k}`, list = cells.get(key)
        if (list) list.push(e); else cells.set(key, [e])
      }
    }
    // How far a point is inside the nearest tube not among `own`, as a share of that tube's ring radius (0 clear).
    const into = (p: V3, own: Set<number>) => {
      const c = cellOf(p)
      let worst = 0
      for (const e of cells.get(`${c[0]},${c[1]},${c[2]}`) ?? []) {
        if (own.has(e)) continue
        const a = pos(ea[e]), ab = sub(pos(eb[e]), a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
        const rr = (ra[e] + (rb[e] - ra[e]) * t) / RL, d = len(sub(p, addS(a, ab, t)))
        if (d < rr) worst = Math.max(worst, 1 - d / rr)
      }
      return worst
    }
    // Node patches (Forks: Node): a fork of three or more veins, all leaving at least NODE_APART from each other and of
    // like width (NODE_BALANCE), not four or more in one plane, with room and clear of other tubes as a shared fork
    // must be. The directions its veins leave in split the sphere round it into cells (a spherical Voronoi diagram,
    // from their convex hull), one a vein; each vein's last ring is its cell: the cell's corners (where three or more
    // veins meet) and the midpoints of its sides (where two meet), so the tubes share their points edge to edge and the
    // node has no faces of its own. A shared-seam fork is the three-vein case.
    const nodeFork = (v: number) => {
      const k = inc[v].length
      if (k < 3 || paired.has(v)) return
      const r = inc[v].map(e => radiusAt(e, v)), R = r.map(x => x / RL)
      if (Math.min(...r) < NODE_BALANCE * Math.max(...r)) return
      const o = pos(v), w = inc[v].map(e => walk(v, e))
      const d = w.map((x, i) => unit(sub(along(x.P, Math.min(x.L / 2, Math.max(seg, 1.5 * r[i]))), o)))
      for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) if (dot(d[i], d[j]) > Math.cos(nodeApart())) return
      let n: V3 = [0, 0, 0]
      for (let i = 0; i < k && len(n) < 1e-6; i++) for (let j = i + 1; j < k; j++) { const x = cross(d[i], d[j]); if (len(x) > 0.2) { n = unit(x); break } }
      const planar = d.every(x => Math.abs(dot(x, n)) < 0.2)
      // Four or more in one plane: two poles, a star point each side, as MultiPipe builds a flat node. (env NODE_FLAT=0: graft.)
      if (planar && k > 3 && globalThis.process?.env?.NODE_FLAT === '0') return
      // The cells' corners: each face of the hull (all directions on one side of it), its normal away from them.
      const corners: V3[] = [], cellCorners: Set<number>[] = d.map(() => new Set())
      const cornerId = (c: V3) => { let i = corners.findIndex(q => len(sub(q, c)) < 1e-6); if (i < 0) { i = corners.length; corners.push(c) } return i }
      for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) for (let c = b + 1; c < k; c++) {
        const nn = cross(sub(d[b], d[a]), sub(d[c], d[a]))
        if (len(nn) < 1e-9) continue
        const u = unit(nn), side = d.map(x => dot(u, sub(x, d[a])))
        const lo = side.every(q => q <= 1e-7), hi = side.every(q => q >= -1e-7)
        for (const [ok, dir] of [[lo, u], [hi, addS([0, 0, 0], u, -1)]] as const) if (ok) { const id = cornerId(dir); cellCorners[a].add(id); cellCorners[b].add(id); cellCorners[c].add(id) }
      }
      // Its sides: two cells sharing two corners, each side's midpoint where the two veins meet, pushed out by Node
      // smoothing in narrow gaps as a shared fork's seams are.
      const sides: { i: number; j: number; a: number; b: number; dir: V3 }[] = []
      for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) {
        const both = [...cellCorners[i]].filter(q => cellCorners[j].has(q))
        if (both.length < 2) continue
        let a = both[0], b = both[1], far = -1
        for (const x of both) for (const y of both) if (x < y && len(sub(corners[x], corners[y])) > far) { far = len(sub(corners[x], corners[y])); a = x; b = y }
        let mid = addS(corners[a], corners[b], 1)
        if (len(mid) < 1e-6) mid = addS(d[i], d[j], 1)
        sides.push({ i, j, a, b, dir: unit(mid) })
      }
      if (cellCorners.some(c => c.size < 2)) return
      const pts: V3[] = corners.map((c, q) => { const cells = d.map((_, i) => i).filter(i => cellCorners[i].has(q)); return addS(o, c, cells.reduce((m, i) => m + R[i], 0) / cells.length) })
      const sideAt = sides.map(sd => {
        const gap = Math.acos(Math.max(-1, Math.min(1, dot(d[sd.i], d[sd.j])))), meetR = Math.max(R[sd.i], R[sd.j]) / Math.sin(gap / 2)
        const most = (0.5 * Math.min(w[sd.i].L, w[sd.j].L)) / Math.max(0.05, Math.cos(gap / 2))
        pts.push(addS(o, sd.dir, Math.min(most, meetR * (1 + 0.5 * node * (1 - gap / Math.PI)))))
        return pts.length - 1
      })
      let roomy = true
      const turns: number[] = []
      const branches = d.map((t, i) => {
        // Its corners and side midpoints, walked round the cell (corner, side, corner, …), then turned to run
        // anticlockwise round its way out.
        const mine = sides.map((sd, q) => ({ ...sd, q })).filter(sd => sd.i === i || sd.j === i)
        const idx: number[] = []
        let at = mine[0]?.a ?? -1
        const left = new Set(mine.map(sd => sd.q))
        while (left.size) {
          const sd = mine.find(x => left.has(x.q) && (x.a === at || x.b === at))
          if (!sd) break
          left.delete(sd.q); idx.push(at, sideAt[sd.q]); at = sd.a === at ? sd.b : sd.a
        }
        if (left.size || idx.length < 4) return { e: inc[v][i], idx: [], x: 0, ring: [] as number[], bad: true }
        // Which way it winds round the vein's way out: the azimuths' steps add to ±2π, as the cell holds that direction.
        const e1 = perp(t), e2 = cross(t, e1), az = (q: number) => { const u = sub(pts[q], o); return Math.atan2(dot(u, e2), dot(u, e1)) }
        let turn = 0
        for (let q = 0; q < idx.length; q++) turn += wrap(az(idx[(q + 1) % idx.length]) - az(idx[q]))
        turns[i] = turn
        const reach = Math.max(...idx.map(q => dot(sub(pts[q], o), t)))
        const x = reach + (0.35 + 0.7 * joint) * R[i]
        if (w[i].tip ? x + 1.2 * R[i] > w[i].L : x > 0.5 * w[i].L) roomy = false
        return { e: inc[v][i], idx, x, ring: [] as number[], bad: false }
      })
      if (!roomy || branches.some(b => b.bad)) return
      // Turn every cell to run the same way: the one whose winding is clearest by its own, then each neighbour so the
      // side they share runs the other way in it.
      const done = new Set<number>(), ref = turns.reduce((m, x, i) => (Math.abs(x) > Math.abs(turns[m]) ? i : m), 0)
      if (turns[ref] < 0) branches[ref].idx.reverse()
      const queue = [ref]; done.add(ref)
      while (queue.length) {
        const i = queue.shift()!, A = branches[i].idx
        for (let q = 0; q < sides.length; q++) {
          const sd = sides[q]
          if (sd.i !== i && sd.j !== i) continue
          const j = sd.i === i ? sd.j : sd.i
          if (done.has(j)) continue
          const B = branches[j].idx, m = sideAt[q], ia = A.indexOf(m), ib = B.indexOf(m)
          if (A[(ia + A.length - 1) % A.length] === B[(ib + B.length - 1) % B.length]) B.reverse()
          done.add(j); queue.push(j)
        }
      }
      const own = new Set<number>()
      for (const x of w) { for (const e of x.edges) own.add(e); for (const e of inc[x.end]) own.add(e) }
      const rings = d.flatMap((t, i) => {
        const c = along(w[i].P, branches[i].x), b1 = perp(t), b2 = cross(t, b1)
        return [0, 1, 2, 3].map(q => addS(addS(c, b1, R[i] * Math.cos(q * QUARTER)), b2, R[i] * Math.sin(q * QUARTER)))
      })
      if ([...pts, ...rings].every(q => into(q, own) < 0.05)) seamForks.set(v, { up: o, down: o, seams: [], pts, hubs: corners.map((_, q) => q), branches })
    }
    for (let v = 0; v < V; v++) {
      if (options.forks === 'node') { nodeFork(v); continue }
      if (inc[v].length !== 3 || paired.has(v)) continue
      const r = inc[v].map(e => radiusAt(e, v)), R = r.map(x => x / RL)
      if (Math.min(...r) < SEAM_BALANCE * Math.max(...r)) continue
      const o = pos(v), w = inc[v].map(e => walk(v, e))
      const d = w.map((x, i) => unit(sub(along(x.P, Math.min(x.L / 2, Math.max(seg, 1.5 * r[i]))), o)))
      const nn = cross(sub(d[1], d[0]), sub(d[2], d[0]))
      if (len(nn) < 1e-9) continue
      const n = unit(nn)
      // Branches all to one side of the fork (a tripod) lie off any plane through it.
      if (Math.abs(dot(d[0], n)) > 0.5) continue
      const e1 = unit(addS(d[0], n, -dot(d[0], n))), e2 = cross(n, e1)
      const ang = d.map(x => Math.atan2(dot(x, e2), dot(x, e1)))
      const order = [0, 1, 2].sort((a, b) => ang[a] - ang[b])
      const seams: V3[] = []
      for (let k = 0; k < 3; k++) {
        const i = order[k], j = order[(k + 1) % 3]
        const gap = Math.min(Math.PI, ang[j] - ang[i] + (k === 2 ? 2 * Math.PI : 0)), mid = ang[i] + gap / 2
        const dir = addS(addS([0, 0, 0], e1, Math.cos(mid)), e2, Math.sin(mid))
        const meet = Math.max(R[i], R[j]) / Math.sin(gap / 2)
        const most = (0.5 * Math.min(w[i].L, w[j].L)) / Math.max(1e-6, Math.cos(gap / 2))
        seams.push(addS(o, dir, Math.min(most, meet * (1 + 0.5 * node * (1 - gap / Math.PI)))))
      }
      const meanR = (R[0] + R[1] + R[2]) / 3, up = addS(o, n, meanR), down = addS(o, n, -meanR)
      const pts = [up, down, ...seams]
      let roomy = true
      const branches = order.map((i, k) => {
        // [up, seam ahead, down, seam behind], turned to run anticlockwise round the branch's way out.
        let idx = [0, 2 + k, 1, 2 + ((k + 2) % 3)]
        const a0 = addS(sub(pts[idx[0]], o), d[i], -dot(sub(pts[idx[0]], o), d[i])), a1 = addS(sub(pts[idx[1]], o), d[i], -dot(sub(pts[idx[1]], o), d[i]))
        if (dot(cross(a0, a1), d[i]) < 0) idx = [idx[0], idx[3], idx[2], idx[1]]
        const reach = Math.max(...idx.map(q => dot(sub(pts[q], o), d[i])))
        const x = reach + (0.35 + 0.7 * joint) * R[i]
        if (w[i].tip ? x + 1.2 * R[i] > w[i].L : x > 0.5 * w[i].L) roomy = false
        return { e: inc[v][i], idx, x, ring: [] as number[] }
      })
      // Its shared points stand clear of every tube but its own three veins and the veins meeting them at their far
      // ends, so the node doesn't reach into a vein passing close by.
      const own = new Set<number>()
      for (const x of w) { for (const e of x.edges) own.add(e); for (const e of inc[x.end]) own.add(e) }
      // So does each branch's first ring: the fork's whole reach is clear of other tubes.
      const rings = order.flatMap((i, k) => {
        const c = along(w[i].P, branches[k].x), t = d[i], b1 = perp(t), b2 = cross(t, b1)
        return [0, 1, 2, 3].map(q => addS(addS(c, b1, R[i] * Math.cos(q * QUARTER)), b2, R[i] * Math.sin(q * QUARTER)))
      })
      if (roomy && [...pts, ...rings].every(q => into(q, own) < 0.05)) seamForks.set(v, { up, down, seams, branches })
    }
  }

  if (trace) trace.seams = [...seamForks.keys()].map(v => pos(v))
  // At each point, the pair of veins that runs through: the straightest, favouring two of a like width. None at a
  // shared-seam fork, whose three tubes end there.
  const thru = new Int32Array(V * 2).fill(-1)
  for (let v = 0; v < V; v++) {
    const es = inc[v]
    if (es.length < 2 || seamForks.has(v)) continue
    const pair = paired.get(v)
    if (pair) { thru[2 * v] = pair[0]; thru[2 * v + 1] = pair[1]; continue }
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
      verts: vs, edges: es, closed, path: null as unknown as Path, start: null, end: null, capStart: false, capEnd: false, openStart: false, openEnd: false,
      hosted: [], dropped: false, bump: null, stations: [], rings: [], done: 0, cut: new Map(), seamStart: null, seamEnd: null,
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
  // Far enough along itself that its joining end is outside the stretch its clearance is measured on.
  const farOnOwnSide = (L: Limb, s: number, atStart: boolean) =>
    (atStart ? s : L.path.total - s) > Math.max(4 * L.path.radius(s) + 7 * seg, L.path.total / 3)
  limbs.forEach((L, id) => {
    if (L.closed) return
    for (const atStart of [true, false]) {
      const v = atStart ? L.verts[0] : L.verts[L.verts.length - 1]
      // At a shared-seam fork, the end meets the fork's ring for its vein.
      const sf = seamForks.get(v)
      if (sf) {
        const e = atStart ? L.edges[0] : L.edges[L.edges.length - 1], b = sf.branches.find(q => q.e === e)!
        const end: SeamEnd = { fork: sf, branch: b, ring: [], x: b.x }
        if (atStart) L.seamStart = end; else L.seamEnd = end
        continue
      }
      const host = hostLimb[v]
      // A limb that ends on its own side (a lasso) joins it there, unless that is near the end that joins: then the
      // face would be its own last ring's, and it is capped.
      if (inc[v].length < 2 || host < 0 || host === id && !farOnOwnSide(L, L.path.S[hostAt[v]], atStart)) {
        if (atStart) L.capStart = true; else L.capEnd = true
        if (inc[v].length < 2) { if (atStart) L.openStart = true; else L.openEnd = true }
        if (trace) (trace.why ??= []).push(`${id} ${atStart ? 'start' : 'end'}: ${inc[v].length < 2 ? 'tip' : host < 0 ? 'no tube through' : 'own side'}`)
        continue
      }
      const H = limbs[host]
      const a: Attach = { limb: id, atStart, host, s: H.path.S[hostAt[v]], dir: [0, 0, 1], rs: 0, clear: 0, cleared: false, inner: null }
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
    const Rs = a.rs / RL, w = Math.max(0.5 * seg, Math.min(2 * seg, 0.5 * Rs))
    a.dir = unit(sub(path.at(along(Math.min(path.total, Math.max(seg, rh)))), path.at(along(0))))
    const W = 4 * Math.max(rh, a.rs) + 3 * seg, lo = a.s - W, hi = a.s + W
    // Joint size's room past the tightest ring, along the branch; and where that ring was, and the last clear one.
    const reach = (jointGap - jointRoom(0)) * a.rs
    let tight = -1, last = -1
    a.cleared = false
    for (let k = 1; ; k++) {
      const d = k * 0.2 * seg
      if (d > path.total) {
        if (tight < 0) return path.total // no ring of it clears the tube
        a.cleared = true
        return last // Joint size would take its ring past its tip: the last clear one
      }
      const c = path.at(along(d)), t = path.tangent(along(d), w)
      const b1 = perp(t), b2 = cross(t, b1)
      let ok = true, clear = true
      for (let q = 0; q < 8 && clear; q++) {
        const p = addS(addS(c, b1, Rs * Math.cos(q * Math.PI / 4)), b2, Rs * Math.sin(q * Math.PI / 4))
        for (const [T, l, h] of [[H, lo, hi] as const, ...(a.also ?? []).map(o => [limbs[o.host], o.lo, o.hi] as const)]) {
          const n = T.path.near(p, l, h)
          if (n.d < n.r + jointGap * a.rs) ok = false
          if (n.d < n.r + jointRoom(0) * a.rs) clear = false
        }
      }
      if (clear) last = d
      if (clear && tight < 0) {
        // The branch grows out of the tube where it leaves it: opposite its first clear ring, facing it. A branch that
        // runs along its tube a while (a shallow one) is merged into the tube till then, as the solid skin merges it.
        tight = d
        const n = H.path.near(c, lo, hi)
        if (!H.closed) n.x = Math.min(H.path.total, Math.max(0, n.x))
        const foot = H.path.at(n.x)
        if (len(sub(c, foot)) > 1e-9) { a.s = n.x; a.dir = unit(sub(c, foot)) }
      }
      if (tight >= 0 && (ok || d >= tight + reach)) { a.cleared = true; return d }
    }
  }
  // Twigs wholly inside the tube they leave are dropped, and the branches they carry move onto that tube.
  const stats: PipeStats = { limbs: 0, branches: 0, inside: 0, beside: 0, bumps: 0, stubs: 0, loose: 0, kinks: 0, seams: 0 }
  const attaches: Attach[] = limbs.flatMap(L => [L.start, L.end].filter((a): a is Attach => a !== null))
  for (const a of attaches) a.clear = clearOf(a)
  const room = (L: Limb) => L.path.total - (L.start ? L.start.clear : L.seamStart ? L.seamStart.x : 0) - (L.end ? L.end.clear : L.seamEnd ? L.seamEnd.x : 0)
  // A twig is inside its tube when every point of it, with its own radius, is.
  const inside = (L: Limb) => {
    const a = L.start!, H = limbs[a.host], rh = H.path.radius(a.s)
    const W = 4 * Math.max(rh, a.rs) + 3 * seg + L.path.total
    return L.path.P.every((p, i) => {
      const n = H.path.near(p, a.s - W, a.s + W)
      const r = i < L.path.r0.length ? L.path.r0[i] : L.path.r1[i - 1]
      return n.d + r <= 1.02 * n.r
    })
  }
  // A twig that sticks out of its tube but never clears it grows out of the face that looks at its tip, as a bump: one
  // ring a little outside that face, then its cap. One whose tip is on the tube's centre line is a capped tube of its
  // own from its fork instead, overlapping the tube.
  const bumpOf = (L: Limb, id: number) => {
    const a = L.start!, H = limbs[a.host], tip = L.path.at(L.path.total)
    const W = 4 * Math.max(H.path.radius(a.s), a.rs) + 3 * seg + L.path.total
    const n = H.path.near(tip, a.s - W, a.s + W)
    if (!H.closed) n.x = Math.min(H.path.total, Math.max(0, n.x))
    const foot = H.path.at(n.x), out = sub(tip, foot), rh = H.path.radius(n.x)
    if (len(out) < 1e-6 * seg) {
      if (trace) (trace.why ??= []).push(`${id} stub of ${a.host}`)
      L.start = null; L.capStart = true; stats.stubs++
      return
    }
    // The middle of a tube's face is 1.0757 of its radius from the centre line: the ring sits 0.8 of the twig's radius
    // beyond it (or at the tip, if that's further), three quarters as wide as the twig, so the bump rises steeply from
    // the face rather than folding back into the tube; it ends about 0.2 mm past the vein’s tip.
    a.s = n.x; a.dir = unit(out)
    L.bump = { c: addS(foot, a.dir, Math.max(len(out), (N === 4 ? 1.0757 : Math.cos(Math.PI / N) / RL) * rh + 0.8 * a.rs)), t: a.dir }
    if (trace) (trace.why ??= []).push(`${id} bump of ${a.host}`)
  }
  const order = limbs.map((_, i) => i)
  let changed = true
  while (changed) {
    changed = false
    for (const id of order) {
      const L = limbs[id]
      // Only twigs (a branch start and a free tip): a bridge between two tubes always stays, so nothing it holds on
      // to comes loose. An end at a shared-seam fork is no tip.
      if (L.dropped || L.closed || !L.start || L.end || L.seamEnd || L.bump || room(L) > 0.25 * seg) continue
      if (inside(L)) { L.dropped = true; stats.inside++ } else {
        // It sticks out. A twig that clears its tube just short of its tip stays a branch: a ring where it clears, and a
        // cap at its tip. One that never clears it is a bump, with one ring and no face for a branch of its own.
        if (L.start.cleared) { L.short = true; if (trace) (trace.why ??= []).push(`${id} short of ${L.start.host}`); continue }
        bumpOf(L, id)
        if (!L.bump) continue
      }
      changed = true
      // Its own branches now grow out of the tube it left, where it left it.
      for (const a of attaches) if (a.host === id && !limbs[a.limb].dropped) {
        limbs[a.limb].bump = null // a bump on it is placed again on its new tube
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
  // A branch that leaves its tube short of that tube's first ring (or past its last), where the tube is still inside the
  // tube it leaves, would have its face moved along its tube past that ring, and its band from there back to its own
  // ring would pass through the tube. So far in that the face would sit PUSH of its radii along, it grows out of that
  // tube instead, from where its fork is nearest it, and its ring clears both. (Nearer in, the face moves.) Never back
  // onto a tube it left, nor off a bridge too short to clear its tubes, whose one ring sits in its middle.
  for (let pass = 0; pass < 6; pass++) {
    let moved = false
    for (const a of attaches) {
      const L = limbs[a.limb], H = limbs[a.host]
      if (!live(a) || L.dropped || H.dropped || H.closed || L.bump) continue
      if (H.start && H.end && H.start.clear + H.end.clear > H.path.total) continue
      const Rs = a.rs / RL, Rh = H.path.radius(a.s) / RL, need = Math.max(0.6 * seg, Rs >= FULL * Rh ? CHORD * (options.round ? Math.max(Rs, Rh) : Rs) : 1.86 * Rs)
      const h = H.start && a.s < H.start.clear && H.start.clear + need / 2 - a.s >= PUSH * a.rs ? H.start
        : H.end && a.s > H.path.total - H.end.clear && a.s - (H.path.total - H.end.clear - need / 2) >= PUSH * a.rs ? H.end : null
      if (!h || h.host === a.limb || limbs[h.host].dropped || a.also?.some(o => o.host === h.host)) continue
      // Not onto the tube its other end joins: with both its ends on one tube, a bridge can find no face for either.
      const far = a.atStart ? L.end : L.start
      if (far?.host === h.host) continue
      const T = limbs[h.host], fork = L.path.at(a.atStart ? 0 : L.path.total)
      const W = 4 * Math.max(T.path.radius(h.s), h.rs) + 3 * seg + h.clear
      const onT = T.path.near(fork, h.s - W, h.s + W), onH = H.path.near(fork, a.s - W, a.s + W)
      const Wh = 4 * Math.max(H.path.radius(onH.x), a.rs) + 3 * seg
      ;(a.also ??= []).push({ host: a.host, lo: onH.x - Wh, hi: onH.x + Wh })
      if (trace) (trace.why ??= []).push(`${a.limb} ${a.atStart ? 'start' : 'end'}: moved off ${a.host} onto ${h.host}`)
      a.host = h.host; a.s = T.closed ? onT.x : Math.min(T.path.total, Math.max(0, onT.x)); a.clear = clearOf(a)
      moved = true
    }
    if (!moved) break
  }
  if (look) {
    // A bridge too short to clear both its tubes keeps one ring in its middle, inside them. Where it runs on straighter
    // into one of the two veins at its fork than they run through each other, it runs on into that one instead.
    for (const L of limbs) {
      if (L.closed || L.dropped || !L.start || !L.end || L.start.clear + L.end.clear <= L.path.total) continue
      let best: { v: number; pair: [number, number]; score: number } | null = null
      for (const atStart of [true, false]) {
        const v = atStart ? L.verts[0] : L.verts[L.verts.length - 1], e = atStart ? L.edges[0] : L.edges[L.edges.length - 1]
        const t0 = thru[2 * v], t1 = thru[2 * v + 1]
        if (t0 < 0 || t1 < 0 || paired.has(v)) continue
        const p = pos(v), d = unit(sub(pos(other(e, v)), p))
        const now = (1 - dot(unit(sub(pos(other(t0, v)), p)), unit(sub(pos(other(t1, v)), p)))) / 2
        for (const t of [t0, t1]) {
          const score = (1 - dot(d, unit(sub(pos(other(t, v)), p)))) / 2
          if (score > now && (!best || score > best.score)) best = { v, pair: [e, t], score }
        }
      }
      if (best) paired.set(best.v, best.pair)
    }
    return null
  }
  stats.bumps = limbs.filter(L => L.bump && L.start && !L.dropped).length
  for (const a of attaches) if (live(a) && !limbs[a.limb].dropped && !limbs[a.host].dropped) limbs[a.host].hosted.push(a)
  for (const a of attaches) if (live(a) && limbs[a.host].dropped) {
    // A branch whose new tube was also dropped (a chain of twigs inside one tube) caps instead.
    const L = limbs[a.limb]
    if (trace) (trace.why ??= []).push(`${a.limb} ${a.atStart ? 'start' : 'end'}: its tube was dropped`)
    if (a.atStart) { L.start = null; L.capStart = true } else { L.end = null; L.capEnd = true }
  }

  const positions: number[] = []
  const addPoint = (p: V3) => { positions.push(p[0], p[1], p[2]); return positions.length / 3 - 1 }
  // Node patches' hubs (see zip).
  const hubs = new Set<number>()
  const P3 = (i: number): V3 => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]
  // Each shared-seam fork's points, and each of its limbs' rings: anticlockwise round the limb's own way, so an end that
  // arrives at the fork (its way runs into it) takes its branch's ring turned the other way.
  for (const sf of seamForks.values()) {
    const ids = sf.pts ? sf.pts.map(addPoint) : [addPoint(sf.up), addPoint(sf.down), ...sf.seams.map(addPoint)]
    for (const b of sf.branches) b.ring = b.idx.map(k => ids[k])
    if (sf.hubs) for (const k of sf.hubs) hubs.add(ids[k])
    stats.seams++
  }
  for (const L of limbs) {
    if (L.seamStart) L.seamStart.ring = L.seamStart.branch.ring
    if (L.seamEnd) { const q = L.seamEnd.branch.ring; L.seamEnd.ring = [q[0], ...q.slice(1).reverse()] }
  }

  // A limb's rings: stations along it, framed so they don't twist, turned so faces look at their branches.
  const finish = (id: number) => {
    const L = limbs[id]
    if (L.done === 2 || L.dropped) return
    if (L.done === 1) return // a loop of branches growing out of each other: this one starts unaligned
    L.done = 1
    if (L.start && limbs[L.start.host].done === 0) finish(L.start.host)
    // An end that found no face free on its tube starts at its own fork, inside the tube, so it can't float beside it.
    if (L.start && limbs[L.start.host].done === 2 && !L.start.inner) {
      if (trace) (trace.why ??= []).push(`${id} start loose on ${L.start.host}: ${limbs[L.start.host].stations.length} rings, bump ${!!L.bump}`)
      const a = L.start, H = limbs[a.host]
      L.start = null; L.capStart = true
      // A twig (its other end a tip) that carries no branch of its own and is mostly inside the tube it left (its
      // centre line never farther from that tube's than the two radii together, or it cleared its first tube only just
      // short of its tip) would float there as a piece of its own: it is left out, as a twig inside its tube is. A
      // longer one stays, starting inside the tube.
      const W = 4 * Math.max(H.path.radius(a.s), a.rs) + 3 * seg + L.path.total
      const barely = L.path.P.every((p, i) => { const n = H.path.near(p, a.s - W, a.s + W); return n.d <= n.r + (i < L.path.r0.length ? L.path.r0[i] : L.path.r1[i - 1]) })
      if (!L.end && !L.seamEnd && L.openEnd && !L.hosted.length && (barely || L.short)) {
        if (trace) (trace.why ??= []).push(`${id} dropped: no face left for it`)
        L.dropped = true; L.done = 2; stats.inside++
        return
      }
      stats.loose++
    }
    if (L.end && limbs[L.end.host].done === 2 && !L.end.inner) {
      if (trace) (trace.why ??= []).push(`${id} end loose on ${L.end.host}: ${limbs[L.end.host].stations.length} rings`)
      L.end = null; L.capEnd = true; stats.loose++
    }
    const path = L.path
    const R = (x: number) => path.radius(x) / RL
    const h = (x: number) => spacing || Math.min(3 * seg, Math.max(0.8 * seg, R(x)))
    let x0 = L.start ? L.start.clear : L.seamStart ? L.seamStart.x : 0
    let x1 = L.closed ? NaN : path.total - (L.end ? L.end.clear : L.seamEnd ? L.seamEnd.x : 0)
    // A bridge too short to clear both its tubes keeps one ring, in the middle of the overlap; two, a face's length
    // apart, if branches grow out of it.
    if (!L.closed && x1 < x0) { x0 = x1 = Math.min(path.total, Math.max(0, (x0 + x1) / 2)) }
    // A twig that clears its tube only just short of its tip: one ring where it clears, then its cap.
    if (!L.closed && L.start && !L.end && !L.seamEnd && x1 - x0 < 0.1 * seg) x1 = x0
    // Each branch needs a stretch of this tube between two rings for its face.
    const zones: { s: number; L: number; a: Attach[] }[] = []
    for (const a of [...L.hosted].sort((p, q) => p.s - q.s || q.rs - p.rs)) {
      // A branch at least half this tube's width takes a whole face (its edge shared with the next ring, for a smooth
      // crotch); a thinner one a face inset into it.
      const Rs = a.rs / RL, full = Rs >= FULL * R(a.s)
      // A whole face is a side of this tube's square ring wide; with Round joints it's as long too, so the branch's
      // square first ring meets a square and its tube starts round.
      const need = Math.max(0.6 * seg, full ? CHORD * (options.round ? Math.max(Rs, R(a.s)) : Rs) : 1.86 * Rs)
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
    // Kink angle: a bend sharper than it turns at a mitred ring, with a ring on each leg far enough out that its inner
    // corners stay clear of the mitre's. Not where a branch grows out, nor in the stretch merged into the tube this one
    // leaves.
    const kinks: { s: number; L: number; t: V3; n: V3; k: number }[] = []
    if (kinkCos > -1 && !L.bump && end - x0 > 1e-6 * seg) {
      const P = path.P, m = P.length - 1, found: typeof kinks = []
      for (let i = L.closed ? 0 : 1; i < m; i++) {
        const a = sub(P[i], i > 0 ? P[i - 1] : P[m - 1]), b = sub(P[i + 1], P[i])
        if (len(a) < 1e-9 * seg || len(b) < 1e-9 * seg) continue
        const uin = unit(a), uout = unit(b), c = dot(uin, uout)
        if (c >= kinkCos || c < MAX_KINK) continue
        const theta = Math.acos(c), at = path.S[i], Rk = R(at)
        const half = Math.max(0.25 * Rk, 1.15 * Rk * Math.tan(theta / 2))
        found.push({ s: L.closed && at < x0 ? at + path.total : at, L: 2 * half, t: unit(addS(uin, uout, 1)), n: unit(sub(uout, uin)), k: 1 / Math.cos(theta / 2) })
      }
      found.sort((p, q) => p.s - q.s)
      const gap = 1e-3 * seg
      for (const k of found) {
        const lo = k.s - k.L / 2, hi = k.s + k.L / 2, last = kinks[kinks.length - 1]
        if (lo < x0 + gap || hi > end - gap || (last && lo < last.s + last.L / 2 + gap)) continue
        if (zones.some(z => lo < z.s + z.L / 2 + gap && hi > z.s - z.L / 2 - gap)) continue
        kinks.push(k)
      }
      stats.kinks += kinks.length
    }
    // The stretches rings are placed round: the branches' faces, in their own order (clamping can leave two out of
    // order, and the rings are placed as before), and the kinks among them.
    const marks = zones.map(z => ({ s: z.s, L: z.L, mitre: false }))
    if (kinks.length) { marks.push(...kinks.map(k => ({ s: k.s, L: k.L, mitre: true }))); marks.sort((p, q) => p.s - q.s) }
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
    for (const z of marks) {
      const lo = z.s - z.L / 2, hi = z.s + z.L / 2
      if (lo > prevHi + 1e-6 * seg) fill(prevHi, lo)
      else if (prevS > -Infinity) push((prevS + z.s) / 2)
      if (z.mitre) push(z.s)
      prevHi = Math.max(hi, xs[xs.length - 1]); prevS = z.s
    }
    if (prevHi < end - 1e-6 * seg) fill(prevHi, end)
    else push(end)
    if (L.closed && xs.length > 1) xs.pop() // the loop's last station is its first
    if (L.closed && xs.length < 3) { const n = 3; xs.length = 0; for (let k = 0; k < n; k++) xs.push(x0 + (path.total * k) / n) }
    const w = (x: number) => Math.max(0.5 * seg, Math.min(6 * seg, R(x)))
    const st: Station[] = xs.map(x => ({ x, c: path.at(x), t: path.tangent(x, w(x)), rho: path.radius(x), R: R(x), r: [0, 0, 0], phi: 0 }))
    for (const k of kinks) {
      const q = st.find(p => Math.abs(p.x - k.s) < 1e-6 * seg)
      if (q) { q.t = k.t; q.mitre = { n: k.n, k: k.k } }
    }
    if (L.bump && L.start) { st.length = 1; Object.assign(st[0], { c: L.bump.c, t: L.bump.t, rho: 0.75 * L.start.rs, R: (0.75 * L.start.rs) / RL }) }
    // Fit: the rings' centres moved so the smooth surface's centre runs through the vein at every ring. A ring's limit
    // takes a sixth of each neighbour's centre and four sixths of its own, so that is solved for, a step at a time
    // (each step halves the error at least). An open tube keeps its end rings, which meet a face or a cap. Without Fit,
    // a kink's mitre is still fitted, so the corner is sharp rather than cut inside. The rings beside a mitre stay on
    // the vein, with Fit or not: fitted too, they're pulled in, and pinch the tube there.
    const n = st.length
    const free = new Uint8Array(n)
    if (fitRings) free.fill(1)
    st.forEach((q, i) => { if (q.mitre) { free[i] = 1; free[(i + n - 1) % n] = free[(i + 1) % n] = 0 } })
    if (!L.closed && n) { free[0] = 0; free[n - 1] = 0 }
    // The rings round a branch's face stay too: moved, they'd tip the face it grows out of into the branch.
    for (const z of zones) st.forEach((q, i) => { if (q.x > z.s - z.L / 2 - 1e-6 * seg && q.x < z.s + z.L / 2 + 1e-6 * seg) free[i] = 0 })
    // The rings round a branch's face stay too: moved, they'd tip the face the branch grows out of into the branch.
    if (n >= 3 && !L.bump && free.includes(1)) {
      const target = st.map(q => q.c)
      let c = target.map(q => [...q] as V3)
      for (let step = 0; step < 40; step++) {
        const next = c.map(q => [...q] as V3)
        for (let i = 0; i < n; i++) if (free[i]) {
          const a = c[(i - 1 + n) % n], b = c[(i + 1) % n]
          for (let d = 0; d < 3; d++) next[i][d] = (6 * target[i][d] - a[d] - b[d]) / 4
        }
        c = next
      }
      st.forEach((q, i) => { q.c = c[i] })
    }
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
      O.forEach((p, k) => { const a = azimuth(0, sub(p, st[0].c)) - k * STEP; sx += Math.cos(a); sy += Math.sin(a) })
      keys.push({ i: 0, phi: Math.atan2(sy, sx), hard: true })
    }
    // An end at a shared-seam fork: its ring turned to meet the fork's, point for point.
    const meet = (i: number, ring: number[]) => {
      let sx = 0, sy = 0
      ring.forEach((p, k) => { const a = azimuth(i, sub(P3(p), st[i].c)) - (k * 2 * Math.PI) / ring.length; sx += Math.cos(a); sy += Math.sin(a) })
      return Math.atan2(sy, sx)
    }
    if (L.seamStart && st.length) keys.push({ i: 0, phi: meet(0, L.seamStart.ring), hard: true })
    if (L.seamEnd && st.length) keys.push({ i: st.length - 1, phi: meet(st.length - 1, L.seamEnd.ring), hard: true })
    for (const z of zones) {
      const k = intervalOf(z.s)
      const phi = azimuth(k, z.a[0].dir) - (W * STEP) / 2
      keys.push({ i: k, phi, hard: false }, { i: k + 1, phi, hard: false })
    }
    keys.sort((p, q) => p.i - q.i || Number(q.hard) - Number(p.hard))
    const MAX_TWIST = 0.12
    for (let k = 1; k < keys.length; k++) {
      const prev = keys[k - 1], key = keys[k]
      let phi = prev.phi + wrap((key.phi - prev.phi) * N) / N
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
      return IDX.map(k => {
        const a = s.phi + k * STEP
        const p = addS(addS(s.c, s.r, s.R * Math.cos(a)), b2, s.R * Math.sin(a))
        return addPoint(s.mitre ? addS(p, s.mitre.n, (s.mitre.k - 1) * dot(sub(p, s.c), s.mitre.n)) : p)
      })
    })
    // Cut a face for each branch: the one looking most straight at it, a smaller face inset into it.
    const takenAt = new Map<number, Set<number>>()
    for (const z of zones) {
      if (st.length < 2) break // no face to cut: its branches cap beside it
      const k0 = intervalOf(z.s)
      for (const a of z.a) {
        // The face looking most straight at it; if its stretch has none free, one in the stretch either side.
        let k = k0, m: number | undefined, first = -1, phi = 0, psi = 0
        for (const kk of [k0, k0 + 1, k0 - 1]) {
          if (kk < 0 || kk + 1 >= st.length) continue
          const taken = takenAt.get(kk) ?? new Set<number>()
          takenAt.set(kk, taken)
          phi = (st[kk].phi + st[kk + 1].phi) / 2
          psi = Math.atan2(dot(a.dir, cross(st[kk].t, st[kk].r)), dot(a.dir, st[kk].r))
          const order = IDX.slice().sort((p, q) => Math.abs(wrap(psi - phi - (p + W / 2) * STEP)) - Math.abs(wrap(psi - phi - (q + W / 2) * STEP)))
          if (kk === k0) first = order[0]
          m = order.find(o => IDX.slice(0, W).every(j => !taken.has((o + j) % N)))
          if (m !== undefined) { k = kk; for (let j = 0; j < W; j++) taken.add((m + j) % N); break }
        }
        if (m === undefined) continue
        if (m !== first || k !== k0) stats.beside++
        const k1 = k + 1
        // The opening's rim: along ring k from m over W faces, then back along ring k1.
        const lo = IDX.slice(0, W + 1).map(j => L.rings[k][(m! + j) % N]), hi = IDX.slice(0, W + 1).map(j => L.rings[k1][(m! + j) % N])
        const rim = [...lo, ...hi.slice().reverse()]
        const skip = (km: number) => { for (let j = 1; j < W; j++) L.cut.set(k * N + ((km + j) % N), []) }
        const Rf = (st[k].R + st[k1].R) / 2, Rs = a.rs / RL
        const along = Math.max(1e-9, k1 === 0 ? st[0].x + path.total - st[k].x : st[k1].x - st[k].x)
        // Two bridges that each end on the other's end stretch would share a band through whole faces: inset instead.
        // So would a short bridge with both ends on this tube, whose two faces can sit side by side.
        const mutual = (k === 0 && L.start?.host === a.limb) || (k1 === st.length - 1 && L.end?.host === a.limb)
        const bridge = limbs[a.limb], twin = bridge.start !== null && bridge.end !== null && bridge.start.host === bridge.end.host
        if (Rs >= FULL * Rf && !mutual && !twin) {
          L.cut.set(k * N + m, rim); skip(m)
          a.inner = rim
          stats.branches++
          continue
        }
        const hu = Math.min(0.3, N === 4 ? Rs / (2 * Rf) : (0.707 * Rs) / (CHORD * Rf)), hw = Math.min(0.3, 0.707 * Rs / along)
        const frac = ((wrap(psi - phi - m * STEP) + 2 * Math.PI) % (2 * Math.PI)) / (W * STEP)
        const uc = Math.min(0.85 - hu, Math.max(0.15 + hu, frac))
        const wc = Math.min(0.85 - hw, Math.max(0.15 + hw, k1 === 0 ? 0.5 : (z.s - st[k].x) / along))
        // A point of the opening at u (0 to 1 across its W faces) and v (0 to 1 along the stretch), bilinear in its face.
        const bil = (u: number, v: number): V3 => {
          const f = Math.min(W - 1, Math.floor(u * W)), t = u * W - f
          const PA = P3(lo[f]), PB = P3(lo[f + 1]), PD = P3(hi[f]), PC = P3(hi[f + 1])
          const p0 = addS(PA, sub(PB, PA), t), p1 = addS(PD, sub(PC, PD), t)
          return addS(p0, sub(p1, p0), v)
        }
        const us = IDX.slice(0, W + 1).map(j => uc - hu + (2 * hu * j) / W)
        const inner = [...us.map(u => bil(u, wc - hw)), ...us.slice().reverse().map(u => bil(u, wc + hw))].map(addPoint)
        L.cut.set(k * N + m, [...rim, ...inner]); skip(m)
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
    const n = a.length
    for (let q = 0; q < n; q++) {
      let d = 0
      for (let k = 0; k < n; k++) { const u = sub(P3(a[k]), P3(b[(k + q) % n])); d += dot(u, u) }
      if (d < best - 1e-12) { best = d; shift = q }
    }
    for (let k = 0; k < n; k++) quad(a[k], a[(k + 1) % n], b[(k + 1 + shift) % n], b[(k + shift) % n])
  }
  // A band between rings of different even counts, both anticlockwise round the same way (a node patch's mouth and a
  // tube's ring): as many plain quads as the smaller has sides, and corner quads, spread evenly, taking up the other's
  // two extra sides each. Equal counts make a plain band.
  // hubs: node points where three or more tubes meet; a corner quad's middle point is always one, so it keeps a
  // quad from each of its other tubes (a side's midpoint taken by corner quads from both its tubes would be left with
  // two edges).
  const zip = (a: number[], b: number[]) => {
    if (a.length === b.length) return band(a, b)
    const ca: V3 = [0, 0, 0], cb: V3 = [0, 0, 0]
    for (const i of a) for (let d = 0; d < 3; d++) ca[d] += P3(i)[d] / a.length
    for (const i of b) for (let d = 0; d < 3; d++) cb[d] += P3(i)[d] / b.length
    const t = unit(sub(cb, ca)), e1 = perp(t), e2 = cross(t, e1)
    const ang = (i: number, c: V3) => { const u = sub(P3(i), c); return Math.atan2(dot(u, e2), dot(u, e1)) }
    const bigA = a.length > b.length
    // Start the bigger ring on a point that isn't a hub, b as near a's start as it can.
    let A = a
    if (bigA && hubs.has(A[0])) A = [...A.slice(1), A[0]]
    const a0 = ang(A[0], ca)
    let s = 0, bd = Infinity
    b.forEach((x, j) => { if (!bigA && hubs.has(x)) return; const g = Math.abs(wrap(ang(x, cb) - a0)); if (g < bd) { bd = g; s = j } })
    const B = [...b.slice(s), ...b.slice(0, s)], m = A.length, nb = B.length, X = bigA ? A : B, corners = Math.abs(nb - m) / 2
    // The corner quads' middles: hubs of the bigger ring, evenly spread.
    const hubAt = X.map((x, k) => k).filter(k => k > 0 && hubs.has(X[k]))
    const pool = hubAt.length >= corners ? hubAt : X.map((_, k) => k).filter(k => k % 2 === 1)
    const mids = new Set(Array.from({ length: corners }, (_, q) => pool[Math.floor(((q + 0.5) * pool.length) / corners)]))
    let i = 0, j = 0
    while (i < m || j < nb) {
      if (bigA && mids.has(i + 1)) { quad(A[i % m], A[(i + 1) % m], A[(i + 2) % m], B[j % nb]); i += 2 }
      else if (!bigA && mids.has(j + 1)) { quad(A[i % m], B[(j + 2) % nb], B[(j + 1) % nb], B[j % nb]); j += 2 }
      else { quad(A[i % m], A[(i + 1) % m], B[(j + 1) % nb], B[j % nb]); i++; j++ }
    }
  }
  // An end closed as Cap type says: round, a smaller ring 0.45 of the ring's radius past it, then a face; flat, a ring as
  // wide 0.12 past it, then a smaller ring and a face in its plane, for a flat end with a crisp rim; or left open.
  // flush (an entry point, where the vessel comes in through the skin): flat with its face at the end itself, not past
  // it, so it lies on the skin. The tube's last ring moves back the 0.12 instead, never more than half way to the ring
  // before (`prev`). 0.12 past it, the kidney's 2.4 mm trunk ended 0.5 mm out of the bean.
  let opened = false
  const cap = (ring: number[], s: Station, forward: boolean, kind: CapType = 'round', flush = false, prev?: Station) => {
    if (kind === 'none') { opened = true; return }
    const b2 = cross(s.t, s.r), out = forward ? 1 : -1
    let at = 0.12
    if (kind === 'flat' && flush) {
      const back = Math.min(0.12 * s.R, prev ? Math.abs(dot(sub(s.c, prev.c), s.t)) / 2 : 0)
      for (const i of ring) for (let d = 0; d < 3; d++) positions[i * 3 + d] -= out * back * s.t[d]
      at = 0.12 - back / s.R
    }
    const loop = (along: number, size: number) => {
      const c = addS(s.c, s.t, out * along * s.R)
      return IDX.map(k => {
        const a = s.phi + k * STEP
        return addPoint(addS(addS(c, s.r, size * s.R * Math.cos(a)), b2, size * s.R * Math.sin(a)))
      })
    }
    let last = ring
    for (const next of kind === 'flat' ? [loop(at, 1), loop(at, 0.5)] : [loop(0.45, 0.55)]) {
      if (forward) band(last, next); else band(next, last)
      last = next
    }
    // The end face: a square, or a hexagon as two quads.
    const face = (a: number, b: number, c: number, d: number) => { if (forward) quad(last[a], last[b], last[c], last[d]); else quad(last[d], last[c], last[b], last[a]) }
    face(0, 1, 2, 3)
    if (N === 6) face(3, 4, 5, 0)
  }
  // An end whose tube had no face free for it, found once that tube was built: one more ring at its own fork, inside
  // the tube, and the cap there, so it can't float beside the tube.
  const toFork = (L: Limb, ring: number[], s: Station, x: number, forward: boolean) => {
    if (Math.abs(s.x - x) < 0.05 * seg) { cap(ring, s, forward); return }
    const c = L.path.at(x), R = L.path.radius(x) / RL, b2 = cross(s.t, s.r)
    const fork = IDX.map(k => { const a = s.phi + k * STEP; return addPoint(addS(addS(c, s.r, R * Math.cos(a)), b2, R * Math.sin(a))) })
    if (forward) band(ring, fork); else band(fork, ring)
    cap(fork, { ...s, x, c, R }, forward)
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
      for (let k = 0; k < N; k++) {
        const cut = L.cut.get(i * N + k)
        if (cut && cut.length <= N) continue // the whole face is (part of) a branch's opening
        if (cut) {
          // An inset opening: a border of quads from its rim to its inner ring.
          part = 'border'
          for (let q = 0; q < N; q++) { const r = (q + 1) % N; quad(cut[q], cut[r], cut[N + r], cut[N + q]) }
          part = 'tube'
        } else quad(L.rings[i][k], L.rings[i][(k + 1) % N], L.rings[j][(k + 1) % N], L.rings[j][k])
      }
    }
    const first = L.rings[0], end = L.rings[n - 1]
    if (!L.closed) {
      part = 'start'
      if (L.seamStart) { part = 'seam'; zip(L.seamStart.ring, first) }
      else if (L.start?.inner) band(L.start.inner, first)
      else if (L.start) { stats.loose++; toFork(L, first, L.stations[0], 0, false) }
      else cap(first, L.stations[0], false, L.openStart ? endCap(L.verts[0]) : 'round', L.openStart && flushAt(L.verts[0]), L.stations[1])
      part = 'end'
      if (L.seamEnd) { part = 'seam'; zip(end, L.seamEnd.ring) }
      else if (L.end?.inner) band(end, [L.end.inner[0], ...L.end.inner.slice(1).reverse()])
      else if (L.end) { stats.loose++; toFork(L, end, L.stations[n - 1], L.path.total, true) }
      else cap(end, L.stations[n - 1], true, L.openEnd ? endCap(L.verts[L.verts.length - 1]) : 'round', L.openEnd && flushAt(L.verts[L.verts.length - 1]), L.stations[n - 2])
    }
  }
  if (trace) trace.limbs = limbs.map(L => ({ closed: L.closed, start: L.start ? L.start.host : -1, end: L.end ? L.end.host : -1, verts: L.verts.length, at: L.verts.map(v => [X[v], Y[v], Z[v]]) }))
  return { net: { positions: Float64Array.from(positions), quads: Uint32Array.from(quads), ...(opened ? { open: true } : {}) }, stats }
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
  // Crease edges, by edge index: their points are their midpoints.
  const sharp = new Uint8Array(E)
  if (net.creases) for (let c = 0; c + 1 < net.creases.length; c += 2) {
    const a = net.creases[c], b = net.creases[c + 1], e = edgeOf.get(a < b ? a * V + b : b * V + a)
    if (e !== undefined) sharp[e] = 1
  }
  for (let e = 0; e < E; e++) for (let a = 0; a < 3; a++) {
    const mid = P[e0[e] * 3 + a] + P[e1[e] * 3 + a]
    out[(V + e) * 3 + a] = f1[e] < 0 || sharp[e] ? mid / 2 : (mid + out[(FP + f0[e]) * 3 + a] + out[(FP + f1[e]) * 3 + a]) / 4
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
  // An open rim is a cubic B-spline of its own: each point on it takes an eighth of its two neighbours on the rim and
  // six eighths of itself, so the rim stays round and doesn't curl in. A point where rims meet stays put.
  if (net.open) {
    const nb = new Uint32Array(V), sb = new Float64Array(V * 3)
    for (let e = 0; e < E; e++) if (f1[e] < 0) for (const [v, w] of [[e0[e], e1[e]], [e1[e], e0[e]]]) {
      nb[v]++
      for (let a = 0; a < 3; a++) sb[v * 3 + a] += P[w * 3 + a]
    }
    for (let v = 0; v < V; v++) if (nb[v]) for (let a = 0; a < 3; a++) out[v * 3 + a] = nb[v] === 2 ? (sb[v * 3 + a] + 6 * P[v * 3 + a]) / 8 : P[v * 3 + a]
  }
  // A point on a crease, as on a rim: on two crease edges, (N1 + 6P + N2) / 8; on more, it stays (a corner).
  let creases: Uint32Array | undefined
  if (net.creases?.length) {
    const c = creaseNeighbours(V, P, net.creases)
    for (let v = 0; v < V; v++) if (c.n[v] >= 2) for (let a = 0; a < 3; a++) out[v * 3 + a] = c.n[v] === 2 ? (c.sum[v * 3 + a] + 6 * P[v * 3 + a]) / 8 : P[v * 3 + a]
    const next: number[] = []
    for (let e = 0; e < E; e++) if (sharp[e]) next.push(e0[e], V + e, V + e, e1[e])
    creases = Uint32Array.from(next)
  }
  const quads = new Uint32Array(F * 16)
  for (let f = 0; f < F; f++) for (let k = 0; k < 4; k++) {
    const o = (f * 4 + k) * 4
    quads[o] = Q[f * 4 + k]; quads[o + 1] = V + fe[f * 4 + k]; quads[o + 2] = FP + f; quads[o + 3] = V + fe[f * 4 + ((k + 3) & 3)]
  }
  return { positions: out, quads, ...(net.open ? { open: true } : {}), ...(creases ? { creases } : {}) }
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
  // On an open rim the surface ends on the rim's own B-spline: a sixth of each neighbour on the rim, four sixths of the
  // point. A rim edge is one no quad uses the other way round.
  if (net.open) {
    const used = new Set<number>()
    for (let f = 0; f < Q.length; f += 4) for (let k = 0; k < 4; k++) used.add(Q[f + k] * V + Q[f + ((k + 1) & 3)])
    const nb = new Uint32Array(V), sb = new Float64Array(V * 3)
    for (let f = 0; f < Q.length; f += 4) for (let k = 0; k < 4; k++) {
      const a = Q[f + k], b = Q[f + ((k + 1) & 3)]
      if (used.has(b * V + a)) continue
      for (const [v, w] of [[a, b], [b, a]]) { nb[v]++; for (let d = 0; d < 3; d++) sb[v * 3 + d] += P[w * 3 + d] }
    }
    for (let v = 0; v < V; v++) if (nb[v]) for (let d = 0; d < 3; d++) out[v * 3 + d] = nb[v] === 2 ? (sb[v * 3 + d] + 4 * P[v * 3 + d]) / 6 : P[v * 3 + d]
  }
  // On a crease, the same: its own B-spline; a corner of creases stays.
  if (net.creases?.length) {
    const c = creaseNeighbours(V, P, net.creases)
    for (let v = 0; v < V; v++) if (c.n[v] >= 2) for (let d = 0; d < 3; d++) out[v * 3 + d] = c.n[v] === 2 ? (c.sum[v * 3 + d] + 4 * P[v * 3 + d]) / 6 : P[v * 3 + d]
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
  return { net, mesh: skinNet(net, levels), stats }
}

// A net subdivided `levels` times, as triangles on its smooth surface.
export function skinNet(net: QuadNet, levels: number): MeshData {
  let q = net
  for (let l = 0; l < levels; l++) q = subdivide(q)
  return triangulate(q.quads, limitPositions(q))
}

