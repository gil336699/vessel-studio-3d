// Every setting of a design, its default and the range it may take. Lengths are millimetres.
import type { Coupling, GrowthParams, PullMode } from '../veins/engine'
import type { InsidePlacement } from '../veins/inside'
import type { PipeSizes, WidthRule, WidthSettings } from '../veins/network'
import type { SurfacePlacement } from '../veins/surface'
import type { ModelId } from './models'
import type { TreeShape, TreeSpec } from './tree'

export type Mode = 'inside' | 'surface'
export type ModelLook = 'glass' | 'solid'

export type Settings = {
  // Where veins grow: through the model or across its skin.
  mode: Mode
  model: ModelId | 'imported'
  // Attractors
  count: number; insidePlacement: InsidePlacement; surfacePlacement: SurfacePlacement; shell: number; seed: number
  // How far veins stay from the model's walls (inside) or open rims (surface).
  clearance: number
  // Systems growing together: 1, 2 or 3, and how two couple.
  systems: number; coupling: Coupling; gap: number; repel: number; tipPull: number; trim: boolean
  // Growth. attraction 0 means no limit. tidy: with loops, stubs of one or two segments are left out of the view and
  // exports once growth pauses; tidyOpen: the same for veins without loops, off by default, as their short twigs are
  // part of a tree's look.
  segment: number; kill: number; attraction: number; loops: boolean; tidy: boolean; tidyOpen: boolean
  // The longest stub Leave out stubs leaves out, in segments.
  stubSegments: number
  inertia: number; wiggle: number; pull: number; pullMode: PullMode; apart: boolean; speed: number
  // Grow as a front: attractors appear as a front spreading from each system's roots, the farthest after this many
  // steps, so each tree fans out from its roots instead of sending one straight trunk across. 0 is off.
  front: number
  // Degrees: every grown step climbs at least this steeply from level, so the veins print without supports; 0 is off.
  minRise: number
  // Look. widthRule pipe: MultiPipe's Node, Strut and End size, radii in mm (veins/network pipeWidths). lengthTaper:
  // with Murray's law, how many ends a segment's length of vein counts as (0: the ends alone; veins/network veinWidths).
  widthRule: WidthRule | 'pipe'; tipWidth: number; maxWidth: number; exponent: number; lengthTaper: number
  nodeSize: number; strutSize: number; endSize: number
  // Smoothing for the view and the exports, once growth pauses: centre lines, and a taper with side branches at their
  // own width. smoothAmount: how far each point moves toward the middle of its neighbours each time, smoothPasses how
  // many times.
  smoothLines: boolean; smoothAmount: number; smoothPasses: number; taper: boolean
  // Shaping the curves after smoothing (lib/curves), once growth pauses: points evenly `spacing` mm apart along each
  // curve, and corners cut back `bevelSize` mm and closed in `bevelSegments` pieces (a right angle's; 1 is a chamfer).
  resample: boolean; spacing: number; bevel: boolean; bevelSize: number; bevelSegments: number
  // Clean up (lib/check), once growth pauses: duplicates and zero-length segments out, gaps welded, very short segments
  // collapsed, and twigs shorter than the tube they leave is wide left out. On to start (1.15.0): over a full factorial
  // sweep of Stage 1 it halved the surface's crossings and made no design worse.
  clean: boolean
  colorA: string; colorB: string; colorC: string; linkColor: string; modelColor: string
  modelLook: ModelLook
  // Tree mode (model 'crown'): the crown's shape and size in mm, and the roots grown across the bed.
  treeShape: TreeShape; crownHeight: number; crownWidth: number; crownBase: number; trunkHeight: number; trunkWidth: number
  roots: boolean; rootSpread: number; rootCount: number
  // mm up the trunk the roots climb to, lowest and highest, and how much the trunk's foot widens (0.55 is half again).
  rootClimbLow: number; rootClimbHigh: number; collar: number
  // What the view shows, which is also what the exports hold
  showVeins: boolean; showAttractors: boolean; showModel: boolean; showRoots: boolean
}

export const DEFAULTS: Settings = {
  mode: 'inside', model: 'bean',
  count: 3000, insidePlacement: 'even', surfacePlacement: 'even', shell: 6, seed: 1,
  clearance: 1,
  systems: 1, coupling: 'join', gap: 0.6, repel: 0.3, tipPull: 0.6, trim: true,
  segment: 1, kill: 2, attraction: 0, loops: false, tidy: true, tidyOpen: false, stubSegments: 2,
  inertia: 0.3, wiggle: 0.08, pull: 0, pullMode: 'up', apart: true, speed: 3, minRise: 0, front: 0,
  widthRule: 'murray', tipWidth: 0.8, maxWidth: 5, exponent: 2.5, lengthTaper: 0, nodeSize: 0.75, strutSize: 0.6, endSize: 0.5, smoothLines: false, smoothAmount: 0.45, smoothPasses: 4, taper: false,
  resample: false, spacing: 1, bevel: false, bevelSize: 0.4, bevelSegments: 3, clean: true,
  colorA: '#c0392b', colorB: '#6b55b8', colorC: '#2e86c1', linkColor: '#d4a017', modelColor: '#d9dde4',
  modelLook: 'glass',
  treeShape: 'fir', crownHeight: 160, crownWidth: 104, crownBase: 45, trunkHeight: 8, trunkWidth: 14,
  roots: true, rootSpread: 84, rootCount: 800, rootClimbLow: 15, rootClimbHigh: 30, collar: 0.55,
  showVeins: true, showAttractors: false, showModel: true, showRoots: true,
}

// Settings that only change how the view draws the veins, or how fast growth plays: the curves, the check and the
// surface are the same whatever they are.
const DRAWING_ONLY = new Set<string>(['colorA', 'colorB', 'colorC', 'linkColor', 'modelColor', 'modelLook', 'speed', 'showVeins', 'showAttractors', 'showModel', 'showRoots'])

/** The settings the curves are made from, as a key: it stays the same while only drawing settings change. */
export function curveKey(s: Settings): string {
  return JSON.stringify(s, (key, value: unknown) => (DRAWING_ONLY.has(key) ? undefined : value))
}

/** The settings of a curve key, with the drawing settings at their defaults: the curves never read them. */
export function curveSettings(key: string): Settings {
  return { ...DEFAULTS, ...(JSON.parse(key) as Partial<Settings>) }
}

export const LIMITS = {
  count: [100, 60_000], shell: [0.5, 50], seed: [1, 999_999], clearance: [0, 20],
  systems: [1, 3], gap: [0, 20], repel: [0, 1], tipPull: [0, 1],
  segment: [0.1, 20], kill: [0.1, 100], attraction: [0, 2000],
  inertia: [0, 0.95], wiggle: [0, 1.5], pull: [0, 1], speed: [1, 40], minRise: [0, 80], front: [0, 1000],
  tipWidth: [0.05, 20], maxWidth: [0.05, 60], exponent: [1.5, 4], lengthTaper: [0, 1], nodeSize: [0.025, 30], strutSize: [0.025, 30], endSize: [0.025, 30],
  crownHeight: [30, 400], crownWidth: [10, 400], crownBase: [1, 300], trunkHeight: [0, 300], trunkWidth: [2, 100],
  rootSpread: [10, 600], rootCount: [50, 5000], stubSegments: [1, 5], rootClimbLow: [0, 300], rootClimbHigh: [0, 300], collar: [0, 1.5],
  smoothAmount: [0.05, 1], smoothPasses: [1, 50], spacing: [0.05, 20], bevelSize: [0.01, 20], bevelSegments: [1, 8],
} as const

const CHOICES = {
  mode: ['inside', 'surface'],
  model: ['sphere', 'bean', 'lens', 'heart', 'tree', 'vase', 'pot', 'crown', 'imported'],
  insidePlacement: ['even', 'random', 'wall', 'shell'],
  surfacePlacement: ['even', 'random'],
  coupling: ['interweave', 'join'],
  pullMode: ['up', 'down', 'out', 'in'],
  widthRule: ['murray', 'even', 'pipe'],
  modelLook: ['glass', 'solid'],
  treeShape: ['fir', 'goblet', 'round'],
} as const

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v))

// Settings from a file or the last session: unknown keys are dropped, missing ones take their default and
// out-of-range numbers are brought into range.
export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const s: Settings = { ...DEFAULTS }
  const out = s as Record<string, unknown>
  for (const key of Object.keys(DEFAULTS) as (keyof Settings)[]) {
    const value = r[key], base = DEFAULTS[key]
    if (typeof base === 'number' && typeof value === 'number' && Number.isFinite(value)) out[key] = value
    else if (typeof base === 'boolean' && typeof value === 'boolean') out[key] = value
    else if (typeof base === 'string' && typeof value === 'string') out[key] = value
  }
  for (const [key, list] of Object.entries(CHOICES)) if (!(list as readonly string[]).includes(out[key] as string)) out[key] = DEFAULTS[key as keyof typeof CHOICES]
  for (const [key, range] of Object.entries(LIMITS)) out[key] = clamp(out[key] as number, range)
  s.rootCount = Math.round(s.rootCount); s.stubSegments = Math.round(s.stubSegments)
  s.smoothPasses = Math.round(s.smoothPasses); s.bevelSegments = Math.round(s.bevelSegments)
  if (s.rootClimbHigh < s.rootClimbLow) s.rootClimbHigh = s.rootClimbLow
  s.count = Math.round(s.count); s.seed = Math.round(s.seed); s.speed = Math.round(s.speed); s.systems = Math.round(s.systems)
  s.front = Math.round(s.front)
  for (const key of ['colorA', 'colorB', 'colorC', 'linkColor', 'modelColor'] as const) if (!/^#[0-9a-f]{6}$/i.test(s[key])) s[key] = DEFAULTS[key]
  return s
}

export const joining = (s: Pick<Settings, 'systems' | 'coupling'>) => s.systems === 2 && s.coupling === 'join'
export const interweaving = (s: Pick<Settings, 'systems' | 'coupling'>) => s.systems > 1 && !joining(s)

// Widths by Murray's law or even; with MultiPipe sizes, where only one width will do (the gap kept between systems as
// they grow), the widest of the three.
export const widthSettings = (s: Settings): WidthSettings => s.widthRule === 'pipe'
  ? { rule: 'even', tip: 2 * Math.max(s.nodeSize, s.strutSize, s.endSize), max: s.maxWidth, exponent: s.exponent }
  : { rule: s.widthRule, tip: s.tipWidth, max: s.maxWidth, exponent: s.exponent, perSegment: s.lengthTaper }
export const pipeSizes = (s: Settings): PipeSizes => ({ node: s.nodeSize, strut: s.strutSize, end: s.endSize })

// The engine's settings. Keep veins apart refuses new points closer than 0.45 of a segment to another vein.
// Space forks (veins/engine): a branch starts no nearer another fork, along the tree, than 2.5 times the two tubes are
// wide, so forks don't merge into a lump where thick veins branch often, as at a trunk.
export const SPACE_FORKS = 2.5
export function growthParams(s: Settings): GrowthParams {
  return {
    segment: s.segment, kill: s.kill, attraction: s.attraction, topology: s.loops && !joining(s) ? 'closed' : 'open',
    inertia: s.inertia, wiggle: s.wiggle, pull: s.pull, pullMode: s.pullMode, minRise: (s.minRise * Math.PI) / 180,
    crowd: s.apart ? 0.45 : 0, spaceForks: SPACE_FORKS, clearance: s.clearance, minLoop: 8, maxPoints: 400_000, seed: s.seed, front: s.front,
    systems: s.systems, coupling: s.coupling, gap: s.gap, repel: s.repel, tipPull: s.tipPull, widths: widthSettings(s),
  }
}

// Attractor settings, which place them anew when they change.
export type ScatterSpec = { mode: Mode; count: number; placement: string; shell: number; seed: number; clearance: number; systems: number; coupling: Coupling }
export const scatterSpec = (s: Settings): ScatterSpec => ({
  mode: s.mode, count: s.count, placement: s.mode === 'inside' ? s.insidePlacement : s.surfacePlacement,
  shell: s.shell, seed: s.seed, clearance: s.clearance, systems: s.systems, coupling: s.coupling,
})
export const scatterKey = (s: Settings) => JSON.stringify(scatterSpec(s))
// The settings besides those that say how deep in, or how far from a rim, a root is placed: the segment and the trunk's
// width (worker/runner resolve).
export const rootKey = (s: Settings) => JSON.stringify([s.segment, Math.max(s.tipWidth, s.maxWidth)])

// Where a preset's or a model's roots go: named spots on the model's skin, worked out from its box.
export type RootRule = 'bottom' | 'top' | 'hilum' | 'ends' | 'rim' | 'trunk'

export type PresetName = 'organ' | 'tree' | 'coral' | 'surface' | 'lattice' | 'roots' | 'join' | 'interweave'
type PresetValues = Partial<Settings>

// Presets set the growth and the look together. Lengths scale with the model, from a 100 mm reference, so a preset
// looks the same on a 30 mm pendant or a 300 mm lamp. model: the model a preset brings with it, unless the user's own
// STL is open.
export const PRESETS: { id: PresetName; label: string; tip: string; values: PresetValues; model?: ModelId; roots?: RootRule }[] = [
  { id: 'organ', label: 'Organ vessels', tip: 'Vessels that enter an organ at one spot and fill it, like arteries in a kidney.', model: 'bean',
    values: { mode: 'inside', systems: 1, count: 3000, insidePlacement: 'even', inertia: 0.3, wiggle: 0.08, pull: 0, loops: false, exponent: 2.5, colorA: '#c0392b' } },
  { id: 'tree', label: 'Tree', tip: 'A trunk that climbs into the crown and branches there, pulled upward, with more twigs near the crown’s edge.', model: 'tree', roots: 'trunk',
    values: { mode: 'inside', systems: 1, count: 2500, insidePlacement: 'wall', inertia: 0.35, wiggle: 0.12, pull: 0.3, pullMode: 'up', loops: false, exponent: 2.2, colorA: '#6b4a2f' } },
  { id: 'coral', label: 'Coral', tip: 'Wandering branches that change direction often and fill a ball, like coral or neurons.', model: 'sphere', roots: 'bottom',
    values: { mode: 'inside', systems: 1, count: 4000, insidePlacement: 'random', inertia: 0.1, wiggle: 0.7, pull: 0, loops: false, exponent: 3, colorA: '#d3542f' } },
  { id: 'surface', label: 'Surface vessels', tip: 'Vessels across a surface, like coronary arteries over a heart.', model: 'heart', roots: 'top',
    values: { mode: 'surface', systems: 1, count: 3000, surfacePlacement: 'even', inertia: 0.35, wiggle: 0.05, pull: 0, loops: false, exponent: 2.5, colorA: '#b3261e' } },
  { id: 'lattice', label: 'Lattice', tip: 'Veins that meet and join into one connected net over a vase: a lamp shade or vase to print as veins alone.', model: 'vase', roots: 'rim',
    values: { mode: 'surface', systems: 1, count: 2500, surfacePlacement: 'even', inertia: 0.1, wiggle: 0.05, pull: 0, loops: true, tidy: true, exponent: 2.2, colorA: '#2f4a1f' } },
  { id: 'roots', label: 'Roots round a pot', tip: 'Roots that start at the rim and grow down and round a pot.', model: 'pot', roots: 'rim',
    values: { mode: 'surface', systems: 1, count: 2500, surfacePlacement: 'even', inertia: 0.4, wiggle: 0.2, pull: 0.25, pullMode: 'down', loops: false, exponent: 2.4, colorA: '#7a5230' } },
  { id: 'join', label: 'Inlet to outlet', tip: 'An inlet tree and an outlet tree grow from opposite ends and join where they meet, so flow can pass through (mutual tree attraction).', model: 'lens', roots: 'ends',
    values: { mode: 'inside', systems: 2, coupling: 'join', count: 900, insidePlacement: 'even', inertia: 0.3, wiggle: 0.08, pull: 0, loops: false, trim: true, tipPull: 0.6, exponent: 3, colorA: '#c0392b', colorB: '#6b55b8' } },
  { id: 'interweave', label: 'Two interwoven', tip: 'Two separate systems that fill the same space without touching, like arteries and veins side by side.', model: 'lens', roots: 'ends',
    values: { mode: 'inside', systems: 2, coupling: 'interweave', count: 3000, insidePlacement: 'even', inertia: 0.3, wiggle: 0.08, pull: 0, loops: false, gap: 0.6, repel: 0.3, front: 100, exponent: 2.5, colorA: '#c0392b', colorB: '#6b55b8' } },
]

// Lengths that follow the model's size, from a 100 mm reference.
export function scaledLengths(size: number): Partial<Settings> {
  const k = Math.max(0.05, size / 100)
  const r = (v: number, digits = 2) => Math.max(10 ** -digits, Number(v.toFixed(digits)))
  return { segment: r(1 * k), kill: r(2 * k), clearance: r(1 * k), shell: r(6 * k), tipWidth: r(0.8 * k), maxWidth: r(5 * k), gap: r(0.6 * k), nodeSize: r(0.75 * k), strutSize: r(0.6 * k), endSize: r(0.5 * k), spacing: r(1 * k), bevelSize: r(0.4 * k) }
}

// What every preset starts from, for the settings that only some of them set: a preset grows the same whichever was
// chosen before it. Settings no preset touches (Min rise, Attraction distance, Width rule and the like) are yours, and stay.
const PRESET_START: PresetValues = { front: 0, coupling: 'join', pullMode: 'up', insidePlacement: 'even', surfacePlacement: 'even' }

export function applyPreset(s: Settings, name: PresetName, size: number): Settings {
  const preset = PRESETS.find(p => p.id === name)
  if (!preset) return s
  const lengths = scaledLengths(size)
  if (name === 'tree') { lengths.kill = Number((3 * size / 100).toFixed(2)); lengths.maxWidth = Number((9 * size / 100).toFixed(2)); lengths.tipWidth = Number((1 * size / 100).toFixed(2)) }
  if (name === 'lattice') lengths.kill = Number((1.6 * size / 100).toFixed(2))
  if (name === 'join') { lengths.segment = Number((1 * size / 100).toFixed(2)); lengths.kill = Number((2 * size / 100).toFixed(2)); lengths.maxWidth = Number((4 * size / 100).toFixed(2)) }
  // Glass shows veins inside a model; on its surface they need a solid one to sit on.
  const mode = preset.values.mode ?? s.mode
  return sanitizeSettings({ ...s, ...leaveTree(s), ...PRESET_START, ...preset.values, ...lengths, modelLook: mode === 'surface' ? 'solid' : 'glass' })
}

// The roots a model starts with, by rule.
export function defaultRootRule(model: ModelId | 'imported', mode: Mode): RootRule {
  switch (model) {
    case 'bean': return 'hilum'
    case 'lens': return 'ends'
    case 'heart': return 'top'
    case 'tree': case 'crown': return 'trunk'
    case 'vase': case 'pot': return mode === 'surface' ? 'rim' : 'bottom'
    default: return 'bottom'
  }
}

// The systems' names, for roots, colours and exports.
export const SYSTEM_NAMES = ['A', 'B', 'C']

// How fine the printable skin is: grid points across the thinnest tip's radius.
export type Detail = 'draft' | 'normal' | 'fine' | 'finest'
export const DETAIL_PER_TIP: Record<Detail, number> = { draft: 1.1, normal: 1.6, fine: 2.4, finest: 3.2 }
// Smooth (SubD) tubes: how many times the net is subdivided. Each time makes four quads of one.
export const SUBD_LEVELS: Record<Detail, number> = { draft: 1, normal: 2, fine: 3, finest: 4 }
// Smooth exports stay under this many triangles, about a 300 MB STL. A 22,000-point network at Fine would make 9.9
// million, and building them took about 2 GB of memory.
export const SUBD_MAX_TRIANGLES = 6_000_000
// The most subdivisions, up to the number wanted and at least one, that keep a net of this many quads within the
// budget: each makes four quads of one, and a quad is two triangles.
export function subdLevels(quads: number, wanted: number, max = SUBD_MAX_TRIANGLES): number {
  let levels = wanted
  while (levels > 1 && quads * 4 ** levels * 2 > max) levels--
  return levels
}

// Leaving Tree mode, for another model, mode or preset: what it turned on goes back to how it starts. Min rise (45°, for
// the crown to print with no supports) stops most other designs short, and smoothing, the taper and leaving out twigs
// change how they look. No preset sets any of them.
const TREE_ONLY = ['minRise', 'smoothLines', 'taper', 'tidyOpen', 'stubSegments'] as const
export const leaveTree = (s: Pick<Settings, 'model'>): Partial<Settings> =>
  (s.model === 'crown' ? Object.fromEntries(TREE_ONLY.map(k => [k, DEFAULTS[k]])) : {})

export const treeSpec = (s: Settings): TreeSpec => ({ shape: s.treeShape, height: s.crownHeight, width: s.crownWidth, base: s.crownBase, trunkHeight: s.trunkHeight, trunkWidth: s.trunkWidth })
export const inTreeMode = (s: Pick<Settings, 'model'>) => s.model === 'crown'

// Tree mode's growth: the contest's jewelry tree (160 mm crown, printed with no supports), its lengths scaled to the
// crown's height. Min rise 45°, smooth centre lines and taper, and twigs left out.
export function treeValues(s: Settings): Settings {
  const k = s.crownHeight / 160, r = (v: number) => Number((v * k).toFixed(2))
  return sanitizeSettings({
    ...s, mode: 'inside', model: 'crown', systems: 1, count: 220, insidePlacement: 'even', clearance: r(1.6), kill: r(14), segment: r(3),
    attraction: 0, loops: false, tidyOpen: true, inertia: 0.55, wiggle: 0.02, pull: 0.15, pullMode: 'up', apart: true, minRise: 45,
    widthRule: 'murray', tipWidth: r(3), maxWidth: r(12), exponent: 2, smoothLines: true, taper: true, colorA: '#6b4a2f', modelLook: 'glass',
    rootClimbLow: r(15), rootClimbHigh: r(30), stubSegments: 3, spacing: r(3), bevelSize: r(1.2),
    // As they start, so the tree grows the same whatever was open before it (Two interwoven grows as a front).
    front: 0, coupling: 'join', surfacePlacement: 'even', shell: r(6), gap: r(0.6), nodeSize: r(0.75), strutSize: r(0.6), endSize: r(0.5),
  })
}
