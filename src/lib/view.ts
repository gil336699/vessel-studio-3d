// What the view draws and the exports hold, from the grown veins: every segment as a round cone with its Murray widths,
// coloured by system. Join trims the dead ends when Trim dead ends is on; stubs are left out when Leave out stubs is on
// (with Loops, or without them); Interweave narrows tubes where two systems pass closer than the gap; Smooth centre
// lines and Smooth taper reshape the veins (lib/shape), and Resample and Bevel the curves they make (lib/curves). One
// function for both, so an export always matches the view.
import { pipeWidths, pruneStubs, separateWidths, trimDeadEnds, veinWidths } from '../veins/network'
import { cleanCurves, type CleanStats } from './check'
import { shapeCurves, type CurveSegs, type CurveStats } from './curves'
import { interweaving, joining, pipeSizes, widthSettings, type Settings } from './settings'
import { smoothLines, taperWidths, throughChildren } from './shape'

export type VeinNet = {
  x: ArrayLike<number>; y: ArrayLike<number>; z: ArrayLike<number>; parent: ArrayLike<number>; sys: ArrayLike<number>
  joins: ArrayLike<number>; links: ArrayLike<number>; points: number
  fixed?: ArrayLike<number> // 1 for entry points
}

export const LINK = 255
// The longest stub Leave out stubs leaves out by default, in segments (Stub length).
export const STUB_SEGMENTS = 2

export type VeinView = {
  // Round cones, [ax, ay, az, bx, by, bz, ra, rb] each, and the system each belongs to (LINK for a join between trees).
  // The first `grown` run from a vein point's parent to it; the loop joins and the joins between trees come after.
  segs: Float64Array; system: Uint8Array; count: number; grown: number
  // Where each vein point is drawn: where it grew, or smoothed with Smooth centre lines.
  x: ArrayLike<number>; y: ArrayLike<number>; z: ArrayLike<number>
  // Tree mode: the roots, as round cones after everything else in segs (lib/tree).
  roots?: Float64Array
  // The width at each point, and which points are drawn.
  widths: Float64Array; keep: Uint8Array | null
  narrowed: number; closest: number
  // The curves as they grew, before Smooth centre lines, Resample and Bevel moved them, to compare with; left out when
  // nothing moved them.
  original?: { segs: Float64Array; system: Uint8Array; count: number }
  // What Resample and Bevel made, when either is on, and what Clean up fixed, when it's on.
  shape?: CurveStats
  cleaned?: CleanStats
  // The curves Resample and Bevel shaped, as Clean up left them, when either is on: the check judges what Clean up
  // fixes on these.
  unshaped?: CurveSegs
}

// How far Smooth centre lines may move a point: half the edge clearance (or a quarter of a segment's
// length, if more), so its centre line stays inside the wall; on the surface, at most a quarter of the tip width, so a vein printed with the model stays half
// sunk in its skin.
export function smoothCap(s: Settings): number {
  const room = Math.max(s.clearance, 0.5 * s.segment)
  return 0.5 * (s.mode === 'surface' ? Math.min(room, s.tipWidth / 2) : room)
}

// settled: growth has paused. Stubs are left out only then, as tips still growing are stubs too, and the veins are
// smoothed only then, so they don't shift as they grow.
export function veinView(net: VeinNet, s: Settings, opts: { separate?: boolean; settled?: boolean } = {}): VeinView {
  const n = net.points
  // Trimming needs joins to keep: before the trees meet, every end is a dead end, and trimming would leave nothing.
  let keep = joining(s) && s.trim && net.links.length > 0 ? trimDeadEnds(net.parent, n, net.links) : null
  if (opts.settled !== false && !joining(s) && (s.loops ? s.tidy : s.tidyOpen)) keep = pruneStubs(net.parent, n, net.joins, s.stubSegments, net.fixed, keep)
  let widths = s.widthRule === 'pipe' ? pipeWidths(net.x, net.y, net.z, net.parent, n, net.joins, net.links, pipeSizes(s), keep) : veinWidths(net.parent, n, widthSettings(s), keep)
  let narrowed = 0, closest = Infinity
  if (interweaving(s) && opts.separate !== false) {
    const sep = separateWidths(net.x, net.y, net.z, net.parent, net.sys, n, widths, s.gap)
    widths = sep.widths; narrowed = sep.narrowed; closest = sep.closest
  }
  // Smoothing, not with interwoven systems, whose tubes keep the Gap by narrowing where they pass close.
  let X: ArrayLike<number> = net.x, Y: ArrayLike<number> = net.y, Z: ArrayLike<number> = net.z, start: Float64Array | null = null
  if (opts.settled !== false && (s.smoothLines || s.taper) && !interweaving(s) && n > 1) {
    const fixed = net.fixed
    const isRoot = (v: number) => net.parent[v] < 0 || !!(fixed && fixed[net.parent[v]])
    const through = throughChildren(net.x, net.y, net.z, net.parent, n, keep, widths, isRoot)
    if (s.smoothLines) {
      // Roots, entry points and the ends of joins stay put.
      const still = new Uint8Array(n)
      for (const list of [net.joins, net.links]) for (let i = 0; i < list.length; i++) still[list[i]] = 1
      for (let v = 0; v < n; v++) if (isRoot(v) || (fixed && fixed[v])) still[v] = 1
      ;({ x: X, y: Y, z: Z } = smoothLines(net.x, net.y, net.z, net.parent, n, keep, through, still,
        { cap: smoothCap(s), sin: Math.sin((s.minRise * Math.PI) / 180), lambda: s.smoothAmount, iterations: s.smoothPasses }))
    }
    if (s.taper && s.widthRule !== 'pipe') ({ widths, start } = taperWidths(X, Y, Z, net.parent, n, keep, widths, through, isRoot, 6 * s.segment))
  }
  let count = 0
  for (let v = 0; v < n; v++) if (net.parent[v] >= 0 && (!keep || keep[v])) count++
  const joins = Math.floor(net.joins.length / 2), links = Math.floor(net.links.length / 2)
  const segs = new Float64Array((count + joins + links) * 8), system = new Uint8Array(count + joins + links)
  let o = 0, k = 0
  // A grown segment starts at its parent's radius, or, with Smooth taper, a side branch at its own.
  const put = (a: number, b: number, sys: number, grown = false) => {
    segs[o++] = X[a]; segs[o++] = Y[a]; segs[o++] = Z[a]; segs[o++] = X[b]; segs[o++] = Y[b]; segs[o++] = Z[b]
    segs[o++] = grown && start && start[b] >= 0 ? start[b] : widths[a] / 2; segs[o++] = widths[b] / 2
    system[k++] = sys
  }
  for (let v = 0; v < n; v++) if (net.parent[v] >= 0 && (!keep || keep[v])) put(net.parent[v], v, net.sys[v], true)
  for (let i = 0; i < joins; i++) put(net.joins[i * 2], net.joins[i * 2 + 1], net.sys[net.joins[i * 2]])
  for (let i = 0; i < links; i++) {
    const a = net.links[i * 2], b = net.links[i * 2 + 1]
    // A join between the trees is as wide as the narrower end it joins.
    const r = Math.min(widths[a], widths[b]) / 2
    segs[o++] = X[a]; segs[o++] = Y[a]; segs[o++] = Z[a]; segs[o++] = X[b]; segs[o++] = Y[b]; segs[o++] = Z[b]
    segs[o++] = r; segs[o++] = r
    system[k++] = LINK
  }
  // As they grew, for comparing: the same segments at the points' own places.
  let original: VeinView['original']
  if (X !== net.x) {
    const at = Float64Array.from(segs)
    const place = (i: number, a: number, b: number) => {
      const o = i * 8
      at[o] = net.x[a]; at[o + 1] = net.y[a]; at[o + 2] = net.z[a]; at[o + 3] = net.x[b]; at[o + 4] = net.y[b]; at[o + 5] = net.z[b]
    }
    let i = 0
    for (let v = 0; v < n; v++) if (net.parent[v] >= 0 && (!keep || keep[v])) place(i++, net.parent[v], v)
    for (let j = 0; j < joins; j++) place(i++, net.joins[j * 2], net.joins[j * 2 + 1])
    for (let j = 0; j < links; j++) place(i++, net.links[j * 2], net.links[j * 2 + 1])
    original = { segs: at, system, count: k }
  }
  return { segs, system, count: k, grown: count, x: X, y: Y, z: Z, widths, keep, narrowed, closest, ...(original ? { original } : {}) }
}

// The roots and entry points, where the view draws them, [x, y, z] each: shaping and cleaning never move them.
export function pinnedPoints(view: Pick<VeinView, 'x' | 'y' | 'z'>, net: VeinNet): number[] {
  const pinned: number[] = [], fixed = net.fixed
  for (let v = 0; v < net.points; v++) if (net.parent[v] < 0 || (fixed && (fixed[v] || fixed[net.parent[v]]))) pinned.push(view.x[v], view.y[v], view.z[v])
  return pinned
}

// The roots' entry points, where the vessel comes in through the model's skin, [x, y, z] each. The view never moves
// them, so they're where the network has them. Smooth tubes end flat there (lib/subd's PipeOptions.ends).
export function entryPoints(net: VeinNet): number[] {
  const out: number[] = [], fixed = net.fixed
  if (fixed) for (let v = 0; v < net.points; v++) if (fixed[v]) out.push(net.x[v], net.y[v], net.z[v])
  return out
}

// Clean up (lib/check), on the finished view, Tree mode's roots and all, once growth pauses, before Resample and Bevel
// shape what it leaves.
export function cleanedView(view: VeinView, net: VeinNet, s: Settings, settled = true): VeinView {
  if (!settled || !s.clean || !view.count) return view
  const roots = view.roots ? view.roots.length / 8 : 0
  const out = cleanCurves({ segs: view.segs, system: view.system, count: view.count, grown: view.grown, roots }, pinnedPoints(view, net))
  // Nothing to clean up: the curves stay as they were, and there's nothing to compare them with.
  if (!(out.fixed.duplicates || out.fixed.gaps || out.fixed.short || out.fixed.stubs)) return { ...view, cleaned: out.fixed }
  return {
    ...view, segs: out.segs, system: out.system, count: out.count, grown: out.grown,
    ...(view.roots ? { roots: out.segs.slice((out.count - out.roots) * 8) } : {}),
    original: view.original ?? { segs: view.segs, system: view.system, count: view.count },
    cleaned: out.fixed,
  }
}

// Resample and Bevel (lib/curves), on the finished view, Tree mode's roots and all, once growth pauses; not with
// interwoven systems, whose tubes keep the Gap by narrowing where they pass close. Roots and entry points stay put.
export function shapedView(view: VeinView, net: VeinNet, s: Settings, settled = true): VeinView {
  if (!settled || interweaving(s) || !(s.resample || s.bevel) || !view.count) return view
  const pinned = pinnedPoints(view, net)
  const roots = view.roots ? view.roots.length / 8 : 0
  const unshaped: CurveSegs = { segs: view.segs, system: view.system, count: view.count, grown: view.grown, roots }
  const out = shapeCurves(unshaped, pinned, { spacing: s.resample ? s.spacing : 0, bevel: s.bevel ? s.bevelSize : 0, segments: s.bevelSegments })
  return {
    ...view, segs: out.segs, system: out.system, count: out.count, grown: out.grown,
    ...(view.roots ? { roots: out.segs.slice((out.count - out.roots) * 8) } : {}),
    original: view.original ?? { segs: view.segs, system: view.system, count: view.count },
    shape: out.stats, unshaped,
  }
}

// Where the curve network joins and ends: points where three veins or more meet (nodes), and points only one reaches
// (open ends), with the system each belongs to. Points are matched exactly, as the SubD tubes weld them.
export function curveNodes(view: { segs: ArrayLike<number>; system: ArrayLike<number>; count: number }): { nodes: number[]; ends: number[]; nodeSystems: number[]; endSystems: number[] } {
  const S = view.segs, next = new Map<string, { at: number[]; sys: number; to: Set<string> }>()
  for (let i = 0; i < view.count; i++) {
    const o = i * 8, a = `${S[o]},${S[o + 1]},${S[o + 2]}`, b = `${S[o + 3]},${S[o + 4]},${S[o + 5]}`
    if (a === b) continue
    for (const [k, other, at] of [[a, b, o], [b, a, o + 3]] as const) {
      const p = next.get(k)
      if (p) p.to.add(other)
      else next.set(k, { at: [S[at], S[at + 1], S[at + 2]], sys: view.system[i], to: new Set([other]) })
    }
  }
  const out = { nodes: [] as number[], ends: [] as number[], nodeSystems: [] as number[], endSystems: [] as number[] }
  for (const p of next.values()) {
    if (p.to.size >= 3) { out.nodes.push(...p.at); out.nodeSystems.push(p.sys) }
    else if (p.to.size === 1) { out.ends.push(...p.at); out.endSystems.push(p.sys) }
  }
  return out
}
