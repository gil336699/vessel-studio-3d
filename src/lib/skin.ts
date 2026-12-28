// The tubes to print, as the export worker builds them off the page. Smooth tubes are SubD pipes (lib/subd): a quad net
// round the veins, subdivided. Solid tubes are the voxel skin (lib/tubes): every tube's distance field, one level of it,
// so it never crosses itself. A flat base cuts the tubes at a height so the veins lying lowest sit flat on the bed:
// Solid tubes are cut on the grid; Smooth tubes have what lies below pressed flat onto the base, so they stay closed.
// Fillets round the Solid tubes' joints (lib/tubes); Smooth tubes blend their forks already.
import { edgeProblems, pressFlat } from './mesh'
import { SUBD_MAX_TRIANGLES, subdLevels } from './settings'
import { pipeNet, RHINO_PIPE, skinNet, type PipeOptions, type QuadNet } from './subd'
import { BLEND_MAX_SAMPLES, MAX_SAMPLES, tubeSkin, tubeVoxel } from './tubes'

// Fillets as wide as this share of the thinner tube's radius, as the contest's jewelry tree had.
export const FILLET = 0.6

// How the tubes are printed (Surface tab): the kind, Solid tubes' fillet size, smoothing passes and Even remesh, and the
// flat base. Tree mode keeps its own, set up as the contest's tree was, so going there and back leaves the others alone.
export type Print = { tubes: TubeStyle; fillet: number; smoothing: number; even: boolean; flat: boolean }
export const PRINTS: Record<'tree' | 'other', Print> = {
  tree: { tubes: 'voxel', fillet: FILLET, smoothing: 4, even: true, flat: true },
  other: { tubes: 'subd', fillet: 0, smoothing: 2, even: false, flat: false },
}
// Smooth tubes' Joint size to start with (lib/subd): a soft fork. 0 is the tightest, as before 1.10.1.
export const JOINT = 0.5
// Smooth tubes' MultiPipe settings to start with: Joint size 0.5, rings spaced by Auto, no kinks (every bend flows
// round), round caps, and the surface not fitted to the veins: the tubes as before these settings.
export const PIPE: Required<PipeOptions> = { joint: JOINT, segment: 0, kink: 180, cap: 'round', fit: false, forks: 'graft', node: 0, round: false, ring: 4, rhino: RHINO_PIPE, ends: [] }

export type TubeStyle = 'subd' | 'voxel'
export type SkinInput = { name: string; color: string; segs: Float64Array }
export type SkinPart = { name: string; color: string; positions: Float32Array<ArrayBuffer>; indices: Uint32Array<ArrayBuffer>; problems: number }
// levels: how many times Smooth tubes were subdivided, fewer than asked if that would pass the triangle budget. voxel:
// the Solid skin's grid spacing, and whether the thinnest tips made it coarser than wanted.
export type Skins = { parts: SkinPart[]; voxel: number; tipLimited: boolean; levels: number }

// perTip: Solid tubes' grid points across the thinnest tip's radius; levels: Smooth tubes' subdivisions; floor: the flat
// base's height, or null for none; blend: Solid tubes' fillets, as a share of the thinner tube's radius, or 0.
// smooth: Solid tubes' smoothing passes (Taubin, which keeps the volume), 2 unless set.
// pipe: Smooth tubes' MultiPipe settings (lib/subd). most: the triangle budget Smooth tubes are subdivided within.
export function buildSkins(style: TubeStyle, inputs: SkinInput[], perTip: number, levels: number, floor: number | null = null, blend = 0, smooth = 2, pipe: PipeOptions = {}, most = SUBD_MAX_TRIANGLES): Skins {
  if (style === 'subd') {
    // Every part's net first: together they set how many subdivisions the budget allows.
    const nets = inputs.map(p => pipeNet(p.segs, undefined, pipe).net)
    const used = subdLevels(nets.reduce((n, net) => n + net.quads.length / 4, 0), levels, most)
    const parts = inputs.map((p, i) => {
      const mesh = floor === null ? skinNet(nets[i], used) : pressFlat(skinNet(nets[i], used), floor)
      return { name: p.name, color: p.color, positions: mesh.positions, indices: mesh.indices, problems: edgeProblems(mesh.indices) }
    })
    return { parts, voxel: 0, tipLimited: false, levels: used }
  }
  // One grid spacing for every part, fine enough for the thinnest tip of all of them.
  const all = new Float64Array(inputs.reduce((n, p) => n + p.segs.length, 0))
  let o = 0
  for (const p of inputs) { all.set(p.segs, o); o += p.segs.length }
  const { voxel, tipLimited } = tubeVoxel(all, perTip, blend > 0 ? BLEND_MAX_SAMPLES : MAX_SAMPLES, blend, floor)
  const parts = inputs.map(p => {
    const skin = tubeSkin(p.segs, { voxel, floor: floor ?? undefined, blend, smooth })
    return { name: p.name, color: p.color, positions: skin.mesh.positions, indices: skin.mesh.indices, problems: skin.problems }
  })
  return { parts, voxel, tipLimited, levels: 0 }
}

// Fit to height for the STEP: scales the SubD nets as fitHeight scales the STL made from them, so the two match. Their
// smooth surface is measured at the STL's subdivision levels (within its triangle budget), from the flat base when
// there is one, as the STL is cut there. Returns the factor.
export function fitNets(nets: QuadNet[], height: number, levels: number, floor: number | null = null): number {
  const quads = nets.reduce((n, net) => n + net.quads.length / 4, 0), at = subdLevels(quads, levels)
  let lo = Infinity, hi = -Infinity, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const n of nets) {
    const P = skinNet(n, at).positions
    for (let i = 0; i < P.length; i += 3) {
      x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); lo = Math.min(lo, P[i + 2]); hi = Math.max(hi, P[i + 2])
    }
  }
  if (floor !== null) lo = Math.max(lo, floor)
  if (!(hi > lo) || !(height > 0)) return 1
  const k = height / (hi - lo), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
  for (const n of nets) for (let i = 0; i < n.positions.length; i += 3) {
    n.positions[i] = cx + (n.positions[i] - cx) * k; n.positions[i + 1] = cy + (n.positions[i + 1] - cy) * k; n.positions[i + 2] = lo + (n.positions[i + 2] - lo) * k
  }
  return k
}

// Scales every part about the middle of its footprint and the bed, so the whole print stands `height` mm tall, as for a
// printer's build height. Returns the factor.
export function fitHeight(parts: { positions: Float32Array }[], height: number): number {
  let lo = Infinity, hi = -Infinity, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const p of parts) for (let i = 0; i < p.positions.length; i += 3) {
    x0 = Math.min(x0, p.positions[i]); x1 = Math.max(x1, p.positions[i]); y0 = Math.min(y0, p.positions[i + 1]); y1 = Math.max(y1, p.positions[i + 1])
    lo = Math.min(lo, p.positions[i + 2]); hi = Math.max(hi, p.positions[i + 2])
  }
  if (!(hi > lo) || !(height > 0)) return 1
  const k = height / (hi - lo), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
  for (const p of parts) for (let i = 0; i < p.positions.length; i += 3) {
    p.positions[i] = cx + (p.positions[i] - cx) * k; p.positions[i + 1] = cy + (p.positions[i + 1] - cy) * k; p.positions[i + 2] = lo + (p.positions[i + 2] - lo) * k
  }
  return k
}
