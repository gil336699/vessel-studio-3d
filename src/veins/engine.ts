// The growth engine: space colonization in 3D (Runions, Lane and Prusinkiewicz 2007), one step at a time,
// deterministic, with its whole state saveable so a reopened design carries on exactly where it stopped. It is a
// port of Vessel Studio 1.4.0's 2D engine (src/veins/engine.ts) to three dimensions, with the shape's rules moved
// into a domain: Inside (through a closed model) or Surface (across a model's skin).
//
// Each step, in this order:
// 1. Pair. Every live attractor pulls on the nearest vein point that can see it (the domain says which can), if that is
//    nearer than the attraction distance (no limit by default). In a folded model the nearest vein is often just across
//    a wall, where it can't reach the attractor; a vein on the attractor's own side grows to it instead. An attractor
//    within the kill distance of a vein point that sees it is used up first. With loops, an attractor pulls every vein
//    point in its relative neighbourhood among those that see it, and stays until all of them have arrived; then they
//    join there.
// 2. Grow. Every vein point that was pulled adds one point, a segment length away, toward the average of its pulls,
//    optionally blended with its last heading (Keep heading), a seeded wobble (Wiggle) and a steady Pull. With Min rise,
//    the heading then turns up to climb at least that steeply, so the veins print without supports. The domain
//    places the point and may refuse it: inside, when it leaves the volume or comes nearer the wall than the edge
//    clearance; on the surface, when it can't stay on the skin or comes nearer an open rim than the clearance. A point
//    that would land on another vein is refused too (Keep veins apart).
// 3. The step's new points go in together, so the result never depends on the order points are visited. A refused
//    step still counts for the attractors it would have reached: another vein, or the wall, already fills that space.
//
// Two or three systems can grow together, each from its own roots:
// - Interweave: each system has its own attractors spread through the whole space, so every system fills it, and a
//   step that would bring one system's tube nearer another's than the gap is refused (Hohl et al. 2025 keep their
//   supplying and draining trees apart by the sum of the two radii plus a tolerance). Repel also steers veins away.
// - Join: two systems, an inlet tree and an outlet tree, share the attractors, and each tree's free tips pull the other
//   tree too (never its own), so the tips meet and join into one network that flow can pass through: the mutual tree
//   attraction of Kinstlinger et al. 2020 (Nature Biomedical Engineering 4, 916–932), designed with Nervous System.
//
// The nearest vein point of every attractor, in each tree it feeds, is cached, and so is the nearest one that sees it,
// both updated with each step's new points only, through a small k-d tree. Vein points never move or vanish, and
// whether one sees an attractor never changes, so that is exact; ties go to the older point, as a full search would. So
// a reopened project, which searches all its points at once, finds what an unbroken run found step by step. Every vein
// point nearer an attractor than the nearest one that sees it is known not to, so new points are tested nearest first,
// and only until one sees it: sight lines inside cost a march through the distance grid.
//
// This is a picture-making model, not a physiological one: veins grow toward free space, not toward tissue that needs
// blood, and widths follow Murray's law from the tips, not flow.
import type { Attractors, Domain } from './domain'
import { PointTree } from './kdtree'
import { PointGrid } from './grid'
import { Rng } from './random'

export type Vec3 = [number, number, number]
export type Topology = 'open' | 'closed'
export type PullMode = 'up' | 'down' | 'out' | 'in'
export type Coupling = 'interweave' | 'join'

export type GrowthParams = {
  segment: number // mm between a vein point and the next
  kill: number // mm: an attractor this close to a vein is used up
  attraction: number // mm: how far a vein point senses attractors; 0 means no limit
  topology: Topology
  inertia: number // 0–0.95: how much of its last heading a vein keeps
  headingEndsOnly?: boolean // Keep heading for vein ends only, so a side branch starts toward its own attractors
  wiggle: number // 0–1.5: seeded wobble added to each step's heading
  pull: number // 0–1: steady pull added to each step's heading
  pullMode: PullMode
  // Radians: every grown step climbs at least this far above level (Up is +Z), so the veins print without supports;
  // 0 or missing: no limit.
  minRise?: number
  crowd: number // 0–0.9 of a segment: a new point this close to another vein point is refused; 0 turns it off
  // Space forks: a branch doesn't start closer to another fork, along the tree, than this many times the two forks'
  // tubes are wide (twice the vein's radius as Murray's law makes it so far), nor at a fork already; it starts at the
  // nearest point along the vein that has room. Forks closer than their tubes are wide merge into one lump. 0 or
  // missing: off.
  spaceForks?: number
  // Steps: each attractor appears when a front spreading from its own system's roots reaches it, the farthest after
  // this many steps (Runions et al. 2005's marginal growth, as Vessel Studio 2D's Leaf growth does with interwoven
  // systems). Each tree then fans out from its roots and branches on the way, instead of each root sending one
  // straight trunk to the attractors' middle. 0 or missing: every attractor is there from the start.
  front?: number
  clearance: number // mm: veins stay this far from the walls (inside) or the open rims (surface)
  minLoop: number // loops: veins this many segments apart along the tree don't join, so no tiny bulbs
  maxPoints: number // a cap on vein points, to keep the browser responsive
  seed: number // for Wiggle
  // Systems growing together; 1 when missing.
  systems?: number
  coupling?: Coupling
  gap?: number // interweave: mm between the tube surfaces of different systems, widths included
  repel?: number // interweave: 0–1, how strongly veins steer away from other systems
  tipPull?: number // join: 0–1, how strongly a tree's free tips pull the other tree
  // Tube widths, for the gap between systems: the tip's width, the widest, and Murray's exponent (Even when rule is even).
  widths?: { rule: 'murray' | 'even'; tip: number; max: number; exponent: number }
}

export type StopReason = 'reached' | 'stalled' | 'out-of-reach' | 'cap' | 'empty'

// Where a vein starts. `normal` is the surface normal there (surface roots). `entry`, inside, is the point on the
// model's skin the vessel enters through: it is drawn and exported, but never grows. `system` is which system it
// starts, 0 when missing.
export type Root = { at: Vec3; normal?: Vec3; entry?: Vec3; system?: number }

// Everything a step depends on, as plain arrays, for project files and the worker.
export type EngineState = {
  step: number
  rng: number
  x: ArrayLike<number>
  y: ArrayLike<number>
  z: ArrayLike<number>
  n?: ArrayLike<number> // surface normals, three for each point; missing or zeros inside
  parent: ArrayLike<number>
  sys?: ArrayLike<number> // the system each point belongs to; all 0 when missing
  fixed?: ArrayLike<number> // indices of entry points, which never grow
  joins: ArrayLike<number> // pairs of vein points joined by a loop, [a0, b0, a1, b1, …]
  links?: ArrayLike<number> // join: pairs of vein points where the two trees met, [a0, b0, …]
  used: ArrayLike<number> // 1 for each attractor that is used up
  done: StopReason | null
  idle?: number // steps since an attractor was last used
}

// What changed in a step, for the page's mirror.
export type StepChange = { grew: number; joined: number; linked: number; used: number[] }

// An attractor that every tree grows toward (Join).
export const SHARED = 255
const LIVE = 0, USED = 1
// Loops: at most this many nearest vein points are tested for the relative neighbourhood of a source, and a source
// farther than RN_FAR segments from every vein pulls only its nearest point.
const RN_CANDIDATES = 48
const RN_FAR = 10
// Growth that uses no attractor for longer than it takes to cross the whole model, plus this many steps, is stuck.
const IDLE_SPARE = 50
// Grow as a front: it spreads from this many kill distances in from a root's entry point.
const FRONT_INSET = 2
// Join: a tip pulls the other tree from this many kill distances away, and the trees join within one kill distance.
const TIP_REACH = 3
// How far the vein point that sees an attractor may be and still count, squared: the attraction distance, or the kill
// distance where that is longer, so a vein that reaches an attractor still uses it up; no limit by default.
const reach2 = (p: GrowthParams) => (p.attraction > 0 ? Math.max(p.attraction, p.kill) ** 2 : Infinity)
// Space forks: a branch heads back down the vein it leaves by at most 15° past square, so this is the most its
// direction may line up with the way back (cos 75°).
const BACK = Math.cos((75 * Math.PI) / 180)
// Min rise as the sine of the angle, at most that of 89°; 0 when off.
const riseSine = (p: GrowthParams) => Math.sin(Math.min(1.553, Math.max(0, p.minRise ?? 0)))

// Min rise: the unit heading h turned up, where it climbs less, to climb at sine `sin` from level, keeping its compass
// direction, as a plant holds each branch at a set angle to gravity (its gravitropic set-point angle, Digby and Firn
// 1995). Inside it turns freely; on the surface (n, the skin's unit normal, not zero) it stays in the skin's tangent
// plane, keeping the side it heads across the slope. False where no heading on the skin climbs that steeply, as on a
// flat top.
export function climb(h: Float64Array, nx: number, ny: number, nz: number, sin: number): boolean {
  const cos = Math.sqrt(Math.max(0, 1 - sin * sin))
  if (nx === 0 && ny === 0 && nz === 0) {
    if (h[2] >= sin) return true
    const flat = Math.hypot(h[0], h[1])
    if (!(flat > 1e-12)) { h[0] = 0; h[1] = 0; h[2] = 1; return true }
    h[0] = (h[0] / flat) * cos; h[1] = (h[1] / flat) * cos; h[2] = sin
    return true
  }
  // Straight up the slope (u) and level across it (w), both in the tangent plane; m is the steepest climb's sine.
  const m = Math.hypot(nx, ny)
  if (m < sin) return false
  const ux = (-nz * nx) / m, uy = (-nz * ny) / m, uz = m, wx = ny / m, wy = -nx / m
  const along = h[0] * nx + h[1] * ny + h[2] * nz
  const tx = h[0] - along * nx, ty = h[1] - along * ny, tz = h[2] - along * nz, T = Math.hypot(tx, ty, tz)
  if (!(T > 1e-9)) return false
  const a = (tx * ux + ty * uy + tz * uz) / T, b = (tx * wx + ty * wy) / T
  if (a * m >= sin) return true
  const a2 = Math.min(1, sin / m), b2 = (b < 0 ? -1 : 1) * Math.sqrt(Math.max(0, 1 - a2 * a2))
  h[0] = a2 * ux + b2 * wx; h[1] = a2 * uy + b2 * wy; h[2] = a2 * uz
  return true
}

class Grow {
  data: Float64Array | Int32Array
  length = 0
  constructor(private kind: 'f' | 'i', capacity = 1024) { this.data = kind === 'f' ? new Float64Array(capacity) : new Int32Array(capacity) }
  push(v: number) {
    if (this.length === this.data.length) {
      const next = this.kind === 'f' ? new Float64Array(this.data.length * 2) : new Int32Array(this.data.length * 2)
      next.set(this.data); this.data = next
    }
    this.data[this.length++] = v
  }
  view() { return this.data.subarray(0, this.length) }
}

export class Engine {
  params: GrowthParams
  readonly domain: Domain
  readonly ax: Float64Array
  readonly ay: Float64Array
  readonly az: Float64Array
  private anx: Float64Array
  private any: Float64Array
  private anz: Float64Array
  // The system each attractor feeds, or SHARED.
  readonly asys: Uint8Array
  // The piece of the model each attractor is on, when it has several.
  private aregion: Int32Array
  // 0 live, 1 used up.
  readonly used: Uint8Array
  // How many trees there are, and for every attractor and tree (entry s * T + t): the nearest vein point and its squared
  // distance, and the nearest vein point that sees the attractor, within reach, and its squared distance (-1 and
  // Infinity when none does).
  private T: number
  private best: Float64Array
  private owner: Int32Array
  private seen: Int32Array
  private seenD2: Float64Array
  // The vein points the caches cover: all of them, except while junctions are added when growth stops.
  private known = 0
  // The attractor and entry a search for the nearest point that sees it is for, a point known not to, and the search's
  // test, made once.
  private seekS = 0
  private seekE = 0
  private seekSkip = -1
  private readonly seekVisit = (id: number, d2: number) => {
    if (id === this.seekSkip || !this.seesFresh(id, this.seekS)) return false
    this.seen[this.seekE] = id; this.seenD2[this.seekE] = d2
    return true
  }
  private readonly seekAccept = (id: number) => id !== this.seekSkip && this.seesFresh(id, this.seekS)
  private xs = new Grow('f')
  private ys = new Grow('f')
  private zs = new Grow('f')
  private nxs = new Grow('f')
  private nys = new Grow('f')
  private nzs = new Grow('f')
  private parents = new Grow('i')
  private depths = new Grow('i')
  private roots = new Grow('i') // the root each vein point grew from
  private kids = new Grow('i') // children of each vein point
  private firstKid = new Grow('i') // each vein point's children, as a list: its first, and each one's next sibling
  private nextKid = new Grow('i')
  private ends = new Grow('i') // vein ends each point feeds, for widths
  private sysOf = new Grow('i') // the system each point belongs to
  private fixedFlag = new Grow('i') // 1 for entry points
  private linked = new Grow('i') // 1 for points where the two trees met (Join)
  private regionOf = new Grow('i') // the piece of the model each point is on, when it has several
  private grownOn = new Set<number>() // pieces with a growing vein point of each tree, as piece * T + tree
  private joinList = new Grow('i')
  private linkList = new Grow('i')
  private grid: PointGrid
  private rng: Rng
  step = 0
  done: StopReason | null = null
  idle = 0
  live: number
  // Scratch, reused every step.
  private pullX = new Float64Array(0)
  private pullY = new Float64Array(0)
  private pullZ = new Float64Array(0)
  private pullN = new Float64Array(0)
  private head = new Int32Array(0)
  private out = new Float64Array(6)
  private heading = new Float64Array(3)
  private unspaced = false // taking a step again without Space forks
  // Front: the step each attractor appears at; all 0 without it. Worked out from the roots, so a saved growth resumes
  // as it would have gone on.
  private appear: Int32Array
  // How often Space forks moved a branch, made one wait, left one out, and took a step again without it.
  spacing = { moved: 0, waited: 0, dropped: 0, retakes: 0 }

  constructor(domain: Domain, attractors: Attractors, params: GrowthParams, from: { roots: Root[] } | { state: EngineState }) {
    this.domain = domain
    this.params = { ...params }
    this.T = Math.max(1, Math.min(3, Math.floor(params.systems ?? 1)))
    const k = Math.floor(attractors.p.length / 3)
    this.ax = new Float64Array(k); this.ay = new Float64Array(k); this.az = new Float64Array(k)
    this.anx = new Float64Array(k); this.any = new Float64Array(k); this.anz = new Float64Array(k)
    this.asys = new Uint8Array(k)
    for (let i = 0; i < k; i++) {
      this.ax[i] = attractors.p[i * 3]; this.ay[i] = attractors.p[i * 3 + 1]; this.az[i] = attractors.p[i * 3 + 2]
      if (attractors.n) { this.anx[i] = attractors.n[i * 3]; this.any[i] = attractors.n[i * 3 + 1]; this.anz[i] = attractors.n[i * 3 + 2] }
      // One system: every attractor feeds it. Join shares them all; Interweave keeps each attractor's own system.
      const s = attractors.sys ? attractors.sys[i] : 0
      this.asys[i] = this.T === 1 ? 0 : this.joining ? SHARED : Math.min(this.T - 1, s === SHARED ? 0 : s)
    }
    this.aregion = new Int32Array(k)
    if (this.pieced) for (let i = 0; i < k; i++) this.aregion[i] = domain.region!(this.ax[i], this.ay[i], this.az[i])
    this.used = new Uint8Array(k)
    this.appear = new Int32Array(k)
    this.best = new Float64Array(k * this.T).fill(Infinity)
    this.owner = new Int32Array(k * this.T).fill(-1)
    this.seen = new Int32Array(k * this.T).fill(-1)
    this.seenD2 = new Float64Array(k * this.T).fill(Infinity)
    this.grid = new PointGrid(Math.max(1e-6, 2.5 * params.segment), domain.centre)
    if ('roots' in from) {
      this.rng = new Rng(params.seed)
      for (const root of from.roots) this.placeRoot(root)
    } else {
      const s = from.state
      this.rng = new Rng(params.seed, s.rng)
      this.step = s.step
      this.done = s.done
      this.idle = s.idle ?? 0
      const fixed = new Set(Array.from(s.fixed ?? []))
      for (let i = 0; i < s.x.length; i++) {
        const n = s.n
        this.addPoint(s.x[i], s.y[i], s.z[i], n ? n[i * 3] : 0, n ? n[i * 3 + 1] : 0, n ? n[i * 3 + 2] : 0, s.parent[i], fixed.has(i), s.sys ? Math.min(this.T - 1, s.sys[i]) : 0)
      }
      for (let i = 0; i < s.joins.length; i++) this.joinList.push(s.joins[i])
      const links = s.links ?? []
      for (let i = 0; i + 1 < links.length; i += 2) this.link(links[i], links[i + 1])
      for (let i = 0; i < k && i < s.used.length; i++) this.used[i] = s.used[i] ? USED : LIVE
    }
    this.live = this.used.reduce((n, u) => n + (u === LIVE ? 1 : 0), 0)
    this.setFront()
    this.refreshNearest(0)
  }

  // Front (GrowthParams.front): each attractor appears at the step a front spreading from its own system's roots at an
  // even pace reaches it, the farthest at the last step. A Join attractor counts from the nearest root of either tree;
  // one with no root of its system is there from the start.
  private setFront() {
    const steps = this.params.front ?? 0
    this.appear.fill(0)
    if (!(steps > 0)) return
    const X = this.xs.data, Y = this.ys.data, Z = this.zs.data, UP = this.parents.data, SYS = this.sysOf.data
    const roots: number[] = []
    for (let v = 0; v < this.xs.length; v++) if (UP[v] < 0) roots.push(v)
    // The front spreads from a little way in from each root that enters through the skin: FRONT_INSET kill distances
    // along its way in, from the entry point to the first vein point. From the entry itself the attractors beside it
    // on the skin came first, so the trunk forked against the skin, and its tubes, widened as the tree grew, bulged up
    // to 0.6 mm out of the model there. A root with no entry point spreads it from itself.
    const centre = roots.map(r => {
      let c = r
      if (this.fixedFlag.data[r]) for (let v = r + 1; v < this.xs.length; v++) if (UP[v] === r) { c = v; break }
      const dx = X[c] - X[r], dy = Y[c] - Y[r], dz = Z[c] - Z[r], L = Math.hypot(dx, dy, dz)
      const k = L > 0 ? (FRONT_INSET * this.params.kill) / L : 0
      return [X[c] + dx * k, Y[c] + dy * k, Z[c] + dz * k]
    })
    const d = new Float64Array(this.ax.length)
    let far = 0
    for (let s = 0; s < this.ax.length; s++) {
      let near = Infinity
      roots.forEach((r, i) => { if (this.asys[s] === SHARED || SYS[r] === this.asys[s]) near = Math.min(near, Math.hypot(this.ax[s] - centre[i][0], this.ay[s] - centre[i][1], this.az[s] - centre[i][2])) })
      d[s] = near
      if (Number.isFinite(near) && near > far) far = near
    }
    for (let s = 0; s < this.ax.length; s++) this.appear[s] = Number.isFinite(d[s]) && far > 0 ? Math.ceil((d[s] / far) * steps) : 0
  }

  // Attractors still to appear as the front spreads.
  get pending(): number {
    let n = 0
    for (let s = 0; s < this.ax.length; s++) if (this.used[s] === LIVE && this.appear[s] > this.step) n++
    return n
  }

  private get joining() { return this.T === 2 && this.params.coupling === 'join' }
  // Whether the model is in pieces that veins stay on.
  private get pieced() { return (this.domain.regions ?? 1) > 1 && !!this.domain.region }
  private get interweaving() { return this.T > 1 && !this.joining }
  private get idleLimit() { return Math.ceil(this.domain.span / Math.max(1e-9, this.params.segment)) + IDLE_SPARE }

  get systems(): number { return this.T }
  get points(): number { return this.xs.length }
  get x(): Float64Array { return this.xs.view() as Float64Array }
  get y(): Float64Array { return this.ys.view() as Float64Array }
  get z(): Float64Array { return this.zs.view() as Float64Array }
  get parent(): Int32Array { return this.parents.view() as Int32Array }
  get sys(): Int32Array { return this.sysOf.view() as Int32Array }
  get joins(): Int32Array { return this.joinList.view() as Int32Array }
  get links(): Int32Array { return this.linkList.view() as Int32Array }
  get rngState(): number { return this.rng.state }
  // Normals, three per point.
  normals(from = 0): Float64Array {
    const n = this.xs.length, out = new Float64Array((n - from) * 3)
    for (let i = from; i < n; i++) { out[(i - from) * 3] = this.nxs.data[i]; out[(i - from) * 3 + 1] = this.nys.data[i]; out[(i - from) * 3 + 2] = this.nzs.data[i] }
    return out
  }
  fixedPoints(): number[] {
    const out: number[] = []
    for (let i = 0; i < this.xs.length; i++) if (this.fixedFlag.data[i]) out.push(i)
    return out
  }
  // Live attractors on a piece of the model where no vein of theirs grows: only a root there can reach them.
  rootless(): number {
    if (!this.pieced) return 0
    const T = this.T
    let n = 0
    for (let s = 0; s < this.ax.length; s++) {
      if (this.used[s] !== LIVE) continue
      const r = this.aregion[s] * T, a = this.asys[s]
      let fed = false
      for (let t = 0; t < T && !fed; t++) if ((a === SHARED || a === t) && this.grownOn.has(r + t)) fed = true
      if (!fed) n++
    }
    return n
  }

  // Attractors used up with no vein of theirs within two kill distances, once growth has stopped: Space forks left out
  // the branches to them, as wide tubes need room between their forks.
  missed(): number {
    if (!this.done) return 0
    const T = this.T, far = (2 * this.params.kill) ** 2, near = new Uint8Array(this.ax.length)
    for (let t = 0; t < T; t++) {
      const ids = this.growing(t, 0)
      if (!ids.length) continue
      const tree = new PointTree(this.xs.data, this.ys.data, this.zs.data, ids)
      for (let s = 0; s < near.length; s++) {
        if (this.used[s] !== USED || near[s] || !this.feeds(s, t)) continue
        tree.nearest(this.ax[s], this.ay[s], this.az[s], far, -1)
        if (tree.bestId >= 0) near[s] = 1
      }
    }
    let n = 0
    for (let s = 0; s < near.length; s++) if (this.used[s] === USED && !near[s]) n++
    return n
  }

  // Free tips: vein ends that haven't met the other tree. In Join they are the network's dead ends.
  freeTips(): number {
    let n = 0
    for (let v = 0; v < this.xs.length; v++) if (this.isTip(v)) n++
    return n
  }

  setParams(params: GrowthParams) {
    if (params.segment !== this.params.segment) {
      // The grid's cells follow the segment length; rebuild it for the new one.
      this.grid = new PointGrid(Math.max(1e-6, 2.5 * params.segment), this.domain.centre)
      for (let i = 0; i < this.xs.length; i++) if (!this.fixedFlag.data[i]) this.grid.add(i, this.xs.data[i], this.ys.data[i], this.zs.data[i])
    }
    // Which vein points see an attractor depends on the clearance inside (sight lines keep it from the wall; on the
    // surface sight is the normals alone), and only those within reach, and inside within a kill distance of the nearest,
    // count: work them out again only when one of those changes, as a slider sends a change for each tick.
    const resee = (this.domain.kind === 'inside' && params.clearance !== this.params.clearance) || reach2(params) !== reach2(this.params)
      || (Number.isFinite(this.domain.seeBeyond) && params.kill !== this.params.kill)
    // The number of systems and how they couple are fixed for an engine; they change by starting again.
    // The front's steps, or where it spreads from (kill distances in from each root), changed: work it out again, as a
    // saved growth resumed with these settings would.
    const refront = (params.front ?? 0) !== (this.params.front ?? 0) || ((params.front ?? 0) > 0 && params.kill !== this.params.kill)
    this.params = { ...params, systems: this.params.systems, coupling: this.params.coupling }
    if (resee) this.seeAgain()
    if (refront) this.setFront()
    // New settings may let growth carry on, unless every attractor is already reached; the wait for progress starts
    // again, or growth that stopped for lack of it would stop again at once.
    if (this.done && this.done !== 'empty' && this.done !== 'reached') { this.done = null; this.idle = 0 }
  }

  // A root added while growing starts a new vein of its own.
  addRoot(root: Root) {
    const from = this.xs.length
    this.placeRoot(root)
    this.setFront()
    this.refreshNearest(from)
    if (this.done) { this.done = null; this.idle = 0 }
  }

  snapshot(): EngineState {
    return {
      step: this.step, rng: this.rng.state, x: this.x.slice(), y: this.y.slice(), z: this.z.slice(), n: this.normals(),
      parent: this.parent.slice(), sys: this.sys.slice(), fixed: this.fixedPoints(), joins: this.joins.slice(), links: this.links.slice(),
      used: this.used.slice(), done: this.done, idle: this.idle,
    }
  }

  private placeRoot(root: Root) {
    const [nx, ny, nz] = root.normal ?? [0, 0, 0]
    const system = Math.max(0, Math.min(this.T - 1, Math.floor(root.system ?? 0)))
    let parent = -1
    if (root.entry) parent = this.addPoint(root.entry[0], root.entry[1], root.entry[2], 0, 0, 0, -1, true, system)
    this.addPoint(root.at[0], root.at[1], root.at[2], nx, ny, nz, parent, false, system)
  }

  private addPoint(x: number, y: number, z: number, nx: number, ny: number, nz: number, parent: number, fixed: boolean, system: number) {
    const id = this.xs.length
    this.xs.push(x); this.ys.push(y); this.zs.push(z)
    this.nxs.push(nx); this.nys.push(ny); this.nzs.push(nz)
    this.parents.push(parent)
    this.depths.push(parent >= 0 ? this.depths.data[parent] + 1 : 0)
    // An entry point's vein counts as rooted at the point inside it, for the Pull away from the root.
    this.roots.push(parent >= 0 && !this.fixedFlag.data[parent] ? this.roots.data[parent] : id)
    this.kids.push(0)
    this.firstKid.push(-1)
    this.nextKid.push(parent >= 0 ? this.firstKid.data[parent] : -1)
    if (parent >= 0) this.firstKid.data[parent] = id
    this.ends.push(1)
    this.sysOf.push(system)
    this.fixedFlag.push(fixed ? 1 : 0)
    this.linked.push(0)
    // A grown point is on its parent's piece, as steps never leave it; a root is on the piece it was placed on.
    this.regionOf.push(parent >= 0 && !this.fixedFlag.data[parent] ? this.regionOf.data[parent] : this.pieced ? this.domain.region!(x, y, z) : 0)
    if (!fixed) this.grownOn.add(this.regionOf.data[id] * this.T + system)
    if (parent >= 0) {
      // A first child takes over its parent's end; any other adds one for every point back to the root.
      if (this.kids.data[parent] > 0) for (let a = parent; a >= 0; a = this.parents.data[a]) this.ends.data[a]++
      this.kids.data[parent]++
    }
    if (!fixed) this.grid.add(id, x, y, z)
    return id
  }

  private link(a: number, b: number) {
    this.linkList.push(a); this.linkList.push(b)
    this.linked.data[a] = 1; this.linked.data[b] = 1
  }

  private isTip(v: number) { return this.kids.data[v] === 0 && !this.fixedFlag.data[v] && !this.linked.data[v] && this.parents.data[v] >= 0 }

  // The tube's radius at a point, as Murray's law makes it from the ends the point feeds now.
  private radius(v: number): number {
    const w = this.params.widths
    if (!w) return 0
    if (w.rule === 'even') return w.tip / 2
    return Math.min(Math.max(w.tip, w.max), w.tip * this.ends.data[v] ** (1 / Math.max(1, w.exponent))) / 2
  }

  // Does attractor s feed tree t?
  private feeds(s: number, t: number) { const a = this.asys[s]; return a === SHARED || a === t }

  // The growing vein points of tree t from index `from` on. Entry points never grow, so they are never anyone's nearest.
  private growing(t: number, from: number): number[] {
    const ids: number[] = []
    for (let i = from; i < this.xs.length; i++) if (!this.fixedFlag.data[i] && this.sysOf.data[i] === t) ids.push(i)
    return ids
  }

  // Bring each attractor's nearest vein point, and its nearest that sees it, in each tree it feeds, up to date with the
  // points from index `from` on.
  private refreshNearest(from: number) {
    const T = this.T, far = reach2(this.params)
    for (let t = 0; t < T; t++) {
      const ids = this.growing(t, from)
      if (!ids.length) continue
      const tree = new PointTree(this.xs.data, this.ys.data, this.zs.data, ids)
      for (let s = 0; s < this.ax.length; s++) {
        if (this.used[s] !== LIVE || !this.feeds(s, t)) continue
        const e = s * T + t, before = this.owner[e]
        tree.nearest(this.ax[s], this.ay[s], this.az[s], this.best[e], before)
        const v = tree.bestId
        this.best[e] = tree.bestD2; this.owner[e] = v
        // Nothing new within reach: the nearest point overall is out of it.
        if (!(tree.bestD2 < far)) continue
        const lim = this.bound(e)
        // A nearer point shrinks the bound; one that sees it beyond the new bound no longer counts, and every point within
        // it is nearer, so doesn't see it.
        if (this.seen[e] >= 0 && !(this.seenD2[e] < lim)) { this.seen[e] = -1; this.seenD2[e] = Infinity }
        if (v !== before) {
          // The nearest point is new: if it sees the attractor, it is the nearest that does.
          if (this.seesFresh(v, s)) { this.seen[e] = v; this.seenD2[e] = tree.bestD2; continue }
          this.seek(tree, s, e, v, lim)
        } else if (this.seen[e] !== v) this.seek(tree, s, e, -1, lim)
        // Otherwise the nearest point sees it, and no new point is nearer.
      }
    }
    this.known = this.xs.length
  }

  // The nearest vein point that sees attractor s, with the points in `tree` too: only those nearer than the one it has
  // (all nearer points don't see it) and within `lim` are tested. Where sight is slow to test they go nearest first, and
  // the first that sees it is the nearest that does; where it is quick, depth first, as the nearest point is found.
  // `skip` is a point already known not to.
  private seek(tree: PointTree, s: number, e: number, skip: number, lim: number) {
    // On a piece of the model where this tree has no vein, nothing can see the attractor: don't look.
    if (this.pieced && !this.grownOn.has(this.aregion[s] * this.T + (e - s * this.T))) return
    const had = this.seen[e] >= 0, cap = had ? this.seenD2[e] : lim, below = had ? this.seen[e] : -1
    this.seekS = s; this.seekE = e; this.seekSkip = skip
    if (!this.domain.quickSight) { tree.ordered(this.ax[s], this.ay[s], this.az[s], cap, below, this.seekVisit); return }
    tree.nearestWhere(this.ax[s], this.ay[s], this.az[s], cap, below, this.seekAccept)
    if (tree.bestId !== below) { this.seen[e] = tree.bestId; this.seenD2[e] = tree.bestD2 }
  }

  // How far, squared, the vein point that sees an attractor may be: within reach, and no farther beyond the nearest vein
  // point than the domain allows.
  private bound(e: number): number {
    const beyond = this.domain.seeBeyond * this.params.kill
    return Math.min(reach2(this.params), beyond === Infinity ? Infinity : (Math.sqrt(this.best[e]) + beyond) ** 2)
  }

  // Search every vein point again, for new sight rules.
  private seeAgain() {
    this.seen.fill(-1); this.seenD2.fill(Infinity)
    for (let t = 0; t < this.T; t++) {
      const ids = this.growing(t, 0)
      if (!ids.length) continue
      const tree = new PointTree(this.xs.data, this.ys.data, this.zs.data, ids)
      for (let s = 0; s < this.ax.length; s++) if (this.used[s] === LIVE && this.feeds(s, t)) this.seek(tree, s, s * this.T + t, -1, this.bound(s * this.T + t))
    }
    this.known = this.xs.length
  }

  // A vein point sees an attractor on its own piece of the model only.
  private seesFresh(v: number, s: number): boolean {
    if (this.regionOf.data[v] !== this.aregion[s]) return false
    const X = this.xs.data, Y = this.ys.data, Z = this.zs.data
    return this.domain.sees(X[v], Y[v], Z[v], this.nxs.data[v], this.nys.data[v], this.nzs.data[v],
      this.ax[s], this.ay[s], this.az[s], this.anx[s], this.any[s], this.anz[s], Math.max(0, this.params.clearance))
  }

  // The steady pull for a vein point, as a unit vector, or zeros. Up is +Z, as in CAD apps and slicers.
  private pullOf(v: number): Vec3 {
    switch (this.params.pullMode) {
      case 'up': return [0, 0, 1]
      case 'down': return [0, 0, -1]
      case 'out': case 'in': {
        const X = this.xs.data, Y = this.ys.data, Z = this.zs.data
        const [cx, cy, cz] = this.params.pullMode === 'out' ? [X[this.roots.data[v]], Y[this.roots.data[v]], Z[this.roots.data[v]]] : this.domain.centre
        const sign = this.params.pullMode === 'out' ? 1 : -1
        const dx = X[v] - cx, dy = Y[v] - cy, dz = Z[v] - cz, L = Math.hypot(dx, dy, dz)
        return L > 0 ? [(sign * dx) / L, (sign * dy) / L, (sign * dz) / L] : [0, 0, 0]
      }
    }
  }

  // Segments between two vein points along the tree, or Infinity when that's more than `limit` or they grew from
  // different roots.
  private treeGap(a: number, b: number, limit: number): number {
    const parent = this.parents.data, depth = this.depths.data
    let steps = 0
    while (depth[a] > depth[b]) { a = parent[a]; if (++steps > limit) return Infinity }
    while (depth[b] > depth[a]) { b = parent[b]; if (++steps > limit) return Infinity }
    while (a !== b) {
      a = parent[a]; b = parent[b]; steps += 2
      if (a < 0 || b < 0 || steps > limit) return Infinity
    }
    return steps
  }

  // Space forks: how far along the tree a fork at v keeps others, mm. Never less than 1.5 segments, so two forks are
  // never next to each other: a vein widens as it grows on.
  private forkSpacing(v: number): number {
    return Math.max(1.5 * this.params.segment, 2 * (this.params.spaceForks ?? 0) * this.radius(v))
  }

  // Space forks leaves a branch at v out: its attractors near v are used up, as a refused step's are, since the veins
  // already there fill that space, and v doesn't grow.
  private leaveOut(v: number, list: number, pairS: number[], pairNext: number[], usedNow: number[]) {
    const X = this.xs.data, Y = this.ys.data, Z = this.zs.data, reach2 = (2 * this.forkSpacing(v) + this.params.kill) ** 2
    for (let q = list; q >= 0; q = pairNext[q]) {
      const s = pairS[q], dx = this.ax[s] - X[v], dy = this.ay[s] - Y[v], dz = this.az[s] - Z[v]
      if (this.used[s] === LIVE && dx * dx + dy * dy + dz * dz < reach2) { this.used[s] = USED; usedNow.push(s) }
    }
    this.pullX[v] = 0; this.pullY[v] = 0; this.pullZ[v] = 0; this.pullN[v] = 0; this.head[v] = -1
    this.spacing.dropped++
  }

  // Space forks (GrowthParams.spaceForks): each pulled point that would start a branch, in index order. One too near
  // another fork along the tree (one already, or one starting this step), or a fork already, hands its pulls to the
  // nearest point along the tree that has room: one with a single child, not pulled itself, no fork within its own
  // spacing, from which the branch leaves the vein at a good angle. The branch then starts there, toward the same
  // attractors. With no such point, it waits while a vein end nearby grows on, and is left out otherwise.
  private spaceForks(touched: number[], pulls: (v: number, s: number, d: number) => void, pairS: number[], pairNext: number[], usedNow: number[]): { waiting: number[]; moved: boolean } {
    const X = this.xs.data, Y = this.ys.data, Z = this.zs.data, K = this.kids.data, F0 = this.firstKid.data, NX = this.nextKid.data
    const UP = this.parents.data, FIX = this.fixedFlag.data, pullN = this.pullN, head = this.head
    const D = this.params.segment
    const starting = new Set<number>()
    const spacing = (v: number) => this.forkSpacing(v)
    // One path leads to each point of a tree, so a plain walk out from v measures them all: `from` is where each was
    // reached from, and the point it came from is the only one already met.
    const at: number[] = [], from: number[] = [], far: number[] = []
    const walk = (v: number, reach: number, meet: (w: number, d: number) => boolean): boolean => {
      at.length = from.length = far.length = 0
      at.push(v); from.push(-1); far.push(0)
      while (at.length) {
        const w = at.pop()!, back = from.pop()!, dw = far.pop()!
        if (w !== v && meet(w, dw)) return true
        for (let u = UP[w], c = F0[w]; ; u = c, c = NX[c]) {
          if (u >= 0 && u !== back) {
            const du = dw + Math.hypot(X[u] - X[w], Y[u] - Y[w], Z[u] - Z[w])
            if (du < reach) { at.push(u); from.push(w); far.push(du) }
          }
          if (c < 0) break
        }
      }
      return false
    }
    const isFork = (w: number) => K[w] >= 2 || starting.has(w)
    // Another fork within v's spacing. Forks only start during a step, so a point once crowded stays so for the rest of it.
    const full = new Set<number>()
    const crowded = (v: number) => {
      if (full.has(v)) return true
      const c = walk(v, spacing(v), isFork)
      if (c) full.add(v)
      return c
    }
    // Where a branch would head from u toward v's attractors: it must leave the vein ahead at 45° or more, or the two
    // tubes run side by side out of the fork and cross; and it must not head back down the vein it came up by more than
    // 15° past square (75° or more from it), or it runs back beside that thicker vein and the tubes cross there. A
    // branch moved along the vein to a point past its attractors would head back to them. Attractors along the vein,
    // its own end reaches.
    const apart = (v: number, u: number) => {
      let hx = 0, hy = 0, hz = 0
      for (let q = head[v]; q >= 0; q = pairNext[q]) {
        const s = pairS[q], dx = this.ax[s] - X[u], dy = this.ay[s] - Y[u], dz = this.az[s] - Z[u], d = Math.hypot(dx, dy, dz) || 1
        hx += dx / d; hy += dy / d; hz += dz / d
      }
      const hl = Math.hypot(hx, hy, hz)
      if (!(hl > 0)) return false
      for (const w of [UP[u], F0[u]]) {
        if (w < 0) continue
        const dx = X[w] - X[u], dy = Y[w] - Y[u], dz = Z[w] - Z[u], d = Math.hypot(dx, dy, dz) || 1
        if ((hx * dx + hy * dy + hz * dz) / (hl * d) > (w === UP[u] ? BACK : Math.SQRT1_2)) return false
      }
      return true
    }
    const waiting: number[] = []
    let moved = false
    for (const v of [...touched]) {
      if (K[v] === 0 || FIX[v] || !(pullN[v] > 0)) continue
      // The points of the tree nearby that a branch could move to, and how far along it each is.
      const near: number[] = [], gap: number[] = []
      let tip = false
      walk(v, 2 * spacing(v) + D, (u, d) => {
        if (FIX[u]) return false
        if (K[u] === 0) tip ||= pullN[u] > 0
        else if (K[u] === 1 && UP[u] >= 0 && pullN[u] === 0 && !starting.has(u) && !full.has(u)) { near.push(u); gap.push(d) }
        return false
      })
      // A vein end nearby that's pulled this step, while growth hasn't been idle half as long as it takes to stall: the
      // vein grows on, which makes room, or reaches attractors along it.
      const growing = tip && this.idle < this.idleLimit / 2
      if (K[v] < 2 && !crowded(v)) {
        // Room here. A branch heading off nearly along the vein waits while the vein grows on; then it starts anyway.
        if (apart(v, v) || !growing) { starting.add(v); continue }
        waiting.push(v); this.spacing.waited++; continue
      }
      // The nearest of them along the tree with room. Few have any, so only those are put in order.
      const i = near.map((_, i) => i).filter(i => !crowded(near[i])).sort((a, b) => gap[a] - gap[b] || near[a] - near[b]).find(i => apart(v, near[i]))
      // No room yet: while the vein grows on (above) it waits. Otherwise the branch isn't made: the veins already there
      // fill that space, so its attractors near them are used up, as a refused step's are.
      if (i === undefined) {
        if (growing) { waiting.push(v); this.spacing.waited++; continue }
        this.leaveOut(v, head[v], pairS, pairNext, usedNow); moved = true
        continue
      }
      const u = near[i]
      for (let q = head[v]; q >= 0; q = pairNext[q]) {
        const s = pairS[q], d = Math.hypot(this.ax[s] - X[u], this.ay[s] - Y[u], this.az[s] - Z[u])
        if (d > 0) pulls(u, s, d)
      }
      this.pullX[v] = 0; this.pullY[v] = 0; this.pullZ[v] = 0; pullN[v] = 0; head[v] = -1
      starting.add(u); moved = true; this.spacing.moved++
    }
    // Points that handed their pulls on, or wait, don't grow with the rest.
    const later = new Set(waiting)
    let kept = 0
    for (const v of touched) if (pullN[v] > 0 && !later.has(v)) touched[kept++] = v
    touched.length = kept
    return { waiting, moved }
  }

  // Grow one step. Returns what changed, or null once growth has stopped.
  stepOnce(): StepChange | null {
    if (this.done) return null
    const P = this.params, T = this.T
    const n = this.xs.length
    let growing = 0
    for (let i = 0; i < n; i++) if (!this.fixedFlag.data[i]) { growing++; break }
    if (!growing) { this.done = 'empty'; return null }
    if (this.pullN.length < n) {
      const size = Math.max(n, this.pullN.length * 2)
      this.pullX = new Float64Array(size); this.pullY = new Float64Array(size); this.pullZ = new Float64Array(size)
      this.pullN = new Float64Array(size); this.head = new Int32Array(size).fill(-1)
    }
    const X = this.xs.data, Y = this.ys.data, Z = this.zs.data, SYS = this.sysOf.data
    const pullX = this.pullX, pullY = this.pullY, pullZ = this.pullZ, pullN = this.pullN, head = this.head
    const touched: number[] = []
    const usedNow: number[] = []
    const resolved: { s: number; arrived: number[] }[] = []
    const limit = P.attraction > 0 ? P.attraction : Infinity
    let inReach = 0
    // Which attractors pull each point this step, as linked lists.
    const pairS: number[] = [], pairNext: number[] = []
    const pulls = (v: number, s: number, d: number) => {
      if (pullN[v] === 0) touched.push(v)
      pullX[v] += (this.ax[s] - X[v]) / d
      pullY[v] += (this.ay[s] - Y[v]) / d
      pullZ[v] += (this.az[s] - Z[v]) / d
      pullN[v]++
      pairS.push(s); pairNext.push(head[v]); head[v] = pairS.length - 1
    }
    const closed = P.topology === 'closed' && !this.joining
    // Front: attractors the front hasn't reached yet don't count this step.
    let pending = 0
    for (let s = 0; s < this.ax.length; s++) {
      if (this.used[s] !== LIVE) continue
      if (this.appear[s] > this.step) { pending++; continue }
      // The tree it feeds. Join: a shared attractor pulls the tree whose nearest point that sees it is nearer, as one
      // field of attractors would, so each tree takes the space nearest it and the two meet between (ties go to the
      // first tree).
      let t = this.asys[s], near = Infinity
      if (t === SHARED) {
        t = 0
        for (let u = 0; u < T; u++) {
          near = Math.min(near, this.best[s * T + u])
          if (this.seenD2[s * T + u] < this.seenD2[s * T + t]) t = u
        }
      } else near = this.best[s * T + t]
      const e = s * T + t, v = this.seen[e], d = Math.sqrt(this.seenD2[e])
      // Used up by a vein that sees it and reaches it.
      if (!closed && v >= 0 && d < P.kill) { this.used[s] = USED; usedNow.push(s); continue }
      // In reach, even of veins that can't see it: growth that stops with only these left has stalled, not run out of
      // reach.
      if (!(Math.sqrt(near) < limit)) continue
      inReach++
      if (v < 0 || !(d < limit)) continue
      // Loops: far from every vein, the nearest point that sees it is the one that matters, and finding the whole
      // neighbourhood would search a wide empty space; loops only form once veins come near.
      if (!closed || d > Math.max(RN_FAR * P.segment, 2 * P.kill)) { pulls(v, s, d); continue }
      const rn = this.neighbourhood(s, d)
      if (!rn.length) continue
      const away = rn.filter(([, du]) => !(du < P.kill))
      if (!away.length) { resolved.push({ s, arrived: rn.map(([u]) => u) }); continue }
      for (const [u, du] of away) pulls(u, s, du)
    }

    // Join: each free tip pulls the nearest point of the other tree that sees it, and the two join once within the kill
    // distance. Tips are taken in order, so the result never depends on timing.
    let linkedNow = 0
    if (this.joining) {
      const reach = TIP_REACH * P.kill, w = Math.max(0, Math.min(1, P.tipPull ?? 0.6)), REG = this.regionOf.data
      const clear = Math.max(0, P.clearance)
      for (let v = 0; v < n; v++) {
        if (!this.isTip(v)) continue
        const other = 1 - SYS[v]
        let u = -1, best = reach * reach
        this.grid.near(X[v], Y[v], Z[v], reach, X, Y, Z, (id, d2) => {
          if (SYS[id] === other && REG[id] === REG[v] && (d2 < best || (d2 === best && id < u))) { best = d2; u = id }
        })
        if (u < 0) continue
        const d = Math.sqrt(best)
        const ok = this.domain.joins(X[u], Y[u], Z[u], this.nxs.data[u], this.nys.data[u], this.nzs.data[u],
          X[v], Y[v], Z[v], this.nxs.data[v], this.nys.data[v], this.nzs.data[v], clear)
        if (!ok) continue
        if (d < P.kill) { this.link(v, u); linkedNow++; continue }
        if (!(w > 0) || this.linked.data[u]) continue
        if (pullN[u] === 0) touched.push(u)
        pullX[u] += (w * (X[v] - X[u])) / d
        pullY[u] += (w * (Y[v] - Y[u])) / d
        pullZ[u] += (w * (Z[v] - Z[u])) / d
        pullN[u] += w
      }
    }
    const spacingOn = (P.spaceForks ?? 0) > 0 && !closed && !this.joining
    const spaced = spacingOn && !this.unspaced ? this.spaceForks(touched, pulls, pairS, pairNext, usedNow) : { waiting: [], moved: false }
    const waiting = spaced.waiting
    touched.sort((a, b) => a - b)

    // Grow the pulled points, all from the positions before this step.
    const D = P.segment, crowd2 = (P.crowd * D) ** 2, clear = Math.max(0, P.clearance), sinRise = riseSine(P), H = this.heading
    const gap = this.interweaving ? Math.max(0, P.gap ?? 0) : 0
    const repel = this.interweaving ? Math.max(0, Math.min(1, P.repel ?? 0)) : 0
    // The widest tube anywhere, to bound how far the gap test must look.
    const widest = this.params.widths ? Math.max(this.params.widths.tip, this.params.widths.max) / 2 : 0
    const newX: number[] = [], newY: number[] = [], newZ: number[] = [], newN: number[] = [], newParent: number[] = []
    // A refused step uses up the attractors it would have come close to: a vein or the wall already fills that space.
    const covered = (P.kill + P.crowd * D) ** 2
    const refuse = (list: number, px: number, py: number, pz: number) => {
      if (closed) return
      for (let k = list; k >= 0; k = pairNext[k]) {
        const s = pairS[k]
        if (this.used[s] !== LIVE) continue
        const dx = this.ax[s] - px, dy = this.ay[s] - py, dz = this.az[s] - pz
        if (dx * dx + dy * dy + dz * dz < covered) { this.used[s] = USED; usedNow.push(s) }
      }
    }
    const out = this.out
    // The pulled points grow; branches waiting for room (Space forks) grow too when nothing else did, so growth never
    // stops on them.
    for (const batch of [touched, waiting]) {
      if (batch === waiting && (newX.length || usedNow.length)) break
      for (const v of batch) {
        const count = pullN[v], list = head[v]
        // Space forks: a fork never takes a third branch, not even when growth would otherwise stop (a branch that
        // waited for room, or a step taken again without the rule). It's left out instead.
        if (spacingOn && (batch === waiting || this.unspaced) && this.kids.data[v] >= 2) { this.leaveOut(v, list, pairS, pairNext, usedNow); continue }
        const tx = pullX[v] / count, ty = pullY[v] / count, tz = pullZ[v] / count
        pullX[v] = 0; pullY[v] = 0; pullZ[v] = 0; pullN[v] = 0; head[v] = -1
        let vx = tx, vy = ty, vz = tz
        if (P.inertia > 0 && (P.headingEndsOnly === false || this.kids.data[v] === 0)) {
          const p = this.parents.data[v]
          let hx = 0, hy = 0, hz = 0
          if (p >= 0) {
            const dx = X[v] - X[p], dy = Y[v] - Y[p], dz = Z[v] - Z[p], mag = Math.hypot(dx, dy, dz) || 1
            hx = dx / mag; hy = dy / mag; hz = dz / mag
          }
          vx = tx * (1 - P.inertia) + hx * P.inertia
          vy = ty * (1 - P.inertia) + hy * P.inertia
          vz = tz * (1 - P.inertia) + hz * P.inertia
        }
        if (P.wiggle > 0) {
          vx += (this.rng.next() - 0.5) * P.wiggle
          vy += (this.rng.next() - 0.5) * P.wiggle
          vz += (this.rng.next() - 0.5) * P.wiggle
        }
        if (P.pull > 0) {
          // Pull bends a vein toward its direction but never turns it back: the part of it that points against the
          // vein's attractors is left out (as Vessel Studio 2D 1.8.0 does). Added whole, a vein growing against the pull
          // had almost no drive left, so Wiggle and its other attractors swung it side to side, or it couldn't grow.
          let [gx, gy, gz] = this.pullOf(v)
          const tl = Math.hypot(tx, ty, tz)
          if (tl > 0) {
            const back = (gx * tx + gy * ty + gz * tz) / tl
            if (back < 0) { gx -= (back * tx) / tl; gy -= (back * ty) / tl; gz -= (back * tz) / tl }
          }
          vx += gx * P.pull; vy += gy * P.pull; vz += gz * P.pull
        }
        const own = SYS[v]
        if (repel > 0) {
          // Steer away from other systems' veins nearby. The push points away from them and is as strong as Repel when one
          // is close, never stronger, so the veins still follow their own attractors.
          const R = gap + 2 * widest + 2 * D
          let rx = 0, ry = 0, rz = 0, closest = 0
          this.grid.near(X[v], Y[v], Z[v], R, X, Y, Z, (id, d2) => {
            if (SYS[id] === own || d2 <= 0) return
            const d = Math.sqrt(d2), f = 1 - d / R
            if (f > closest) closest = f
            rx += ((X[v] - X[id]) / d) * f; ry += ((Y[v] - Y[id]) / d) * f; rz += ((Z[v] - Z[id]) / d) * f
          })
          const L = Math.hypot(rx, ry, rz)
          if (L > 0) { const k = (repel * closest) / L; vx += rx * k; vy += ry * k; vz += rz * k }
        }
        const mag = Math.hypot(vx, vy, vz)
        if (!(mag > 1e-12)) continue
        let hx = vx / mag, hy = vy / mag, hz = vz / mag
        // A step that another system's tube blocks turns away from it and tries again, three times at most, so veins pass
        // round each other's vessels. It uses up no attractors: they can still be reached the long way round.
        const tries = this.interweaving ? 4 : 1
        for (let attempt = 0; attempt < tries; attempt++) {
          const placed = this.place(v, hx, hy, hz, D, clear, out, sinRise)
          // Where it aimed, turned up for Min rise.
          hx = H[0]; hy = H[1]; hz = H[2]
          if (!placed) {
            if (attempt === 0) refuse(list, X[v] + hx * D, Y[v] + hy * D, Z[v] + hz * D)
            break
          }
          const px = out[0], py = out[1], pz = out[2]
          if (crowd2 > 0) {
            let crowded = false
            this.grid.near(px, py, pz, P.crowd * D, X, Y, Z, id => { if (id !== v && SYS[id] === own) { crowded = true; return true } })
            if (!crowded) for (let i = 0; i < newX.length; i++) {
              if (SYS[newParent[i]] !== own) continue
              const dx = newX[i] - px, dy = newY[i] - py, dz = newZ[i] - pz
              if (dx * dx + dy * dy + dz * dz < crowd2) { crowded = true; break }
            }
            // Nor alongside the vein it grows from: the segment into v, measured along its length, not only at its ends.
            // A root's segment from its entry point is as long as the root is deep, so a branch could start back up beside
            // it, a few degrees off, and the two tubes then bulge into one far out at the root.
            const up = this.parents.data[v]
            if (!crowded && up >= 0) {
              const ux = X[up] - X[v], uy = Y[up] - Y[v], uz = Z[up] - Z[v], L2 = ux * ux + uy * uy + uz * uz
              const t = L2 > 0 ? Math.max(0, Math.min(1, ((px - X[v]) * ux + (py - Y[v]) * uy + (pz - Z[v]) * uz) / L2)) : 0
              const dx = X[v] + t * ux - px, dy = Y[v] + t * uy - py, dz = Z[v] + t * uz - pz
              if (dx * dx + dy * dy + dz * dz < crowd2) crowded = true
            }
            if (crowded) { if (attempt === 0) refuse(list, px, py, pz); break }
          }
          // The new tube, as wide as a tip, must keep the gap from every other system's tube as wide as it is now.
          let blocker = -1, bx = 0, by = 0, bz = 0
          if (this.interweaving) {
            const mine = this.params.widths ? this.params.widths.tip / 2 : 0
            this.grid.near(px, py, pz, gap + mine + widest, X, Y, Z, (id, d2) => {
              if (SYS[id] === own) return
              const need = gap + mine + this.radius(id)
              if (d2 < need * need) { blocker = id; bx = X[id]; by = Y[id]; bz = Z[id]; return true }
            })
            if (blocker < 0) for (let i = 0; i < newX.length; i++) {
              if (SYS[newParent[i]] === own) continue
              const dx = newX[i] - px, dy = newY[i] - py, dz = newZ[i] - pz, need = gap + 2 * mine
              if (dx * dx + dy * dy + dz * dz < need * need) { blocker = i; bx = newX[i]; by = newY[i]; bz = newZ[i]; break }
            }
          }
          if (blocker < 0) { newX.push(px); newY.push(py); newZ.push(pz); newN.push(out[3], out[4], out[5]); newParent.push(v); break }
          // Turn away from the blocking vein, more on each try.
          const ox = px - bx, oy = py - by, oz = pz - bz, oL = Math.hypot(ox, oy, oz) || 1, k = 0.75 * 2 ** attempt
          hx += (ox / oL) * k; hy += (oy / oL) * k; hz += (oz / oL) * k
          const hL = Math.hypot(hx, hy, hz) || 1
          hx /= hL; hy /= hL; hz /= hL
        }
      }
    }
    for (const v of waiting) { pullX[v] = 0; pullY[v] = 0; pullZ[v] = 0; pullN[v] = 0; head[v] = -1 }
    // A step that Space forks changed and that then grew nothing and used up nothing (a branch moved somewhere it
    // couldn't grow, or left out with attractors farther off) is taken again without it, so growth never stops for it.
    if ((spaced.moved || waiting.length) && !newX.length && !usedNow.length && !pending) {
      this.unspaced = true; this.spacing.retakes++
      try { return this.stepOnce() } finally { this.unspaced = false }
    }
    const from = this.xs.length
    for (let i = 0; i < newX.length; i++) this.addPoint(newX[i], newY[i], newZ[i], newN[i * 3], newN[i * 3 + 1], newN[i * 3 + 2], newParent[i], false, SYS[newParent[i]])

    // Loops: each resolved source becomes a junction joined to every vein that arrived, unless two arrivals are close
    // along the tree, which would close a tiny bulb.
    let joined = 0
    for (const { s, arrived: all } of resolved) {
      this.used[s] = USED; usedNow.push(s)
      joined += this.junction(s, all)
    }
    this.refreshNearest(from)
    const grew = this.xs.length - from
    this.step++
    // While the front spreads, growth waits for it: a step that grows nothing doesn't count toward stopping.
    this.idle = usedNow.length > 0 || linkedNow > 0 || pending > 0 ? 0 : this.idle + 1

    // Join keeps going while tips still find the other tree, after the last attractor is used.
    const tipsBusy = this.joining && (linkedNow > 0 || grew > 0) && this.live - usedNow.length === 0
    let stop: StopReason | null = null
    if (this.live - usedNow.length === 0 && !tipsBusy) stop = 'reached'
    else if (this.xs.length >= P.maxPoints) stop = 'cap'
    else if (!pending && ((grew === 0 && usedNow.length === 0 && linkedNow === 0) || this.idle >= this.idleLimit)) {
      if (closed) for (const settled of this.settleLoops()) usedNow.push(settled)
      stop = this.live - usedNow.length === 0 ? 'reached' : inReach === 0 ? 'out-of-reach' : 'stalled'
    }
    // Join: when growth stops, loose tips join the other tree if it is within reach and the join keeps the rules.
    if (stop && this.joining) linkedNow += this.settleLinks()
    // Loops: when growth stops, vein ends that stopped just short of another vein close the loop there.
    if (stop && closed) joined += this.closeNearMisses()
    this.done = stop
    this.live -= usedNow.length
    return { grew, joined, linked: linkedNow, used: usedNow }
  }

  // A growth step from vein point v along the unit heading h, placed by the domain; false when it refuses. It leaves the
  // heading it aimed along in `heading`. With Min rise (`sin`, its sine) the heading first turns up to climb at least
  // that steeply, and the step is refused where the skin is too flat to. A step that still lands climbing less, as a
  // curved skin can bend it flatter than it set out, aims once more, steeper by twice the shortfall, and is refused if it
  // falls short again. Inside, a step lands where it aims.
  private place(v: number, hx: number, hy: number, hz: number, D: number, clear: number, out: Float64Array, sin: number): boolean {
    const x = this.xs.data[v], y = this.ys.data[v], z = this.zs.data[v], nx = this.nxs.data[v], ny = this.nys.data[v], nz = this.nzs.data[v]
    const region = this.regionOf.data[v], H = this.heading
    H[0] = hx; H[1] = hy; H[2] = hz
    if (sin > 0 && !climb(H, nx, ny, nz, sin)) return false
    if (!this.domain.step(x, y, z, nx, ny, nz, H[0], H[1], H[2], D, clear, out, region)) return false
    if (!(sin > 0)) return true
    const rise = () => { const d = Math.hypot(out[0] - x, out[1] - y, out[2] - z); return d > 0 ? (out[2] - z) / d : -1 }
    const got = rise()
    if (got >= sin - 1e-9) return true
    const ax = H[0], ay = H[1], az = H[2]
    if (!climb(H, nx, ny, nz, Math.min(1, sin + 2 * (sin - got)))) { H[0] = ax; H[1] = ay; H[2] = az; return false }
    return this.domain.step(x, y, z, nx, ny, nz, H[0], H[1], H[2], D, clear, out, region) && rise() >= sin - 1e-9
  }

  // Whether the straight line from vein point v to (x, y, z) climbs at sine `sin` or more.
  private climbsTo(v: number, x: number, y: number, z: number, sin: number): boolean {
    const dz = z - this.zs.data[v], d = Math.hypot(x - this.xs.data[v], y - this.ys.data[v], dz)
    return d > 0 && dz / d >= sin - 1e-9
  }

  // Join, at the end: each loose tip within two kill distances of the other tree joins its nearest point there, if the
  // straight join keeps the domain's rules, so near misses still connect. Returns the number of joins.
  private settleLinks(): number {
    const P = this.params, reach = 2 * P.kill, clear = Math.max(0, P.clearance)
    const X = this.xs.data, Y = this.ys.data, Z = this.zs.data, SYS = this.sysOf.data, REG = this.regionOf.data
    let made = 0
    for (let v = 0; v < this.xs.length; v++) {
      if (!this.isTip(v)) continue
      const other = 1 - SYS[v]
      let u = -1, best = reach * reach
      this.grid.near(X[v], Y[v], Z[v], reach, X, Y, Z, (id, d2) => { if (SYS[id] === other && REG[id] === REG[v] && (d2 < best || (d2 === best && id < u))) { best = d2; u = id } })
      if (u < 0) continue
      if (!this.domain.joins(X[u], Y[u], Z[u], this.nxs.data[u], this.nys.data[u], this.nzs.data[u], X[v], Y[v], Z[v], this.nxs.data[v], this.nys.data[v], this.nzs.data[v], clear)) continue
      this.link(v, u)
      made++
    }
    return made
  }

  // Loops, at the end: a vein end (no child, no join) within the kill distance of another vein point of its own system
  // and piece, more than minLoop segments away along the tree, joins its nearest such point, if the straight join keeps
  // the domain's rules (clear of the wall inside, of the rims on the surface) and, interwoven, the gap from the other
  // systems' tubes. Without it, a vein that lost the attractor it grew toward, as another vein reached it first, stops
  // a hair short of its neighbour, leaving the loop open (Vessel Studio 1.6.0). Returns the number of joins.
  private closeNearMisses(): number {
    const P = this.params, n = this.xs.length, T = this.T, clear = Math.max(0, P.clearance)
    const X = this.xs.data, Y = this.ys.data, Z = this.zs.data, NX = this.nxs.data, NY = this.nys.data, NZ = this.nzs.data
    const SYS = this.sysOf.data, REG = this.regionOf.data
    const joined = new Uint8Array(n), L = this.joinList.data
    for (let i = 0; i < this.joinList.length; i++) joined[L[i]] = 1
    let made = 0
    for (let v = 0; v < n; v++) {
      if (this.kids.data[v] !== 0 || joined[v] || this.fixedFlag.data[v] || this.parents.data[v] < 0) continue
      let u = -1, near = P.kill * P.kill
      this.grid.near(X[v], Y[v], Z[v], P.kill, X, Y, Z, (id, d2) => {
        if (id === v || (T > 1 && SYS[id] !== SYS[v]) || REG[id] !== REG[v] || !(d2 < near || (d2 === near && id < u))) return
        if (this.treeGap(v, id, P.minLoop) > P.minLoop) { near = d2; u = id }
      })
      if (u < 0 || !this.domain.joins(X[v], Y[v], Z[v], NX[v], NY[v], NZ[v], X[u], Y[u], Z[u], NX[u], NY[u], NZ[u], clear)) continue
      if (this.interweaving && this.crossesOther(v, u)) continue
      this.joinList.push(v); this.joinList.push(u)
      joined[v] = 1; joined[u] = 1
      made++
    }
    return made
  }

  // Interweave: whether a tip-wide tube from vein point a to b would come nearer another system's tube than the gap.
  private crossesOther(a: number, b: number): boolean {
    const P = this.params, X = this.xs.data, Y = this.ys.data, Z = this.zs.data, SYS = this.sysOf.data, own = SYS[a]
    const gap = Math.max(0, P.gap ?? 0), mine = P.widths ? P.widths.tip / 2 : 0
    const widest = P.widths ? Math.max(P.widths.tip, P.widths.max) / 2 : 0
    const len = Math.hypot(X[b] - X[a], Y[b] - Y[a], Z[b] - Z[a]), k = Math.max(1, Math.ceil(len / (0.25 * Math.max(1e-9, P.segment))))
    for (let i = 0; i <= k; i++) {
      const t = i / k, px = X[a] + (X[b] - X[a]) * t, py = Y[a] + (Y[b] - Y[a]) * t, pz = Z[a] + (Z[b] - Z[a]) * t
      let hit = false
      this.grid.near(px, py, pz, gap + mine + widest, X, Y, Z, (id, d2) => {
        if (SYS[id] === own) return
        const need = gap + mine + this.radius(id)
        if (d2 < need * need) { hit = true; return true }
      })
      if (hit) return true
    }
    return false
  }

  // A junction at source s, joined to the veins that arrived there and whose joins keep the domain's rules. Returns the
  // number of joins made.
  private junction(s: number, all: number[]): number {
    const P = this.params, sin = riseSine(P)
    const arrived = this.clearArrivals(s, all)
    if (arrived.length < 2) return 0
    // Min rise: the junction grows from the nearest arrival it climbs from steeply enough, so it is never a low point
    // printed over nothing; the others join it as short bridges. With none, no loop closes there.
    const first = sin > 0 ? arrived.find(v => this.climbsTo(v, this.ax[s], this.ay[s], this.az[s], sin)) : arrived[0]
    if (first === undefined) return 0
    const others = arrived.filter(v => v !== first && this.treeGap(v, first, P.minLoop) > P.minLoop)
    if (!others.length) return 0
    const j = this.addPoint(this.ax[s], this.ay[s], this.az[s], this.anx[s], this.any[s], this.anz[s], first, false, this.sysOf.data[first])
    for (const v of others) { this.joinList.push(v); this.joinList.push(j) }
    return others.length
  }

  // Stuck with loops: a source that veins did reach joins them there and is used up. One no vein reached stays, so the
  // page can say it's out of reach. Only the kill distance round each source is searched, so this stays quick.
  private settleLoops(): number[] {
    const P = this.params, out: number[] = []
    const from = this.xs.length
    for (let s = 0; s < this.ax.length; s++) {
      if (this.used[s] !== LIVE) continue
      const e = s * this.T + this.asys[s]
      if (!(this.seen[e] >= 0 && Math.sqrt(this.seenD2[e]) < P.kill)) continue
      const found = this.neighbourhood(s, 0, P.kill).map(([v]) => v)
      if (!found.length) continue
      this.used[s] = USED; out.push(s)
      this.junction(s, found)
    }
    if (this.xs.length > from) this.refreshNearest(from)
    return out
  }

  // The veins that arrived at source s whose straight join to it keeps the domain's rules.
  private clearArrivals(s: number, arrived: number[]): number[] {
    const clear = Math.max(0, this.params.clearance)
    const X = this.xs.data, Y = this.ys.data, Z = this.zs.data
    return arrived.filter(v => this.domain.joins(X[v], Y[v], Z[v], this.nxs.data[v], this.nys.data[v], this.nzs.data[v],
      this.ax[s], this.ay[s], this.az[s], this.anx[s], this.any[s], this.anz[s], clear))
  }

  // The relative neighbourhood of source s among its own system's vein points that see it: v counts unless some u that
  // sees it too is nearer the source than v and nearer v than the source is (Runions 2005, Eq. 2). A vein across a wall
  // can't grow to the source, so it doesn't keep another from it. Nearest first, from the first RN_CANDIDATES points that
  // see it. `within` limits the search to that distance instead of one set by the nearest vein point that sees it.
  private neighbourhood(s: number, nearest: number, within?: number): [number, number][] {
    const P = this.params, qx = this.ax[s], qy = this.ay[s], qz = this.az[s], t = this.asys[s], T = this.T
    const first = this.seen[s * T + t], firstD2 = this.seenD2[s * T + t]
    if (first < 0) return []
    const reach = within ?? Math.min(P.attraction > 0 ? P.attraction : Infinity, 2.5 * nearest + 2 * P.segment)
    const found: [number, number][] = []
    const X = this.xs.data, Y = this.ys.data, Z = this.zs.data, SYS = this.sysOf.data
    this.grid.near(qx, qy, qz, within ?? Math.max(reach, nearest * 1.000001 + 1e-9), X, Y, Z, (id, d2) => {
      if (T === 1 || SYS[id] === t) found.push([id, d2])
    })
    found.sort((a, b) => a[1] - b[1] || a[0] - b[0])
    const seeing: number[] = [], out: [number, number][] = []
    for (let i = 0; i < found.length && seeing.length < RN_CANDIDATES; i++) {
      const [v, d2] = found[i]
      // Points the caches know that are nearer than the nearest that sees the source don't see it; junctions made since
      // are tested.
      if (v < this.known && (d2 < firstD2 || (d2 === firstD2 && v < first))) continue
      if (v !== first && !this.seesFresh(v, s)) continue
      const dv = Math.sqrt(d2)
      let open = true
      for (let k = 0; k < seeing.length && open; k++) {
        const u = seeing[k]
        if (Math.hypot(X[u] - X[v], Y[u] - Y[v], Z[u] - Z[v]) <= dv) open = false
      }
      seeing.push(v)
      if (open) out.push([v, dv])
    }
    return out
  }
}
