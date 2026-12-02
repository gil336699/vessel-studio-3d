// Checking the curve network before MultiPipe builds round it, and cleaning it up in one click.
//
// The curves the space colonization grows are welded and clean by construction: no gaps, no duplicate, zero-length or
// very short segments (25 grown networks had none, but for one short segment in Tree mode). What breaks the pipe stage
// is where tubes crowd. Measured on 22 grown networks, about two thirds of the surface's crossings sit at twigs shorter
// than the tube they leave is wide (stubs), and a quarter at forks closer together than their tubes are wide. Others are
// ends that stop inside another vein's tube, two segments leaving a point along each other (folds), and veins whose
// tubes pass through each other.
//
// The cleanup fixes the kinds whose fix helps: it drops duplicates and zero-length segments, welds gaps, collapses very
// short segments, and leaves out the stubs, which took the crossings down by 50 to 90 % on most designs. The rest are
// only flagged: merging close forks, joining or trimming the ends in another tube, and turning folds into forks each
// made the surface cross itself more on some designs.
import type { CurveSegs } from './curves'

export type IssueKind = 'gap' | 'duplicate' | 'short' | 'stub' | 'hairpin' | 'closeForks' | 'poke' | 'fold' | 'overlap'
export const ISSUES: IssueKind[] = ['gap', 'duplicate', 'short', 'stub', 'hairpin', 'closeForks', 'poke', 'fold', 'overlap']
// The kinds the cleanup fixes.
export const CLEANS: IssueKind[] = ['gap', 'duplicate', 'short', 'stub']
// How many of each kind, and where each is ([x, y, z] each), for the view's markers.
export type CurveCheck = { counts: Record<IssueKind, number>; at: Record<IssueKind, number[]> }
// What the cleanup did.
export type CleanStats = { duplicates: number; gaps: number; short: number; stubs: number }
// The markers' colours: amber where Clean up fixes a problem, violet where it stays.
export const ISSUE_COLORS = { fixed: '#f0a020', kept: '#8a5cf6' }

type V3 = [number, number, number]
const GROWN = 0, OTHER = 1, ROOT = 2
// Two segments leaving a point closer than this run along each other: a fold.
const FOLD = Math.cos((10 * Math.PI) / 180)
// A twig is a stub when it is shorter than this many radii of the widest tube at its fork: shorter than that tube is
// wide. (1, 1.5, 2 and 3 radii were tried: 2 took most designs' crossings down by half or more, and 3 left out longer
// twigs for little more.)
const STUB = 2
// Points closer than this share of the median segment are a gap; a segment shorter than SHORT of it is very short.
const GAP = 0.01, SHORT = 0.1
// Points this many segments apart along the network or fewer are neighbours, not a gap, a poke or an overlap.
const HOPS = 6
// A hairpin: a vein that turns back more than this within its tube's width, which Kink angle can't make a corner of
// (it mitres up to 135°), so the tube folds through itself there. Grown veins seldom do (5 in 16 grown networks), but
// leaving out a stub can make one, where the two veins left at its fork meet at a sharp angle: Clean up keeps those.
const HAIRPIN = Math.cos((135 * Math.PI) / 180)

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const mid = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]

// The network as an editable graph: points, and segments between them with a radius at each end, a system and a kind
// (grown, other, root), welded where they meet exactly, as MultiPipe welds them.
class Graph {
  X: number[] = []; Y: number[] = []; Z: number[] = []
  ea: number[] = []; eb: number[] = []; ra: number[] = []; rb: number[] = []; sys: number[] = []; kind: number[] = []; alive: boolean[] = []
  inc: number[][] = []
  pinned = new Set<number>()
  // Duplicates and zero-length segments, left out as the graph is built.
  dropped = 0
  private stamp: Int32Array = new Int32Array(0)
  private tick = 0
  constructor(input: CurveSegs, pinned: ArrayLike<number>) {
    const S = input.segs, ids = new Map<string, number>()
    const vert = (o: number) => {
      const k = `${S[o]},${S[o + 1]},${S[o + 2]}`
      let v = ids.get(k)
      if (v === undefined) { v = this.add([S[o], S[o + 1], S[o + 2]]); ids.set(k, v) }
      return v
    }
    const pairs = new Set<string>()
    for (let i = 0; i < input.count; i++) {
      const o = i * 8, a = vert(o), b = vert(o + 3), key = a < b ? `${a} ${b}` : `${b} ${a}`
      if (a === b || pairs.has(key)) { this.dropped++; continue }
      pairs.add(key)
      this.edge(a, b, S[o + 6], S[o + 7], input.system[i], i < input.grown ? GROWN : i >= input.count - input.roots ? ROOT : OTHER)
    }
    for (let i = 0; i + 2 < pinned.length; i += 3) { const v = ids.get(`${pinned[i]},${pinned[i + 1]},${pinned[i + 2]}`); if (v !== undefined) this.pinned.add(v) }
  }
  add(p: V3) { this.X.push(p[0]); this.Y.push(p[1]); this.Z.push(p[2]); this.inc.push([]); return this.X.length - 1 }
  P(v: number): V3 { return [this.X[v], this.Y[v], this.Z[v]] }
  edge(a: number, b: number, ra: number, rb: number, sys: number, kind: number) {
    const e = this.ea.length
    this.ea.push(a); this.eb.push(b); this.ra.push(ra); this.rb.push(rb); this.sys.push(sys); this.kind.push(kind); this.alive.push(true)
    this.inc[a].push(e); this.inc[b].push(e)
    return e
  }
  remove(e: number) {
    if (!this.alive[e]) return
    this.alive[e] = false
    for (const v of [this.ea[e], this.eb[e]]) this.inc[v] = this.inc[v].filter(f => f !== e)
  }
  other(e: number, v: number) { return this.ea[e] === v ? this.eb[e] : this.ea[e] }
  radiusAt(e: number, v: number) { return this.ea[e] === v ? this.ra[e] : this.rb[e] }
  length(e: number) { return Math.hypot(this.X[this.eb[e]] - this.X[this.ea[e]], this.Y[this.eb[e]] - this.Y[this.ea[e]], this.Z[this.eb[e]] - this.Z[this.ea[e]]) }
  degree(v: number) { return this.inc[v].length }
  // Whether two points' veins are of one system: only those may weld.
  sameSystem(v: number, w: number) { return this.inc[v].some(e => this.inc[w].some(f => this.sys[f] === this.sys[e])) }
  // The widest tube at a point.
  widest(v: number) { let r = 0; for (const e of this.inc[v]) r = Math.max(r, this.radiusAt(e, v)); return r }
  // Every segment of u moved onto v, but any that would join v to itself or to a point it already joins.
  merge(u: number, v: number) {
    if (u === v) return
    for (const e of [...this.inc[u]]) {
      const w = this.other(e, u), r0 = this.radiusAt(e, u), r1 = this.radiusAt(e, w)
      this.remove(e)
      if (w !== v && !this.inc[v].some(f => this.other(f, v) === w)) this.edge(v, w, r0, r1, this.sys[e], this.kind[e])
    }
  }
  segments(): number[] { const out: number[] = []; for (let e = 0; e < this.ea.length; e++) if (this.alive[e]) out.push(e); return out }
  medianLength() { const l = this.segments().map(e => this.length(e)).sort((p, q) => p - q); return l.length ? l[l.length >> 1] : 0 }
  // A grid of the live segments' boxes, tubes and all, for near queries: the segments whose boxes come within `reach`
  // of a point, each once.
  grid() {
    const cell = Math.max(this.medianLength(), 1e-6) * 2, cells = new Map<number, number[]>()
    const hash = (i: number, j: number, k: number) => ((i * 73856093) ^ (j * 19349663) ^ (k * 83492791)) | 0
    for (const e of this.segments()) {
      const a = this.P(this.ea[e]), b = this.P(this.eb[e]), r = Math.max(this.ra[e], this.rb[e])
      const lo = [0, 1, 2].map(i => Math.floor((Math.min(a[i], b[i]) - r) / cell)), hi = [0, 1, 2].map(i => Math.floor((Math.max(a[i], b[i]) + r) / cell))
      for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
        const q = hash(i, j, k), l = cells.get(q)
        if (l) l.push(e); else cells.set(q, [e])
      }
    }
    const seen = new Int32Array(this.ea.length)
    let tick = 0
    return (p: V3, reach: number) => {
      const out: number[] = [], lo = p.map(c => Math.floor((c - reach) / cell)), hi = p.map(c => Math.floor((c + reach) / cell))
      tick++
      for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
        for (const e of cells.get(hash(i, j, k)) ?? []) if (this.alive[e] && seen[e] !== tick) { seen[e] = tick; out.push(e) }
      }
      return out
    }
  }
  // The nearest point of segment e to p: how far, where along it (0–1), and the tube's radius there.
  nearest(p: V3, e: number) {
    const a = this.P(this.ea[e]), b = this.P(this.eb[e]), d = sub(b, a), l2 = dot(d, d)
    const t = l2 > 0 ? Math.min(1, Math.max(0, dot(sub(p, a), d) / l2)) : 0
    return { d: Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t), t, r: this.ra[e] + (this.rb[e] - this.ra[e]) * t }
  }
  // Whether point w is within HOPS segments of v along the network. Marks are kept until the next call.
  around(v: number): (w: number) => boolean {
    if (this.stamp.length < this.X.length) this.stamp = new Int32Array(this.X.length * 2)
    const t = ++this.tick
    this.stamp[v] = t
    let front = [v]
    for (let h = 0; h < HOPS; h++) {
      const next: number[] = []
      for (const u of front) for (const e of this.inc[u]) { const w = this.other(e, u); if (this.stamp[w] !== t) { this.stamp[w] = t; next.push(w) } }
      front = next
    }
    return w => this.stamp[w] === t
  }
  // The curves: each from a point that isn't of degree 2, through points that are, to the next point that isn't.
  curves(): { from: number; to: number; edges: number[]; length: number }[] {
    const used = new Uint8Array(this.ea.length), out: { from: number; to: number; edges: number[]; length: number }[] = []
    for (let v = 0; v < this.X.length; v++) if (this.degree(v) && this.degree(v) !== 2) for (const e0 of this.inc[v]) {
      if (used[e0]) continue
      const edges: number[] = []
      let u = v, e = e0, L = 0
      for (;;) {
        used[e] = 1; edges.push(e); L += this.length(e)
        const w = this.other(e, u)
        if (this.degree(w) !== 2 || w === v) { out.push({ from: v, to: w, edges, length: L }); break }
        e = this.inc[w][0] === e ? this.inc[w][1] : this.inc[w][0]; u = w
      }
    }
    return out
  }
  // Hairpins along a curve: where its direction turns back more than 135° between two segments no further apart along
  // it than its tube is wide. The point each turn starts at.
  hairpins(c: { from: number; edges: number[] }): number[] {
    const pts = [c.from]
    for (const e of c.edges) pts.push(this.other(e, pts[pts.length - 1]))
    const dir = (k: number) => unit(sub(this.P(pts[k + 1]), this.P(pts[k])))
    const out: number[] = []
    for (let i = 0; i + 1 < c.edges.length; i++) {
      const r = this.radiusAt(c.edges[i], pts[i + 1])
      let gap = 0
      for (let j = i + 1; j < c.edges.length && gap <= 2 * r; j++) {
        if (dot(dir(i), dir(j)) < HAIRPIN) { out.push(pts[i + 1]); i = j; break }
        gap += this.length(c.edges[j])
      }
    }
    return out
  }
  // Whether the two veins left at a fork, once a twig there is left out, turn back past 135° there: a hairpin.
  foldsWithout(fork: number, twig: number[]) {
    const rest = this.inc[fork].filter(e => !twig.includes(e))
    if (rest.length !== 2) return false
    const p = this.P(fork), u = unit(sub(this.P(this.other(rest[0], fork)), p)), w = unit(sub(this.P(this.other(rest[1], fork)), p))
    return dot(u, w) > -HAIRPIN
  }
  // A twig: a curve from a fork to an open end that isn't a root or an entry point. Its fork, or -1.
  twigFork(c: { from: number; to: number }) {
    const fork = this.degree(c.from) >= 3 ? c.from : this.degree(c.to) >= 3 ? c.to : -1, tip = fork === c.from ? c.to : c.from
    return fork >= 0 && this.degree(tip) === 1 && !this.pinned.has(tip) ? fork : -1
  }
  emit(): CurveSegs {
    const out: number[][] = [[], [], []], tags: number[][] = [[], [], []]
    for (const e of this.segments()) {
      const a = this.P(this.ea[e]), b = this.P(this.eb[e])
      out[this.kind[e]].push(...a, ...b, this.ra[e], this.rb[e]); tags[this.kind[e]].push(this.sys[e])
    }
    const system = Uint8Array.from([...tags[GROWN], ...tags[OTHER], ...tags[ROOT]])
    return { segs: Float64Array.from([...out[GROWN], ...out[OTHER], ...out[ROOT]]), system, count: system.length, grown: tags[GROWN].length, roots: tags[ROOT].length }
  }
}

// The checks. Hairpins: a vein that turns back past 135° within its tube's width. Gaps: two points of one system closer
// than GAP of the median segment, not neighbours. Short: a segment under SHORT of
// the median. Stubs: a twig shorter than STUB radii of the widest tube at its fork, but for one whose fork would fold
// back into a hairpin without it. Close forks: a curve between two
// forks shorter than their tubes' radii together. Pokes: an open end (not a root) inside another vein's tube, away from
// its own neighbours. Folds: two segments leaving a point within 10° of each other. Overlaps: two segments far apart
// along the network whose tubes pass through each other.
// The graph is the check's own: gaps are counted, then welded, so that the two ends of a gap aren't counted again as
// ends inside each other's tubes, or as tubes passing through each other.
function check(g: Graph): CurveCheck {
  const counts = Object.fromEntries(ISSUES.map(k => [k, 0])) as Record<IssueKind, number>
  const at = Object.fromEntries(ISSUES.map(k => [k, [] as number[]])) as Record<IssueKind, number[]>
  const put = (k: IssueKind, p: V3) => { counts[k]++; at[k].push(p[0], p[1], p[2]) }
  counts.duplicate = g.dropped
  const med = g.medianLength()
  for (const p of weldGaps(g, med)) put('gap', p)
  const find = g.grid()
  for (const e of g.segments()) if (g.length(e) < SHORT * med) put('short', mid(g.P(g.ea[e]), g.P(g.eb[e])))
  for (let v = 0; v < g.X.length; v++) {
    if (!g.degree(v)) continue
    const p = g.P(v), near = g.around(v)
    const dirs = g.inc[v].map(e => unit(sub(g.P(g.other(e, v)), p)))
    for (let i = 0; i < dirs.length; i++) for (let j = i + 1; j < dirs.length; j++) if (dot(dirs[i], dirs[j]) > FOLD) put('fold', p)
    if (g.degree(v) === 1 && !g.pinned.has(v) && pokes(g, v, near, find, med)) put('poke', p)
  }
  for (const c of g.curves()) {
    const r0 = g.radiusAt(c.edges[0], c.from), r1 = g.radiusAt(c.edges[c.edges.length - 1], c.to)
    if (g.degree(c.from) >= 3 && g.degree(c.to) >= 3 && c.from !== c.to && c.length < r0 + r1) put('closeForks', mid(g.P(c.from), g.P(c.to)))
    const fork = g.twigFork(c)
    if (fork >= 0 && c.length < STUB * g.widest(fork) && !g.foldsWithout(fork, c.edges)) put('stub', g.P(fork))
    for (const v of g.hairpins(c)) put('hairpin', g.P(v))
  }
  for (const e of g.segments()) {
    const a = g.P(g.ea[e]), b = g.P(g.eb[e]), near = g.around(g.ea[e]), re = Math.max(g.ra[e], g.rb[e])
    for (const f of find(mid(a, b), 0.5 * g.length(e) + 2 * re)) {
      if (f <= e || near(g.ea[f]) || near(g.eb[f])) continue
      for (let s = 0; s <= 4; s++) {
        const t = s / 4, q = g.nearest([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], f)
        if (q.d < q.r + g.ra[e] + (g.rb[e] - g.ra[e]) * t) { put('overlap', mid(a, b)); break }
      }
    }
  }
  return { counts, at }
}

// Welds every two points of one system closer than GAP of the median segment that aren't neighbours along the network:
// onto a pinned point if either is one, or else onto the one with more segments. Returns where each gap was.
function weldGaps(g: Graph, med: number): V3[] {
  const out: V3[] = [], find = g.grid()
  for (let v = 0; v < g.X.length; v++) {
    if (!g.degree(v)) continue
    const near = g.around(v)
    for (const e of find(g.P(v), GAP * med)) for (const w of [g.ea[e], g.eb[e]]) {
      if (w === v || !g.degree(w) || !g.degree(v) || near(w) || !g.sameSystem(v, w) || Math.hypot(g.X[w] - g.X[v], g.Y[w] - g.Y[v], g.Z[w] - g.Z[v]) >= GAP * med) continue
      const [keep, gone] = g.pinned.has(v) ? [v, w] : g.pinned.has(w) ? [w, v] : g.degree(v) >= g.degree(w) ? [v, w] : [w, v]
      if (g.pinned.has(gone)) continue
      out.push(g.P(v))
      g.merge(gone, keep)
    }
  }
  return out
}

// Whether open end v lies inside another vein's tube, away from its own neighbours.
function pokes(g: Graph, v: number, near: (w: number) => boolean, find: (p: V3, reach: number) => number[], med: number): boolean {
  const p = g.P(v)
  for (const e of find(p, 3 * med)) {
    if (near(g.ea[e]) || near(g.eb[e])) continue
    const q = g.nearest(p, e)
    if (q.d < q.r) return true
  }
  return false
}

// pinned: roots and entry points, [x, y, z] each, matched exactly: never stubs, never moved.
export function checkCurves(input: CurveSegs, pinned: ArrayLike<number> = []): CurveCheck {
  return check(new Graph(input, pinned))
}

// The cleanup, in one go. Duplicates and zero-length segments go. A gap welds, onto a pinned point if either is one, or
// else onto the point with more segments. A very short segment collapses onto its end with more segments. A stub is
// left out, and so is any it leaves behind (three times over at most), unless its fork would fold back into a hairpin
// without it. Roots and entry points never move.
export function cleanCurves(input: CurveSegs, pinned: ArrayLike<number>): CurveSegs & { fixed: CleanStats } {
  const g = new Graph(input, pinned)
  const fixed: CleanStats = { duplicates: g.dropped, gaps: 0, short: 0, stubs: 0 }
  const med = g.medianLength()
  const keeper = (u: number, v: number) => (g.pinned.has(u) ? [u, v] : g.pinned.has(v) ? [v, u] : g.degree(u) >= g.degree(v) ? [u, v] : [v, u])
  fixed.gaps = weldGaps(g, med).length
  for (const e of g.segments()) {
    if (!g.alive[e] || g.length(e) >= SHORT * med) continue
    const [keep, gone] = keeper(g.ea[e], g.eb[e])
    if (g.pinned.has(gone)) continue
    g.remove(e); g.merge(gone, keep); fixed.short++
  }
  for (let pass = 0; pass < 3; pass++) {
    let cut = 0
    for (const c of g.curves()) {
      const fork = g.twigFork(c)
      // A stub stays when leaving it out would leave the two veins at its fork turning back past 135°: the surface folds
      // through itself at a hairpin, where a fork it builds well.
      if (fork < 0 || c.edges.some(e => !g.alive[e]) || c.length >= STUB * g.widest(fork) || g.foldsWithout(fork, c.edges)) continue
      for (const e of c.edges) g.remove(e)
      cut++
    }
    fixed.stubs += cut
    if (!cut) break
  }
  return { ...g.emit(), fixed }
}
