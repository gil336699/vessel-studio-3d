// Tree mode (from the contest QA's jewelry tree): a crown made from a few measurements instead of a model file, grown
// into from its trunk, and roots grown across the bed. With Solid tubes the roots climb to the trunk's side, each at its
// own height, with a flared collar at the trunk's foot; with Smooth tubes they grow from four buttresses that meet in the
// middle of the trunk's foot.
import type { MeshData } from './mesh'
import { Engine, type GrowthParams } from '../veins/engine'
import { scatterSurface, SurfaceDomain } from '../veins/surface'
import { pipeWidths, veinWidths, type PipeSizes, type WidthRule, type WidthSettings } from '../veins/network'
import type { Settings } from './settings'
import type { VeinNet, VeinView } from './view'

export type TreeShape = 'fir' | 'goblet' | 'round'
export type TreeSpec = {
  shape: TreeShape
  height: number // mm, the crown's top above the bed
  width: number // mm, the crown at its widest
  base: number // mm the crown's underside rises from the trunk to its widest
  trunkHeight: number // mm of bare trunk below the crown
  trunkWidth: number // mm across the trunk's room
}

// The crown as a closed, outward-facing mesh: a profile of radius against height, turned about Z, standing on z = 0.
export function crownMesh(t: TreeSpec, around = 96): MeshData {
  const rs = Math.max(0.5, t.trunkWidth / 2), R = Math.max(rs + 1, t.width / 2), H = Math.max(t.trunkHeight + t.base + 5, t.height)
  const ht = Math.max(0, t.trunkHeight), zb = Math.min(H - 2, ht + Math.max(0.5, t.base))
  const prof: [number, number][] = [[rs, 0], [rs, ht]]
  if (t.shape === 'round') {
    // A quarter ellipse out to the widest, then one in to the top.
    for (let k = 1; k <= 12; k++) { const a = (k / 12) * Math.PI / 2; prof.push([rs + (R - rs) * Math.sin(a), ht + (zb - ht) * (1 - Math.cos(a))]) }
  } else for (let k = 1; k <= 10; k++) prof.push([rs + ((R - rs) * k) / 10, ht + ((zb - ht) * k) / 10])
  if (t.shape === 'fir') for (let k = 1; k < 24; k++) prof.push([R * (1 - k / 24), zb + ((H - zb) * k) / 24])
  else for (let k = 1; k < 18; k++) { const a = (k / 18) * Math.PI / 2; prof.push([R * Math.cos(a), zb + (H - zb) * Math.sin(a)]) }
  const P: number[] = [0, 0, 0], I: number[] = []
  for (const [r, z] of prof) for (let j = 0; j < around; j++) { const a = (j / around) * 2 * Math.PI; P.push(r * Math.cos(a), r * Math.sin(a), z) }
  const top = P.length / 3
  P.push(0, 0, H)
  const at = (i: number, j: number) => 1 + i * around + (j % around)
  for (let j = 0; j < around; j++) I.push(0, at(0, j + 1), at(0, j))
  for (let i = 0; i + 1 < prof.length; i++) for (let j = 0; j < around; j++) I.push(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i + 1, j))
  for (let j = 0; j < around; j++) I.push(at(prof.length - 1, j), at(prof.length - 1, j + 1), top)
  return { positions: Float32Array.from(P), indices: Uint32Array.from(I) }
}

// A flat open disc of radius r at z = 0, facing up: the bed the roots grow across.
function disc(r: number, rings = 24, around = 96): MeshData {
  const P: number[] = [0, 0, 0], I: number[] = []
  for (let k = 1; k <= rings; k++) for (let j = 0; j < around; j++) { const a = (j / around) * 2 * Math.PI; P.push((r * k / rings) * Math.cos(a), (r * k / rings) * Math.sin(a), 0) }
  const at = (k: number, j: number) => 1 + (k - 1) * around + (j % around)
  for (let j = 0; j < around; j++) I.push(0, at(1, j), at(1, j + 1))
  for (let k = 1; k < rings; k++) for (let j = 0; j < around; j++) I.push(at(k, j), at(k + 1, j), at(k + 1, j + 1), at(k, j), at(k + 1, j + 1), at(k, j + 1))
  return { positions: Float32Array.from(P), indices: Uint32Array.from(I) }
}

// A flat open ring between radii a and b at z = 0, facing up: the bed round a hub.
function annulus(a: number, b: number, rings = 24, around = 96): MeshData {
  const P: number[] = [], I: number[] = []
  for (let k = 0; k <= rings; k++) for (let j = 0; j < around; j++) { const t = (j / around) * 2 * Math.PI, r = a + ((b - a) * k) / rings; P.push(r * Math.cos(t), r * Math.sin(t), 0) }
  const at = (k: number, j: number) => k * around + (j % around)
  for (let k = 0; k < rings; k++) for (let j = 0; j < around; j++) I.push(at(k, j), at(k + 1, j), at(k + 1, j + 1), at(k, j), at(k + 1, j + 1), at(k, j + 1))
  return { positions: Float32Array.from(P), indices: Uint32Array.from(I) }
}

// The roots' widths, from the Surface tab's Sizes as the crown's are: Width rule, Tip width, Widest, Murray exponent and
// Length taper, or Node, Strut and End size (rule 'pipe', sizes). tidy: leave out the roots' stubs and hooked tips
// (tidyRoots), as Leave out stubs does for the crown. hub: grow from ROOT_HUB.seeds points on a ring this many mm from
// the middle (Smooth tubes' buttresses), rather than from the middle.
export type RootSpec = {
  spread: number; count: number; seed: number; tip: number; exponent: number; widest: number; tidy?: boolean
  rule?: WidthRule | 'pipe'; perSegment?: number; sizes?: PipeSizes; hub?: number
}
export type RootNet = { x: Float64Array; y: Float64Array; parent: Int32Array; widths: Float64Array; points: number }

// The roots' tips and every other size against the crown's: the contest's tree had 1.6 mm roots under a crown of 3 mm
// tips, and the roots grow closer together than the crown's veins (a 4.2 mm kill distance against 14).
export const ROOT_SHARE = 1.6 / 3

// Smooth tubes' roots (RootJoin mode 'bed'): grown from `seeds` points on a ring `ring` times the trunk's foot radius
// from its middle, across the bed beyond the ring but none within `gap` (× spread/84 mm) of it, so each seed's roots set
// out outward rather than along the ring; each seed then joins the middle of the trunk's foot by a spoke that narrows
// from the trunk's radius to its own. MultiPipe gives a point the size of the widest vein there, so roots meeting the
// trunk all start as wide as it: four spokes, each clear of the next fork for the node's whole reach, make one smooth
// flared foot with Forks: Rhino, and Grafted runs two of them through and grows the trunk out of their top.
export const ROOT_HUB = { ring: 3, seeds: 4, gap: 9 }

// The roots' spec for the settings: their widths from the crown's Sizes, ROOT_SHARE of them. hub: the ring's radius, mm.
export function rootSpec(s: Settings, hub?: number): RootSpec {
  const k = ROOT_SHARE
  return {
    spread: s.rootSpread, count: s.rootCount, seed: s.seed, rule: s.widthRule, tip: s.tipWidth * k, widest: s.maxWidth * k, exponent: s.exponent,
    perSegment: s.lengthTaper, sizes: { node: s.nodeSize * k, strut: s.strutSize * k, end: s.endSize * k }, tidy: s.loops ? s.tidy : s.tidyOpen,
    ...(hub && hub > 0 ? { hub } : {}),
  }
}

// Roots grown across a disc `spread` mm wide from its middle, by the same space colonization, pulled outward: the
// contest's roots were 800 attractors on an 84 mm disc, 4.2 mm kill distance, 1.6 mm tips by Murray's law at 2.5.
// With a hub, from its seeds across the bed outside its ring, with as many attractors to the mm² as the disc has. The
// widths don't change how they grow, so a slider that sets one widens the same roots (Solid tubes; the hub's ring is as
// wide as the trunk).
type Bed = { x: ArrayLike<number>; y: ArrayLike<number>; parent: ArrayLike<number>; points: number }
const beds: { key: string; bed: Bed }[] = []
function bedFor(r: RootSpec): Bed {
  const key = JSON.stringify([r.spread, r.count, r.seed, r.hub ?? 0])
  let hit = beds.find(b => b.key === key)
  if (!hit) { hit = { key, bed: growBed(r) }; beds.unshift(hit); beds.length = Math.min(beds.length, 2) }
  return hit.bed
}

function growBed(r: RootSpec): Bed {
  const k = r.spread / 84, R = r.spread / 2, clearance = 1 * k
  const hub = r.hub && r.hub > 0 && r.hub + 6 * k < R ? r.hub : 0
  const hole = Math.max(0, hub - 2 * clearance), gap = Math.min(ROOT_HUB.gap * k, Math.max(0, R - hub - 6 * k))
  // A ring nearer the middle than the clearance, under a thin trunk, leaves no hole to keep clear of: on the hole's rim,
  // its seeds were all refused, and the tree had no roots.
  const dom = new SurfaceDomain(hub > clearance ? annulus(hole, R) : disc(R))
  const count = hub ? Math.round(r.count * (1 - (hole / R) ** 2)) : r.count
  let placed: { p: Float64Array; n: Float64Array | null } = scatterSurface(dom, { count, placement: 'even', seed: r.seed, clearance })
  if (hub) {
    // None within the gap past the ring.
    const P: number[] = [], N: number[] = []
    for (let i = 0; i < placed.p.length; i += 3) if (Math.hypot(placed.p[i], placed.p[i + 1]) >= hub + gap) { P.push(placed.p[i], placed.p[i + 1], placed.p[i + 2]); if (placed.n) N.push(placed.n[i], placed.n[i + 1], placed.n[i + 2]) }
    placed = { p: Float64Array.from(P), n: placed.n ? Float64Array.from(N) : null }
  }
  const p: GrowthParams = {
    segment: 1.2 * k, kill: 4.2 * k, attraction: 0, topology: 'open', inertia: 0.3, wiggle: 0.1, pull: 0.2, pullMode: 'out', crowd: 0.45,
    clearance, minLoop: 8, maxPoints: 60_000, seed: r.seed,
  }
  // The seeds evenly round the ring, turned by the seed so each design's differ.
  const starts = hub
    ? Array.from({ length: ROOT_HUB.seeds }, (_, i) => { const a = r.seed * 2.399963 + (i * 2 * Math.PI) / ROOT_HUB.seeds; return dom.root([hub * Math.cos(a), hub * Math.sin(a), 0], clearance) })
    : [dom.root([0, 0, 0], clearance)]
  const e = new Engine(dom, placed, p, { roots: starts.filter(q => q !== null) })
  for (let s = 0; s < 4000 && e.stepOnce() && !e.done; s++) { /* grow */ }
  return { x: e.x, y: e.y, parent: e.parent, points: e.points }
}

export function growRoots(r: RootSpec): RootNet {
  const e = bedFor(r)
  const w: WidthSettings = { rule: r.rule === 'even' ? 'even' : 'murray', tip: r.tip, max: r.widest, exponent: r.exponent, perSegment: r.perSegment }
  const widthsOf = (x: ArrayLike<number>, y: ArrayLike<number>, parent: ArrayLike<number>, n: number) =>
    r.rule === 'pipe' && r.sizes ? pipeWidths(x, y, new Float64Array(n), parent, n, [], [], r.sizes) : veinWidths(parent, n, w)
  const keep = r.tidy ? tidyRoots(e.x, e.y, e.parent, e.points, widthsOf(e.x, e.y, e.parent, e.points)) : new Uint8Array(e.points).fill(1)
  // The roots kept, numbered afresh, parents before children as grown.
  const id = new Int32Array(e.points).fill(-1)
  let n = 0
  for (let v = 0; v < e.points; v++) if (keep[v]) id[v] = n++
  const x = new Float64Array(n), y = new Float64Array(n), parent = new Int32Array(n)
  for (let v = 0; v < e.points; v++) if (keep[v]) { x[id[v]] = e.x[v]; y[id[v]] = e.y[v]; parent[id[v]] = e.parent[v] >= 0 ? id[e.parent[v]] : -1 }
  return { x, y, parent, widths: widthsOf(x, y, parent, n), points: n }
}

// What the roots keep once tidied, as the crown leaves out its stubs: a side twig shorter than three times its root's
// radius where it leaves it is a knob on the bed, and seen from low down a short root poking up; then a tip whose last
// segment turns more than 45° from the way its path came is a hook. Both go, the hooks up to three segments deep.
export function tidyRoots(x: ArrayLike<number>, y: ArrayLike<number>, parent: ArrayLike<number>, n: number, widths: ArrayLike<number>): Uint8Array {
  const keep = new Uint8Array(n).fill(1), kids = new Int32Array(n)
  for (let v = 0; v < n; v++) if (parent[v] >= 0) kids[parent[v]]++
  const drop = (v: number) => { keep[v] = 0; if (parent[v] >= 0) kids[parent[v]]-- }
  const len = (v: number) => Math.hypot(x[v] - x[parent[v]], y[v] - y[parent[v]])
  const run: number[] = []
  for (let v = 0; v < n; v++) {
    if (!keep[v] || kids[v] || parent[v] < 0) continue
    run.length = 0
    let a = v, L = 0
    while (parent[a] >= 0 && kids[parent[a]] === 1) { run.push(a); L += len(a); a = parent[a] }
    if (parent[a] < 0) continue
    run.push(a); L += len(a)
    // a is the first point of the twig; its parent is the fork.
    if (L < 1.5 * widths[parent[a]]) for (const q of run) drop(q)
  }
  // A hook: the tip's last segment turned over 45° from the path three segments back, where the path has no fork.
  for (let pass = 0; pass < 3; pass++) for (let v = 0; v < n; v++) {
    const p = parent[v]
    if (!keep[v] || kids[v] || p < 0) continue
    let g = p
    for (let k = 0; k < 3 && parent[g] >= 0 && kids[g] === 1; k++) g = parent[g]
    if (g === p) continue
    const ux = x[v] - x[p], uy = y[v] - y[p], vx = x[p] - x[g], vy = y[p] - y[g]
    if (ux * vx + uy * vy < Math.SQRT1_2 * Math.hypot(ux, uy) * Math.hypot(vx, vy)) drop(v)
  }
  return keep
}

// The roots for a spec, grown once and kept while it stays the same: growth is deterministic, and the view asks often.
// Two are kept, as with Solid tubes the view's roots climb while the STEP's and the SubD net's meet in the middle.
const grown: { key: string; roots: RootNet }[] = []
export function rootsFor(r: RootSpec): RootNet {
  const key = JSON.stringify(r)
  let hit = grown.find(g => g.key === key)
  if (!hit) { hit = { key, roots: growRoots(r) }; grown.unshift(hit); grown.length = Math.min(grown.length, 2) }
  return hit.roots
}

// The trunk's foot: the crown's root point (the point an entry leads into, or the entry itself), the entry, and the
// trunk's radius there in the view, or null for a crown with no root yet.
export function trunkFoot(view: VeinView, net: VeinNet): { foot: number; entry: number; radius: number } | null {
  const n = net.points, fixed = net.fixed
  let foot = -1
  for (let v = 0; v < n && foot < 0; v++) if (!(fixed && fixed[v]) && (net.parent[v] < 0 || (fixed && fixed[net.parent[v]]))) foot = v
  if (foot < 0) return null
  const entry = fixed && net.parent[foot] >= 0 ? net.parent[foot] : foot
  const hx = view.x[entry], hy = view.y[entry], hz = view.z[entry], S = view.segs
  let radius = 0
  for (let o = 0; o < S.length; o += 8) for (const q of [0, 3]) if (Math.hypot(S[o + q] - hx, S[o + q + 1] - hy, S[o + q + 2] - hz) < 1e-6) radius = Math.max(radius, S[o + 6 + q / 3])
  return { foot, entry, radius: radius > 0 ? radius : view.widths[entry] / 2 }
}

// The ring Smooth tubes' roots grow from (ROOT_HUB): `ring` trunk radii from its middle, within half the roots' reach.
export function hubRing(view: VeinView, net: VeinNet, spread: number): number {
  const t = trunkFoot(view, net)
  return t ? Math.min(ROOT_HUB.ring * t.radius, spread / 4) : 0
}

// How the roots join the crown's trunk: the collar widens the trunk by this share at its foot, fading over collarLen;
// roots widen by `flare` where they leave the trunk, fading over flareLen; each root climbs to the trunk at an angle
// between angLo and angHi from the bed, by the golden angle round the trunk so neighbours differ.
export const ROOT_JOIN = { collar: 0.55, flare: 0.7, reach: 1.05, angLo: 48, angHi: 66 }
// Where each root reaches the trunk: spread evenly between `low` and `high` mm above the foot (by the golden angle round
// the trunk, so neighbours differ), but never flatter than angLo, so roots meet the trunk all the way up a fluted flare
// instead of in one ring. collar: how much the trunk's foot widens.
// mode: 'climb' (Solid tubes) as above; 'bed' (Smooth tubes): roots grown from a hub's seeds (ROOT_HUB) lie on the bed and
// each seed joins the middle of the trunk's foot by a spoke, so roots and crown are one network, with no collar.
export type RootJoin = { low: number; high: number; collar: number; mode?: 'climb' | 'bed' }

// The crown's view with the roots joined on: its trunk flared into a collar at its foot, the roots lying on the bed
// at the foot's height, and each root climbing from just outside the collar to a point on the trunk. Roots come after
// the crown's own segments, so To print counts the crown's climb alone: roots on the bed need no support, and every
// climb rises at least 48°. `scale` is the tree's size against the contest's 160 mm.
export function withRoots(view: VeinView, net: VeinNet, roots: RootNet, scale: number, join: RootJoin = { low: 15 * scale, high: 30 * scale, collar: ROOT_JOIN.collar }): VeinView {
  const n = net.points, at0 = trunkFoot(view, net)
  if (!at0 || !roots.points) return view
  const { foot, entry } = at0, hx = view.x[entry], hy = view.y[entry], z0 = view.z[entry]
  if (join.mode === 'bed') return joined(view, hubRoots(roots, hx, hy, z0, at0.radius, scale))
  // The trunk: from the root (the point an entry leads into) up through points with one child, to the first fork.
  const kids: number[][] = Array.from({ length: n }, () => [])
  for (let v = 0; v < n; v++) if (net.parent[v] >= 0) kids[net.parent[v]].push(v)
  const collarLen = 9 * scale, trunk: number[] = [entry, foot]
  // The trunk runs on through its forks along its widest branch, as far as the roots may climb.
  for (let v = foot; kids[v].length > 0;) {
    v = kids[v].reduce((a, b) => (view.widths[b] > view.widths[a] ? b : a))
    trunk.push(v)
    if (view.z[v] - z0 > 4 * collarLen + 300 * scale) break
  }
  const trunkTop = view.z[trunk[trunk.length - 1]]
  // The collar: every crown segment widened by its height above the foot.
  const segs = Float64Array.from(view.segs)
  const widen = (z: number) => 1 + join.collar * Math.exp(-Math.max(0, z - z0) / collarLen)
  let rFoot = 0
  for (let o = 0; o < segs.length; o += 8) {
    segs[o + 6] *= widen(segs[o + 2]); segs[o + 7] *= widen(segs[o + 5])
    if (Math.hypot(segs[o] - hx, segs[o + 1] - hy) < 1e-6 && Math.abs(segs[o + 2] - z0) < 1e-6) rFoot = Math.max(rFoot, segs[o + 6])
  }
  if (!(rFoot > 0)) rFoot = view.widths[entry] / 2 * (1 + join.collar)
  // Roots on the bed, about the trunk's foot; segments inside the collar give way to a climb from their outer end.
  const rc = ROOT_JOIN.reach * rFoot, flareLen = 10 * scale
  const rho = (v: number) => Math.hypot(roots.x[v], roots.y[v])
  const rad = (v: number) => (roots.widths[v] / 2) * (1 + ROOT_JOIN.flare * Math.exp(-Math.max(0, rho(v) - rc) / flareLen))
  // How much root lies on the bed beyond each point, outside the collar: a root shorter than the climb it would make
  // runs along the bed into the trunk's foot instead, as a climb would stand up from it like a stub.
  const beyond = new Float64Array(roots.points)
  for (let v = roots.points - 1; v >= 0; v--) {
    const p = roots.parent[v]
    if (p >= 0 && rho(p) >= rc && rho(v) >= rc) beyond[p] += beyond[v] + Math.hypot(roots.x[v] - roots.x[p], roots.y[v] - roots.y[p])
  }
  const out: number[] = [], entries: { x: number; y: number; r: number }[] = []
  for (let v = 0; v < roots.points; v++) {
    const p = roots.parent[v]
    if (p < 0) continue
    const pa = rho(p), pb = rho(v)
    if (pa < rc && pb < rc) continue
    if (pa < rc || pb < rc) {
      const o = pa < rc ? v : p, run = rho(o)
      if (beyond[o] >= run) entries.push({ x: roots.x[o], y: roots.y[o], r: rad(o) })
      else out.push(hx + roots.x[o], hy + roots.y[o], z0, hx, hy, z0, rad(o), rad(o))
      continue
    }
    out.push(hx + roots.x[p], hy + roots.y[p], z0, hx + roots.x[v], hy + roots.y[v], z0, rad(p), rad(v))
  }
  // Each climb: straight from its entry to the trunk point at or above the height its angle reaches, in short runs.
  entries.sort((a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x))
  const step = 2.5 * scale
  entries.forEach((e, i) => {
    const t = (i * 0.618034) % 1, p = Math.hypot(e.x, e.y)
    const want = Math.min(trunkTop, Math.max(z0 + join.low + (join.high - join.low) * t, z0 + p * Math.tan((ROOT_JOIN.angLo * Math.PI) / 180)))
    const to = trunk.find(v => view.z[v] >= want - 1e-9) ?? trunk[trunk.length - 1]
    const ax = hx + e.x, ay = hy + e.y, bx = view.x[to], by = view.y[to], bz = view.z[to]
    const m = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay, bz - z0) / step))
    // Points along the run; its last is exactly the trunk's point, so the two weld together.
    const at = (k: number): number[] => (k === m ? [bx, by, bz] : [ax + ((bx - ax) * k) / m, ay + ((by - ay) * k) / m, z0 + ((bz - z0) * k) / m])
    for (let k = 0; k < m; k++) out.push(...at(k), ...at(k + 1), e.r * (1 + (0.35 * k) / m), e.r * (1 + (0.35 * (k + 1)) / m))
  })
  return joined({ ...view, segs }, out)
}

// Smooth tubes' roots on the bed at the trunk's foot (hx, hy, z0), each seed's own tree as it grew, and each seed joined
// to the foot's middle by a spoke in short runs that narrows from the trunk's radius r0 to the seed's, eased, so the
// trunk's foot flares into four buttresses. Roots grown from the middle (no ring fitted the spread) start there already.
function hubRoots(roots: RootNet, hx: number, hy: number, z0: number, r0: number, scale: number): number[] {
  const out: number[] = []
  for (let v = 0; v < roots.points; v++) {
    const p = roots.parent[v]
    if (p >= 0) { out.push(hx + roots.x[p], hy + roots.y[p], z0, hx + roots.x[v], hy + roots.y[v], z0, roots.widths[p] / 2, roots.widths[v] / 2); continue }
    const L = Math.hypot(roots.x[v], roots.y[v])
    if (L < 1e-6) continue
    const m = Math.max(2, Math.round(L / (2.5 * scale))), rs = roots.widths[v] / 2
    // Its last point is exactly the seed's, and its first the foot's, so they weld.
    const pt = (k: number): number[] => (k === 0 ? [hx, hy, z0] : k === m ? [hx + roots.x[v], hy + roots.y[v], z0] : [hx + (roots.x[v] * k) / m, hy + (roots.y[v] * k) / m, z0])
    const r = (k: number) => rs + (Math.max(r0, rs) - rs) * (0.5 + 0.5 * Math.cos((Math.PI * k) / m))
    for (let k = 0; k < m; k++) out.push(...pt(k), ...pt(k + 1), r(k), r(k + 1))
  }
  return out
}

// The view with the roots' segments `out` after the crown's own, in the curves as they grew too.
function joined(view: VeinView, out: number[]): VeinView {
  const segs = view.segs, all = new Float64Array(segs.length + out.length)
  all.set(segs); all.set(out, segs.length)
  const system = new Uint8Array(all.length / 8)
  system.set(view.system)
  let original: VeinView['original']
  if (view.original) {
    const at = new Float64Array(view.original.segs.length + out.length)
    at.set(view.original.segs); at.set(out, view.original.segs.length)
    const sys = new Uint8Array(at.length / 8)
    sys.set(view.original.system)
    original = { segs: at, system: sys, count: at.length / 8 }
  }
  return { ...view, segs: all, system, count: all.length / 8, roots: Float64Array.from(out), ...(original ? { original } : {}) }
}
