// The side panel's tabs, in the order of the work: Model (where and what veins grow in), Grow (presets, systems, growth
// and refining the curves it makes), Surface (the SubD MultiPipe surface built round the curves: its sizes and how it's
// built), Look (colours) and Export (files to print and for other apps).
import { count, mm } from '../lib/format'
import { MODELS, type ModelId } from '../lib/models'
import { inTreeMode, interweaving, joining, LIMITS, PRESETS, SYSTEM_NAMES, type Detail, type PresetName, type Settings } from '../lib/settings'
import type { CapType, ForkStyle, PipeOptions, RhinoPipe } from '../lib/subd'
import { CLEANS, ISSUE_COLORS, ISSUES, type CleanStats, type CurveCheck, type IssueKind } from '../lib/check'
import type { CurveStats } from '../lib/curves'
import { smoothCap } from '../lib/view'
import type { Compare, CurveLook, Stage } from './Viewport'
import type { DomainInfo } from '../worker/runner'
import { Button, ColorField, NumberField, RangeField, Section, Segmented, SwitchField } from './Controls'
import { Icon } from './Icon'

type Change = (patch: Partial<Settings>, key?: string | null) => void

// Why the climbs and the collar are off with Smooth tubes (lib/tree's bed join).
const CLIMB_SOLID = 'With Smooth tubes, the roots grow from four buttresses that meet in the middle of the trunk’s foot. Climbs are for Solid tubes (Surface tab).'
const COLLAR_SOLID = 'With Smooth tubes, the four buttresses flare the trunk’s foot, each starting as wide as the trunk. The collar is for Solid tubes (Surface tab).'

export function ModelPanel({ s, change, modelName, triangles, open, info, size, onSize, onModel, onOpenStl, onDefaultRoots, onRimRoots, onClearRoots, roots, placingRoots, busy, rootPlace, setRootPlace, onMode, onTree, smoothTubes = false }: {
  smoothTubes?: boolean
  s: Settings; change: Change; modelName: string; triangles: number; open: boolean; info: DomainInfo | null; size: number
  onMode: (mode: 'inside' | 'surface' | 'tree') => void; onTree: (patch: Partial<Settings>) => void
  onSize: (mm: number) => void; onModel: (id: ModelId) => void; onOpenStl: () => void
  onDefaultRoots: () => void; onRimRoots: () => void; onClearRoots: () => void; roots: number; placingRoots: boolean; busy: string | false
  rootPlace: 'skin' | 'middle'; setRootPlace: (place: 'skin' | 'middle') => void
}) {
  const inside = s.mode === 'inside', tree = inTreeMode(s)
  return <>
    <Section title="Where veins grow" tip="Through the inside of the model, across its surface, or as a tree you shape here.">
      <Segmented label="Where veins grow" hideLabel value={tree ? 'tree' : s.mode} onChange={onMode} options={[
        { value: 'inside', label: 'Inside', tip: 'Veins grow through the inside of a closed model and fill its volume, like vessels in an organ.' },
        { value: 'surface', label: 'On the surface', tip: 'Veins grow across the model’s skin and stay on it, like vessels over a heart or roots round a pot.' },
        { value: 'tree', label: 'Tree', tip: 'Grow a tree you shape here: a crown on a trunk, with roots across the bed, set up to print with no supports.' },
      ]} />
      {inside && open && !tree && <p className="hint">This model is open, so its {info?.openings && info.openings > 1 ? `${info.openings} openings are` : 'opening is'} closed with a flat cap to find its inside.</p>}
    </Section>
    {tree ? <TreeSections s={s} onTree={onTree} smoothTubes={smoothTubes} /> : <Section title="Model" tip="The shape veins grow in or on: a built-in one, or your own STL.">
      <label className="field" data-tip="A built-in model to grow in or on.">
        <span className="field-label">Shape</span>
        <select value={s.model} onChange={e => { const id = e.currentTarget.value; if (id !== 'imported') onModel(id as ModelId) }} aria-label="Shape">
          {MODELS.filter(m => m.id !== 'crown').map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          {s.model === 'imported' && <option value="imported">{modelName}</option>}
        </select>
      </label>
      <Button className="wide" tip="Open an STL file of your own: a closed model to grow inside, or any model to grow over. Millimetres." onClick={onOpenStl}><Icon name="open" />Open STL…</Button>
      <p className="hint">{modelName}: {count(triangles)} triangles, {open ? 'open (a sheet with rims)' : 'closed'}.</p>
      <NumberField label="Longest side" value={Math.round(size * 10) / 10} min={10} max={2000} step={1} digits={1} suffix="mm"
        tip="The model’s size: its longest side, in millimetres. Veins start again for a new size." onChange={onSize} />
    </Section>}
    <Section title="Attractors" tip="Points scattered in or on the model; veins grow toward them until every one is reached.">
      <RangeField label="Count" value={s.count} min={LIMITS.count[0]} max={LIMITS.count[1]} step={1} digits={0} log onRelease
        tip={interweaving(s) ? 'How many attractors each system gets. More means finer, denser veins.' : 'How many attractors to scatter. More means finer, denser veins.'} onChange={v => change({ count: Math.round(v) })} />
      {inside
        ? <Segmented label="Placement" columns={2} value={s.insidePlacement} onChange={insidePlacement => change({ insidePlacement })} options={[
          { value: 'even', label: 'Even', tip: 'Evenly spread through the inside, with no clumps.' },
          { value: 'random', label: 'Random', tip: 'Scattered at random, so veins are denser in places.' },
          { value: 'wall', label: 'Near the wall', tip: 'More toward the wall, so veins branch out under the skin, as a tree does near its crown’s edge.' },
          { value: 'shell', label: 'Shell', tip: 'Only in a layer under the wall, for vessels just below the skin.' },
        ]} />
        : <Segmented label="Placement" value={s.surfacePlacement} onChange={surfacePlacement => change({ surfacePlacement })} options={[
          { value: 'even', label: 'Even', tip: 'Evenly spread over the surface, by area.' },
          { value: 'random', label: 'Random', tip: 'Scattered at random over the surface.' },
        ]} />}
      {inside && s.insidePlacement === 'shell' && <RangeField label="Shell depth" value={s.shell} min={LIMITS.shell[0]} max={LIMITS.shell[1]} step={0.1} digits={1} suffix="mm" onRelease
        tip="How deep the layer of attractors under the wall is." onChange={shell => change({ shell })} />}
      <RangeField label="Edge clearance" value={s.clearance} min={LIMITS.clearance[0]} max={Math.min(LIMITS.clearance[1], size / 8)} step={0.1} digits={1} suffix="mm" onRelease
        tip={inside ? 'How far the veins’ centre lines stay from the model’s wall. To keep whole tubes inside, make it more than half the widest vein near the wall.' : 'How far veins stay from the model’s open rims.'} onChange={clearance => change({ clearance })} />
      <div className="seed-row">
        <NumberField label="Pattern" value={s.seed} min={LIMITS.seed[0]} max={LIMITS.seed[1]} tip="The pattern number: the same number always places the same attractors." onChange={seed => change({ seed: Math.round(seed) })} />
        <Button className="icon-button" label="New pattern" tip="A new random pattern of attractors." onClick={() => change({ seed: 1 + Math.floor(Math.random() * 999_999) })}><Icon name="dice" /></Button>
      </div>
    </Section>
    <Section title="Roots" tip="Where veins start. Click the model with the Roots tool (O) to add one.">
      <p className="hint">{roots ? `${count(roots)} ${roots === 1 ? 'root' : 'roots'}.` : placingRoots ? 'Placing the roots…' : 'No roots yet.'} Click the model with the Roots tool (O) to add one.</p>
      {inside && <Segmented label="A click puts a root" value={rootPlace} onChange={setRootPlace} options={[
        { value: 'skin', label: 'On the skin', tip: 'The vessel enters the model where you click, as an artery enters an organ. Shift-click for the middle instead.' },
        { value: 'middle', label: 'In the middle', tip: 'The root starts deep inside, halfway through the model under the click. Shift-click for the skin instead.' },
      ]} />}
      <div className="button-row">
        <Button unavailable={busy} tip="Put roots back on the model’s own spots, one for each system." onClick={onDefaultRoots}>Model’s spots</Button>
        <Button unavailable={busy || (inside && 'Roots along the rim are for growing On the surface.')} tip={open ? 'Six roots spread along the model’s open rim, as for roots round a pot.' : 'Six roots round the model’s top lip, as for roots round a pot.'} onClick={onRimRoots}>{open ? 'Along the rim' : 'Round the top'}</Button>
      </div>
      <Button className="wide" unavailable={busy || (!roots && 'There are no roots to clear.')} tip="Remove every root, to place your own." onClick={onClearRoots}>Clear roots</Button>
    </Section>
  </>
}

// Tree mode's own controls: the crown's shape and size, which grow the tree again, and the roots across the bed, which
// are worked out again once growth pauses.
function TreeSections({ s, onTree, smoothTubes }: { s: Settings; onTree: (patch: Partial<Settings>) => void; smoothTubes: boolean }) {
  const mmField = (key: 'crownHeight' | 'crownWidth' | 'crownBase' | 'trunkHeight' | 'trunkWidth', label: string, tip: string) =>
    <RangeField label={label} value={s[key]} min={LIMITS[key][0]} max={LIMITS[key][1]} step={1} digits={0} suffix="mm" onRelease tip={tip} onChange={v => onTree({ [key]: Math.round(v) })} />
  return <>
    <Section title="Crown" tip="The space the tree grows into. A new shape or size grows the tree again.">
      <Segmented label="Shape" value={s.treeShape} onChange={treeShape => onTree({ treeShape })} options={[
        { value: 'fir', label: 'Fir', tip: 'A straight cone over a gently rising underside, like a fir or a spruce.' },
        { value: 'goblet', label: 'Goblet', tip: 'A cone opening up from the trunk, rounded over the top, like an elm or a vase-shaped tree.' },
        { value: 'round', label: 'Round', tip: 'A rounded crown, like an oak or a lime.' },
      ]} />
      {mmField('crownHeight', 'Height', 'How tall the crown’s top stands above the bed.')}
      {mmField('crownWidth', 'Width', 'The crown at its widest.')}
      {mmField('crownBase', 'Crown base', 'How far the crown’s underside rises from the trunk to its widest. Rising at least as far as it reaches out lets every branch grow with Min rise at 45°.')}
      {mmField('trunkHeight', 'Trunk height', 'Bare trunk below the crown.')}
      {mmField('trunkWidth', 'Trunk width', 'The room the trunk grows up through. Its width comes from Murray’s law (Surface tab).')}
    </Section>
    <Section title="Roots on the bed" tip={smoothTubes ? 'Roots grown across the bed from four buttresses that meet in the middle of the trunk’s foot, one smooth piece with the tree. Their widths follow Sizes (Surface tab), as the crown’s do.' : 'Roots grown across the bed from the trunk’s foot, each climbing to the trunk’s side at its own height, with a flared collar at the foot. Their widths follow Sizes (Surface tab), as the crown’s do.'}>
      <SwitchField label="Roots" checked={s.roots} tip="Grow roots across the bed and join them to the trunk. They lie on the bed, so they print with no supports, and they widen the tree's footing." onChange={roots => onTree({ roots })} />
      <RangeField label="Spread" value={s.rootSpread} min={LIMITS.rootSpread[0]} max={LIMITS.rootSpread[1]} step={1} digits={0} suffix="mm" onRelease unavailable={!s.roots && 'Switch Roots on first.'}
        tip="How far across the bed the roots reach, edge to edge." onChange={v => onTree({ rootSpread: Math.round(v) })} />
      <RangeField label="Count" value={s.rootCount} min={LIMITS.rootCount[0]} max={LIMITS.rootCount[1]} step={1} digits={0} log onRelease unavailable={!s.roots && 'Switch Roots on first.'}
        tip="Attractors across the bed for the roots: more makes finer, denser roots." onChange={v => onTree({ rootCount: Math.round(v) })} />
      <RangeField label="Climb from" value={s.rootClimbLow} min={0} max={Math.max(1, s.crownHeight / 2)} step={0.5} digits={1} suffix="mm" onRelease unavailable={!s.roots ? 'Switch Roots on first.' : smoothTubes && CLIMB_SOLID}
        tip="The lowest point up the trunk a root climbs to. Roots spread between this and Climb to, so they meet the trunk all the way up a fluted flare, not in one ring. None climbs flatter than 48°." onChange={v => onTree({ rootClimbLow: v, rootClimbHigh: Math.max(v, s.rootClimbHigh) })} />
      <RangeField label="Climb to" value={s.rootClimbHigh} min={0} max={Math.max(1, s.crownHeight / 2)} step={0.5} digits={1} suffix="mm" onRelease unavailable={!s.roots ? 'Switch Roots on first.' : smoothTubes && CLIMB_SOLID}
        tip="The highest point up the trunk a root climbs to." onChange={v => onTree({ rootClimbHigh: v, rootClimbLow: Math.min(v, s.rootClimbLow) })} />
      <RangeField label="Collar" value={s.collar} min={0} max={1.5} step={0.05} digits={2} onRelease unavailable={!s.roots ? 'Switch Roots on first.' : smoothTubes && COLLAR_SOLID}
        tip="How much the trunk's foot widens where the roots meet it, fading upward: 0.55 widens it by half again." onChange={v => onTree({ collar: v })} />
    </Section>
  </>
}

export function GrowPanel({ s, change, onPreset, shape, compare, setCompare, compareOff, check, cleaned, running, showIssues, setShowIssues, onPulse, pulsing, noPulse }: {
  // The experiment: open or not, and why it can't be yet.
  onPulse: () => void; pulsing: boolean; noPulse: string | false
  s: Settings; change: Change; onPreset: (name: PresetName) => void
  // What Resample and Bevel made, and the curves shown: shaped, over the curves as they grew, or as they grew.
  shape?: CurveStats; compare: Compare; setCompare: (compare: Compare) => void; compareOff: string | false
  // The curve check, what Clean up fixed, and whether its problems are marked in the view.
  check: CurveCheck | null; cleaned?: CleanStats; running: boolean; showIssues: boolean; setShowIssues: (on: boolean) => void
}) {
  const join = joining(s), weave = interweaving(s), tree = inTreeMode(s)
  const woven = weave && 'Interwoven systems keep the Gap by narrowing where they pass close; moving the curves could undo it.'
  const smooth = s.smoothLines && !weave, resample = s.resample && !weave, bevel = s.bevel && !weave
  return <>
    <Section title="Presets" tip="Settings and a model to start from. They keep your own STL if one is open.">
      <div className="button-row preset-row">
        {PRESETS.map(p => <Button key={p.id} tip={p.tip} onClick={() => onPreset(p.id)}>{p.label}</Button>)}
      </div>
    </Section>
    <Section title="Systems" tip="One system of veins, or two or three that grow together.">
      <Segmented label="Systems" value={String(s.systems)} onChange={v => change({ systems: Number(v), ...(Number(v) === 3 ? { coupling: 'interweave' as const } : {}) })} options={[
        { value: '1', label: 'One', tip: 'One system of veins.' },
        { value: '2', label: 'Two', tip: 'Two systems that grow together: they join into one network, or interweave and stay apart.' },
        { value: '3', label: 'Three', tip: 'Three systems that interweave and stay apart, like the artery, portal vein and hepatic vein of a liver.' },
      ]} />
      {s.systems === 2 && <Segmented label="How they grow" value={s.coupling} onChange={coupling => change({ coupling })} options={[
        { value: 'join', label: 'Join', tip: 'An inlet tree and an outlet tree grow toward each other and join where they meet, so flow can pass through (mutual tree attraction, Kinstlinger et al. 2020).' },
        { value: 'interweave', label: 'Interweave', tip: 'Two separate systems that fill the same space and never touch.' },
      ]} />}
      {join && <>
        <RangeField label="Tip pull" value={s.tipPull} min={0} max={1} step={0.05} digits={2} tip="How strongly each tree’s free tips pull the other tree, so tips meet and join." onChange={tipPull => change({ tipPull }, 'tipPull')} />
        <SwitchField label="Trim dead ends" checked={s.trim} tip="Leave out vein ends that never met the other tree, so every vein shown and exported carries flow from inlet to outlet." onChange={trim => change({ trim })} />
      </>}
      {weave && <>
        <RangeField label="Gap" value={s.gap} min={0} max={Math.min(LIMITS.gap[1], 10)} step={0.05} digits={2} suffix="mm" tip="The space kept between the tube surfaces of different systems. Where they pass closer, the tubes narrow." onChange={gap => change({ gap }, 'gap')} />
        <RangeField label="Repel" value={s.repel} min={0} max={1} step={0.05} digits={2} tip="How strongly veins steer away from other systems as they grow." onChange={repel => change({ repel }, 'repel')} />
      </>}
      {s.systems > 1 && <p className="hint">Add each system’s roots with the Roots tool: pick {SYSTEM_NAMES.slice(0, s.systems).join(', ')} in the bar above the model.</p>}
    </Section>
    <Section title="Growth" tip="How the veins grow toward the attractors.">
      <RangeField label="Segment length" value={s.segment} min={LIMITS.segment[0]} max={LIMITS.segment[1]} step={0.05} digits={2} suffix="mm" tip="How far a vein grows each step. Shorter makes smoother, finer veins." onChange={segment => change({ segment }, 'segment')} />
      <RangeField label="Kill distance" value={s.kill} min={LIMITS.kill[0]} max={Math.min(LIMITS.kill[1], 30)} step={0.05} digits={2} suffix="mm" tip="An attractor this close to a vein is reached. Larger leaves more space between veins." onChange={kill => change({ kill }, 'kill')} />
      <RangeField label="Attraction distance" value={s.attraction} min={0} max={200} step={0.5} digits={1} suffix="mm" tip="How far a vein senses attractors; 0 means no limit. A limit makes veins grow out from the roots in waves." onChange={attraction => change({ attraction }, 'attraction')} />
      <RangeField label="Grow as a front" value={s.front} min={0} max={400} step={5} digits={0} suffix="steps" tip="Attractors appear as a front spreading from each system’s roots, reaching the farthest after this many steps, so each tree fans out from its roots and branches on the way, instead of each root sending one straight trunk across the model. 0 is off: every attractor is there from the start." onChange={front => change({ front: Math.round(front) }, 'front')} />
      <SwitchField label="Loops" checked={s.loops && !join} unavailable={join && 'Join closes the network itself, where the two trees meet.'} tip="Veins that reach the same attractor from two sides join there, closing loops into a net." onChange={loops => change({ loops })} />
      <RangeField label="Keep heading" value={s.inertia} min={0} max={LIMITS.inertia[1]} step={0.05} digits={2} tip="How much of its last direction a vein keeps. More makes long, smooth vessels." onChange={inertia => change({ inertia }, 'inertia')} />
      <RangeField label="Wiggle" value={s.wiggle} min={0} max={LIMITS.wiggle[1]} step={0.05} digits={2} tip="A wobble added to each step, so veins wander." onChange={wiggle => change({ wiggle }, 'wiggle')} />
      <RangeField label="Pull" value={s.pull} min={0} max={1} step={0.05} digits={2} tip="A steady pull on every step, in the direction below." onChange={pull => change({ pull }, 'pull')} />
      <Segmented label="Pull toward" unavailable={!(s.pull > 0) && 'Set Pull above 0 first.'} value={s.pullMode} onChange={pullMode => change({ pullMode })} options={[
        { value: 'up', label: 'Up', tip: 'Pull veins upward, as a tree grows toward light.' },
        { value: 'down', label: 'Down', tip: 'Pull veins downward, as roots grow.' },
        { value: 'out', label: 'Out', tip: 'Pull veins away from their root.' },
        { value: 'in', label: 'In', tip: 'Pull veins toward the middle of the model.' },
      ]} />
      <RangeField label="Min rise" value={s.minRise} min={LIMITS.minRise[0]} max={LIMITS.minRise[1]} step={1} digits={0} suffix="°"
        tip="Every step climbs at least this steeply from level, as a plant holds each branch at a set angle to gravity (its gravitropic set-point angle). At 45° a printer builds the veins without supports. Veins can only climb, so put the roots at the bottom. 0 turns it off."
        onChange={minRise => change({ minRise: Math.round(minRise) }, 'minRise')} />
      <SwitchField label="Keep veins apart" checked={s.apart} tip="A vein can’t grow onto another vein of its own system." onChange={apart => change({ apart })} />
      <RangeField label="Speed" value={s.speed} min={LIMITS.speed[0]} max={LIMITS.speed[1]} step={1} digits={0} suffix="/frame" tip="Growth steps per frame on screen. It changes how fast you see growth, not the result." onChange={speed => change({ speed: Math.round(speed) }, 'speed')} />
    </Section>
    <Section title="Refine curves" tip="Stage 1: the curve network the veins make, before a surface is built round it. Changes show once growth pauses, and the surface (Surface tab) follows them.">
      {!join && <SwitchField label="Leave out stubs" checked={s.loops ? s.tidy : s.tidyOpen}
        tip={s.loops ? 'Leave out vein ends no longer than Stub length, left where a vein set out toward an attractor another vein reached first; longer free ends stay. The view tidies once growth pauses, and the exports hold what it shows.'
          : `Leave out twigs no longer than Stub length, left where a vein set out toward an attractor another vein reached first; longer twigs stay.${tree ? ' The roots leave out twigs shorter than three times their root’s radius, which look like knobs, and tips that hook back.' : ''} The view tidies once growth pauses, and the exports hold what it shows.`}
        onChange={on => change(s.loops ? { tidy: on } : { tidyOpen: on })} />}
      {!join && (s.loops ? s.tidy : s.tidyOpen) && <RangeField label="Stub length" value={s.stubSegments} min={1} max={5} step={1} digits={0} suffix="segments"
        tip="The longest stub left out, in segments. Longer leaves out the short twigs that make small forks look knobby." onChange={v => change({ stubSegments: Math.round(v) })} />}
      <SwitchField label="Smooth centre lines" checked={smooth} unavailable={woven}
        tip="Round the zig-zag along each vein into flowing curves, as it runs on through its forks. Tips, roots and joins stay put, and with Min rise no vein grows flatter than it. The view smooths once growth pauses, and the exports hold what it shows."
        onChange={smoothLines => change({ smoothLines })} />
      {smooth && <>
        <RangeField label="Amount" value={s.smoothAmount} min={LIMITS.smoothAmount[0]} max={LIMITS.smoothAmount[1]} step={0.05} digits={2}
          tip="How far each point moves toward the middle of its two neighbours each time: a little at 0.05, all the way at 1." onChange={smoothAmount => change({ smoothAmount }, 'smoothAmount')} />
        <RangeField label="Iterations" value={s.smoothPasses} min={LIMITS.smoothPasses[0]} max={LIMITS.smoothPasses[1]} step={1} digits={0}
          tip={`How many times each point moves. More rounds the curves into longer bends, up to a limit: a point moves at most ${mm(smoothCap(s), 2)} from where it grew (${s.mode === 'surface' ? 'a quarter of the tip width, so the veins stay sunk in the skin' : 'half the edge clearance, or a quarter of a segment if that is more'}).`}
          onChange={v => change({ smoothPasses: Math.round(v) }, 'smoothPasses')} />
      </>}
      <SwitchField label="Resample" checked={resample} unavailable={woven}
        tip="Space the points evenly along each curve. Each curve keeps its nodes and ends, the segment it leaves each of them by (so forks keep their shape), and its corners sharper than 35°; the points between are spaced evenly. Fewer points make a simpler curve and a lighter surface: with MultiPipe’s Segment on Auto (Surface tab), the rings round each tube follow the spacing."
        onChange={on => change({ resample: on })} />
      {resample && <RangeField label="Point spacing" value={s.spacing} min={LIMITS.spacing[0]} max={Math.max(s.spacing, Math.min(LIMITS.spacing[1], 10 * s.segment))} step={0.05} digits={2} suffix="mm"
        tip={`How far apart the points are along each curve, between the points it keeps. The veins grew ${mm(s.segment, 2)} a step, and a stretch takes as many points as its length rounds to. For a rounder Bevel, space the points further apart first: a corner can use half of each segment beside it.`} onChange={spacing => change({ spacing }, 'spacing')} />}
      <SwitchField label="Bevel corners" checked={bevel} unavailable={woven}
        tip="Cut or round the corner at each point along the curves (not at nodes or ends). One segment cuts each corner straight, a chamfer; more round it on an arc, a fillet."
        onChange={on => change({ bevel: on })} />
      {bevel && <>
        <RangeField label="Bevel size" value={s.bevelSize} min={LIMITS.bevelSize[0]} max={Math.max(s.bevelSize, Math.min(LIMITS.bevelSize[1], 5 * s.segment))} step={0.01} digits={2} suffix="mm"
          tip="How far back from each corner the bevel starts, on both sides. A corner takes at most half of each segment beside it, so two bevels never overlap: for larger bevels, Resample with a longer Point spacing first."
          onChange={bevelSize => change({ bevelSize }, 'bevelSize')} />
        <RangeField label="Bevel segments" value={s.bevelSegments} min={LIMITS.bevelSegments[0]} max={LIMITS.bevelSegments[1]} step={1} digits={0}
          tip="Pieces round a right-angle corner: 1 cuts it straight, more round it. A gentler corner takes fewer, in proportion to its angle."
          onChange={v => change({ bevelSegments: Math.round(v) }, 'bevelSegments')} />
      </>}
      {shape && <p className="hint">{shapeNote(shape, s)}</p>}
      <Segmented label="Compare" value={compare} unavailable={compareOff} onChange={setCompare} options={[
        { value: 'shaped', label: 'Shaped', tip: 'The curves as Smooth, Resample and Bevel leave them: the surface is built round these. Press 6 to step through.' },
        { value: 'both', label: 'Both', tip: 'The shaped curves over the curves as they grew, drawn in grey, to see what moved. Press 6 to step through.' },
        { value: 'original', label: 'Original', tip: 'The curves as they grew, before Smooth, Resample and Bevel. Press 6 to step through.' },
      ]} />
    </Section>
    <Section title="Check the curves" tip="What may give MultiPipe trouble, once growth pauses, and a one-click cleanup.">
      <CheckList check={check} running={running} />
      <SwitchField label="Show them in the view" checked={showIssues} unavailable={!check && (running ? 'The curves are checked once growth pauses.' : 'Checking the curves…')}
        tip="Mark each problem in the view: amber where Clean up fixes it, violet where it stays." onChange={setShowIssues} />
      {s.clean
        ? <SwitchField label="Clean up" checked tip="Leave out stubs, and drop duplicate, zero-length and very short segments and weld gaps, once growth pauses. Off puts them back." onChange={clean => change({ clean })} />
        : <Button className="wide" unavailable={!check ? (running ? 'The curves are checked once growth pauses.' : 'Checking the curves…') : !CLEANS.some(k => check.counts[k] > 0) && 'Nothing to clean up: no stubs, gaps, duplicate or very short segments.'}
          tip="In one click: leave out the stubs, drop duplicate, zero-length and very short segments, and weld gaps. The surface and every export take the cleaned curves; Undo, or Clean up switched off, puts them back." onClick={() => change({ clean: true })}>Clean up</Button>}
      {s.clean && cleaned && <p className="hint">{cleanNote(cleaned)}</p>}
    </Section>
    <Section title="Experiment" folded="Grow with your pulse">
      <p className="hint">In a mouse embryo’s yolk sac, the first vessels are a plain mesh. They become a branching tree only when blood flows through them with enough force. Here, each beat of your own pulse grows the veins one step, and a longer wait grows a longer one. The kidney takes about 70 beats.</p>
      <Button className="wide" pressed={pulsing} unavailable={noPulse} tip="Press at each beat of your pulse to grow the veins. One Undo takes your beats back." onClick={onPulse}>Grow with your pulse</Button>
    </Section>
  </>
}

// The check's rows: each kind it found, with a dot in its marker's colour, and a line for the kinds a grown network never
// has, when it has none of them.
const ISSUE_ROWS: Record<IssueKind, { label: string; tip: string }> = {
  gap: { label: 'Gaps', tip: 'Two points closer than a hundredth of a segment that don’t meet. Clean up welds them.' },
  duplicate: { label: 'Duplicate segments', tip: 'A segment twice, or one of no length. Clean up drops it.' },
  short: { label: 'Very short segments', tip: 'A segment under a tenth of the median segment. Clean up collapses it onto its end with more segments.' },
  hairpin: { label: 'Hairpins', tip: 'A vein that turns back on itself, more than 135° within its tube’s width. Kink angle can’t make a corner past 135°, so the tube folds through itself there. They stay as they are: Smooth centre lines or Bevel corners open some of them up. Clean up never makes one: it keeps a stub whose fork would fold back without it.' },
  stub: { label: 'Stubs', tip: 'Twigs shorter than the tube they leave is wide. The surface crosses itself at most of them (about two thirds of its crossings on the presets); Clean up leaves them out, but for one whose fork would fold back into a hairpin without it.' },
  closeForks: { label: 'Close forks', tip: 'Forks closer together than their tubes are wide, so their joints overlap. They stay as they are: merging them made the surface cross itself more.' },
  poke: { label: 'Ends inside another tube', tip: 'A vein that ends inside another vein’s tube. They stay as they are: joining or trimming them made the surface cross itself more.' },
  fold: { label: 'Folds', tip: 'Two segments that leave a point within 10° of each other. They stay as they are: turning them into forks made some designs cross themselves more.' },
  overlap: { label: 'Tubes passing through each other', tip: 'Places where two veins, far apart along the network, pass through each other’s tubes, each counted once. A slicer joins them as it slices; a CAD app can’t make one solid of them.' },
}
function CheckList({ check, running }: { check: CurveCheck | null; running: boolean }) {
  if (!check) return <p className="hint">{running ? 'The curves are checked once growth pauses.' : 'Checking the curves…'}</p>
  const rows = ISSUES.filter(k => check.counts[k] > 0)
  const none = (['gap', 'duplicate', 'short'] as IssueKind[]).every(k => !check.counts[k])
  return <>
    {none && <p className="hint">No gaps, duplicate or very short segments: the curves meet where they should.</p>}
    {rows.length ? <ul className="issue-list">
      {rows.map(k => <li key={k} data-tip={ISSUE_ROWS[k].tip}>
        <span className="system-dot" style={{ background: CLEANS.includes(k) ? ISSUE_COLORS.fixed : ISSUE_COLORS.kept }} aria-hidden="true" />
        <span>{ISSUE_ROWS[k].label}</span><span className="issue-count">{count(check.counts[k])}</span>
      </li>)}
    </ul> : <p className="hint">Nothing else to flag.</p>}
  </>
}
function cleanNote(c: CleanStats): string {
  const parts = [c.stubs && `left out ${count(c.stubs)} stubs`, c.duplicates && `dropped ${count(c.duplicates)} duplicate or zero-length segments`, c.short && `collapsed ${count(c.short)} very short segments`, c.gaps && `welded ${count(c.gaps)} gaps`].filter(Boolean)
  return parts.length ? `Cleaned up: ${parts.join(', ')}.` : 'Nothing needed cleaning up.'
}

// What Resample and Bevel made, in a line.
function shapeNote(shape: CurveStats, s: Settings): string {
  const parts = [s.resample && shape.between > 0
    ? `${count(shape.curves)} curves and ${count(shape.points)} points: kept where curves fork, end or turn sharply, and about ${mm(shape.between, 2)} apart between`
    : `${count(shape.curves)} curves and ${count(shape.points)} points`]
  if (s.bevel) parts.push(`${count(shape.corners)} corners bevelled${s.bevelSize > shape.bevelRoom * 1.02 ? `, most held to ${mm(shape.bevelRoom, 2)}, half the segment beside them` : ''}`)
  return `${parts.join('; ')}.`
}

// How thin a tip may be for common printers, mm.
const FDM_MIN = 0.8, RESIN_MIN = 0.3
// The thinnest tube's width: the tip width, MultiPipe's Node and strut sizes, or with Forks: Rhino on Smooth tubes its
// NodeSize (One size), the gradient's smaller end, or the tip width, times StrutSize.
function thinnestTube(s: Settings, pipe: Required<PipeOptions>, smooth: boolean): number {
  const base = s.widthRule === 'pipe' ? 2 * Math.min(s.nodeSize, s.strutSize, s.endSize) : s.tipWidth
  if (!smooth || pipe.forks !== 'rhino') return base
  const rp = pipe.rhino, size = rp.sizes === 'one' ? 2 * rp.nodeSize : rp.sizes === 'gradient' ? 2 * Math.min(rp.from, rp.to) : base
  return size * rp.strutSize
}

export function LookPanel({ s, change }: { s: Settings; change: Change }) {
  const colours: [keyof Settings, string][] = [['colorA', 'System A'], ['colorB', 'System B'], ['colorC', 'System C']]
  return <>
    <Section title="Colours" tip="Colours for the view, the picture and the 3MF file.">
      {colours.slice(0, s.systems).map(([key, label]) => <ColorField key={key} label={s.systems > 1 ? label : 'Veins'} value={s[key] as string} tip={`The colour of ${s.systems > 1 ? label : 'the veins'}.`} onChange={v => change({ [key]: v } as Partial<Settings>, key)} />)}
      {joining(s) && <ColorField label="Joins" value={s.linkColor} tip="The colour of the joins where the two trees met." onChange={linkColor => change({ linkColor }, 'linkColor')} />}
      <ColorField label="Model" value={s.modelColor} tip="The colour of the model." onChange={modelColor => change({ modelColor }, 'modelColor')} />
    </Section>
    <Section title="Model" tip="How the model is drawn.">
      <Segmented label="Model looks" value={s.modelLook} onChange={modelLook => change({ modelLook })} options={[
        { value: 'glass', label: 'Glass', tip: 'See-through, to watch veins grow inside.' },
        { value: 'solid', label: 'Solid', tip: 'Solid, to see veins on its surface.' },
      ]} />
    </Section>
  </>
}

// Stage 2: the surface built round the curves. Smooth tubes are SubD pipes, as Rhino's MultiPipe makes them, with its
// settings; Solid tubes are one watertight solid made on a grid.
export function SurfacePanel({ s, change, stage, setStage, curves, setCurves, note, tubes, setTubes, detail, setDetail, pipe, setPipe, fillet, setFillet, smoothing, setSmoothing, even, setEven, flat, setFlat, flatOff, nothing }: {
  s: Settings; change: Change; stage: Stage; setStage: (stage: Stage) => void; curves: CurveLook; setCurves: (look: CurveLook) => void; note: string
  tubes: 'subd' | 'voxel'; setTubes: (t: 'subd' | 'voxel') => void; detail: Detail; setDetail: (d: Detail) => void
  pipe: Required<PipeOptions>; setPipe: (patch: Partial<PipeOptions>) => void
  fillet: number; setFillet: (v: number) => void; smoothing: number; setSmoothing: (v: number) => void; even: boolean; setEven: (on: boolean) => void
  flat: boolean; setFlat: (on: boolean) => void; flatOff: string | false; nothing: string | false
}) {
  const smooth = tubes === 'subd', on = stage === 'surface'
  const forSmooth = !smooth && 'MultiPipe’s settings are for Smooth tubes. Solid tubes are made on a grid instead.'
  const rhino = pipe.forks === 'rhino', rp = pipe.rhino
  const setRhino = (patch: Partial<RhinoPipe>) => setPipe({ rhino: { ...pipe.rhino, ...patch } })
  const forSolid = smooth && 'For Solid tubes. Smooth tubes blend their forks, and are smooth and even, already.'
  const sizes = s.widthRule === 'pipe'
  const thinnest = thinnestTube(s, pipe, smooth)
  return <>
    <Section title="Surface" tip="Stage 2: the tubes built round the curve network, as they will print. Turn the surface on once the curves are as you want them; it follows every change to them.">
      <SwitchField label="Show the surface" checked={on} unavailable={nothing} tip="Build the tubes round the curves and show them, as the STL will be. They build again when anything changes, at Draft detail first while you adjust, then at your Detail (5)." onChange={v => setStage(v ? 'surface' : 'curves')} />
      {on && note && <p className="hint">{note}</p>}
      <Segmented label="Curves over it" value={curves} onChange={setCurves} unavailable={!on && 'Show the surface first. On their own, the curves are always shown.'} options={[
        { value: 'show', label: 'Show', tip: 'The curve network drawn over the surface, its nodes and ends too.' },
        { value: 'dim', label: 'Dim', tip: 'The curves drawn faintly over the surface.' },
        { value: 'hide', label: 'Hide', tip: 'The surface alone.' },
      ]} />
      <Segmented label="Tubes" value={tubes} onChange={setTubes} options={[
        { value: 'subd', label: 'Smooth', tip: 'SubD MultiPipe: a quad net round the curves, smoothed as Catmull–Clark subdivision does, like Rhino’s MultiPipe: clean quads and smooth forks, each vein its own width. Where two tubes pass through each other they cross; your slicer joins them. In Tree mode, the roots grow from four buttresses that meet in the middle of the trunk’s foot, one smooth piece with the tree.' },
        { value: 'voxel', label: 'Solid', tip: 'Every tube made together on a fine grid: one watertight solid that never crosses itself, in a larger file.' },
      ]} />
      <Segmented label="Detail" value={detail} onChange={setDetail} options={smooth ? [
        { value: 'draft', label: 'Draft', tip: 'Subdivision level 1: the net subdivided once, a small file.' },
        { value: 'normal', label: 'Normal', tip: 'Subdivision level 2: smooth tubes for most prints.' },
        { value: 'fine', label: 'Fine', tip: 'Subdivision level 3: smoother tubes, and a large file.' },
        { value: 'finest', label: 'Finest', tip: 'Subdivision level 4, within the triangle budget: for very large prints.' },
      ] : [
        { value: 'draft', label: 'Draft', tip: 'A coarser surface and a smaller file, quick to make.' },
        { value: 'normal', label: 'Normal', tip: 'Smooth tubes for most prints.' },
        { value: 'fine', label: 'Fine', tip: 'Finer tubes: 2.4 grid points across the finest tip’s radius.' },
        { value: 'finest', label: 'Finest', tip: 'The finest grid, 3.2 points across the finest tip’s radius: the least grain on thin veins and big prints, and the largest file.' },
      ]} />
      <SwitchField label="Flat base" checked={flat} unavailable={flatOff}
        tip={smooth ? 'Cut the tubes flat at the middle of the lowest vein, so the veins lying lowest sit flat on the bed, not on a round edge. Smooth tubes have what lies below pressed flat onto the base, so the file stays closed.' : 'Cut the tubes flat at the middle of the lowest vein, so the veins lying lowest sit flat on the bed, not on a round edge.'}
        onChange={setFlat} />
    </Section>
    <Section title="Sizes" tip={`How wide the tubes are round the curves. The surface and every export use the same widths.${inTreeMode(s) ? ' Tree mode’s roots on the bed follow them too, at about half the size (as the contest’s tree had 1.6 mm roots under 3 mm tips).' : ''}`}>
      <Segmented label="Width rule" value={s.widthRule} onChange={widthRule => change({ widthRule })} options={[
        { value: 'murray', label: 'Murray’s law', tip: 'Veins thicken toward the roots: at each fork, the widths follow Murray’s law, as in blood vessels.' },
        { value: 'even', label: 'Even', tip: 'Every vein the same width.' },
        { value: 'pipe', label: 'Node and strut', tip: 'MultiPipe’s sizes: a radius at the nodes, where three curves or more meet; another along the struts between them; and another at the open ends.' },
      ]} />
      {sizes ? <>
        <RangeField label="Node size" value={s.nodeSize} min={LIMITS.nodeSize[0]} max={Math.min(LIMITS.nodeSize[1], 15)} step={0.05} digits={2} suffix="mm" tip="MultiPipe’s Node size: the tube’s radius where three curves or more meet. Bigger than Strut size makes a knot at each node; smaller, a waist." onChange={nodeSize => change({ nodeSize }, 'nodeSize')} />
        <RangeField label="Strut size" value={s.strutSize} min={LIMITS.strutSize[0]} max={Math.min(LIMITS.strutSize[1], 15)} step={0.05} digits={2} suffix="mm" tip="MultiPipe’s Strut size: the tube’s radius along the curves between nodes, eased from the node’s within twice the bigger of the two." onChange={strutSize => change({ strutSize }, 'strutSize')} />
        <RangeField label="End size" value={s.endSize} min={LIMITS.endSize[0]} max={Math.min(LIMITS.endSize[1], 15)} step={0.05} digits={2} suffix="mm" tip="MultiPipe’s End size: the tube’s radius at the network’s open ends, its tips and roots." onChange={endSize => change({ endSize }, 'endSize')} />
      </> : <>
        <RangeField label="Tip width" value={s.tipWidth} min={LIMITS.tipWidth[0]} max={Math.min(LIMITS.tipWidth[1], 10)} step={0.05} digits={2} suffix="mm" tip="The width of the finest veins, at their tips." onChange={tipWidth => change({ tipWidth }, 'tipWidth')} />
        <RangeField label="Widest" value={s.maxWidth} min={LIMITS.maxWidth[0]} max={Math.min(LIMITS.maxWidth[1], 30)} step={0.05} digits={2} suffix="mm" unavailable={s.widthRule === 'even' && 'Even widths use the tip width everywhere.'} tip="The widest a vein can be, near the roots." onChange={maxWidth => change({ maxWidth }, 'maxWidth')} />
        <RangeField label="Murray exponent" value={s.exponent} min={LIMITS.exponent[0]} max={LIMITS.exponent[1]} step={0.05} digits={2} unavailable={s.widthRule === 'even' && 'Even widths don’t use it.'} tip="Lower thickens veins faster toward the roots; 3 is blood vessels’ value." onChange={exponent => change({ exponent }, 'exponent')} />
        <RangeField label="Length taper" value={s.lengthTaper} min={LIMITS.lengthTaper[0]} max={LIMITS.lengthTaper[1]} step={0.01} digits={2} unavailable={s.widthRule === 'even' && 'Even widths don’t taper.'} tip="How much a vein narrows along its length, not only at forks: each segment of vein beyond a point counts as this many ends. 0 keeps a vein one width from fork to fork; higher narrows it a little at every point, smoothly, as Grasshopper’s MultiPipe trees look. Murray’s law still holds at every fork. With interwoven systems the Gap still narrows tubes where they pass close." onChange={lengthTaper => change({ lengthTaper }, 'lengthTaper')} />
      </>}
      {thinnest < RESIN_MIN
        ? <p className="hint warning">Tubes under {RESIN_MIN} mm wide are too thin to print on most printers.</p>
        : thinnest < FDM_MIN && <p className="hint">Tubes under {FDM_MIN} mm wide suit resin printers; a filament printer needs about {FDM_MIN} mm.</p>}
      <SwitchField label="Smooth taper" checked={s.taper && !interweaving(s) && !sizes} unavailable={sizes ? 'Node and strut sizes set the widths, eased between nodes already.' : interweaving(s) && 'Interwoven systems keep the Gap by narrowing where they pass close; a smooth taper could undo it.'}
        tip="Veins narrow evenly along their length instead of stepping down at each fork, and a side branch starts at its own width, so a fork is a clean Y. The view tapers once growth pauses, and the exports hold what it shows."
        onChange={taper => change({ taper })} />
    </Section>
    <Section title="MultiPipe" tip="How the Smooth tubes are built round the curves, with Rhino’s MultiPipe settings. STEP NURBS and the OBJ SubD net use them too.">
      <Segmented<ForkStyle> label="Forks" value={pipe.forks} onChange={forks => setPipe({ forks })} unavailable={forSmooth} options={[
        { value: 'graft', label: 'Grafted', tip: 'The straightest pair of veins runs on through each fork, and the other vein grows out of its side. It holds up where forks crowd, as in grown networks.' },
        { value: 'seam', label: 'Shared', unavailable: pipe.ring === 6 && 'Shared forks need 4 ring points: with 6, every fork is grafted.', tip: 'A fork of three veins of like width, with room round it, is built as vessel models build a bifurcation: the three tubes end at the fork and share their last rings, so nothing pinches below it, and Node smoothing can round its crotch. Crowded forks and thin side branches stay grafted.' },
        { value: 'rhino', label: 'Rhino', tip: 'The whole net built as Rhino’s MultiPipe (the Grasshopper component) builds it: its nodes, rings and caps, point for point, with EndOffset and its other inputs below. Each tube is one width along a segment, the mean of its two ends. Grown networks cross themselves more than with Grafted.' },
      ]} />
      {rhino ? <>
        <Segmented<RhinoPipe['sizes']> label="SizePoints" value={rp.sizes} onChange={sizes => setRhino({ sizes })} unavailable={forSmooth} options={[
          { value: 'veins', label: 'Veins', tip: 'Every point of the curves its own width, as Sizes sets it: MultiPipe’s NodeSize with a SizePoint at every point.' },
          { value: 'one', label: 'One size', tip: 'One NodeSize everywhere, and no SizePoints.' },
          { value: 'gradient', label: 'Gradient', tip: 'NodeSize grows evenly from one end of the network to the other along an axis: a SizePoint at every point, each its own size.' },
        ]} />
        <Segmented<RhinoPipe['curves']> label="Curves" value={rp.curves} onChange={curves => setRhino({ curves })} unavailable={forSmooth} options={[
          { value: 'spline', label: 'Spline', tip: 'Each vein as a smooth curve through every point it grew through, with points along it spaced for MultiPipe: smooth tubes. Forks, tips and kinks stay where they are.' },
          { value: 'grown', label: 'As grown', tip: 'The veins as they grew, a point every segment. MultiPipe puts a ring at each point and turns it with the bend there, so the tubes come out lumpy.' },
        ]} />
        {rp.curves === 'spline' && <RangeField label="Ring spacing" value={rp.spacing} min={1} max={6} step={0.1} digits={1} suffix="× radius" unavailable={forSmooth}
          tip="How far apart the spline’s points are, in radii of the tube MultiPipe builds there (NodeSize or the vein’s width, times StrutSize), so each tube’s rings are spaced to its own width; closer where a vein turns more than 15°, never closer than 3/4 of a grown segment. 2.4 makes square faces." onChange={spacing => setRhino({ spacing })} />}
        {rp.sizes === 'one' && <RangeField label="NodeSize" value={rp.nodeSize} min={0.05} max={10} step={0.05} digits={2} suffix="mm" unavailable={forSmooth}
          tip="MultiPipe’s NodeSize: the tubes’ radius at every node and point. 0.5 is its default." onChange={nodeSize => setRhino({ nodeSize })} />}
        {rp.sizes === 'gradient' && <>
          <Segmented<RhinoPipe['axis']> label="Along" value={rp.axis} onChange={axis => setRhino({ axis })} unavailable={forSmooth} options={[
            { value: 'x', label: 'X', tip: 'From the network’s left end to its right.' },
            { value: 'y', label: 'Y', tip: 'From the network’s front to its back.' },
            { value: 'z', label: 'Z', tip: 'From the network’s bottom to its top.' },
          ]} />
          <RangeField label="NodeSize from" value={rp.from} min={0.05} max={10} step={0.05} digits={2} suffix="mm" unavailable={forSmooth}
            tip="The NodeSize at the network’s start along the axis." onChange={from => setRhino({ from })} />
          <RangeField label="NodeSize to" value={rp.to} min={0.05} max={10} step={0.05} digits={2} suffix="mm" unavailable={forSmooth}
            tip="The NodeSize at the network’s end along the axis." onChange={to => setRhino({ to })} />
        </>}
        <RangeField label="EndOffset" value={rp.endOffset} min={0} max={3} step={0.05} digits={2} unavailable={forSmooth}
          tip="MultiPipe’s EndOffset: each tube’s first ring this many node radii past where it leaves its node; with too little room it moves in or goes. 0 joins the nodes’ mouths straight on. 1 is its default." onChange={endOffset => setRhino({ endOffset })} />
        <RangeField label="StrutSize" value={rp.strutSize} min={0.1} max={3} step={0.05} digits={2} suffix="×" unavailable={forSmooth}
          tip="MultiPipe’s StrutSize: the tubes between the nodes this many times their size; the nodes keep theirs. 1 is its default." onChange={strutSize => setRhino({ strutSize })} />
        <RangeField label="Segment" value={rp.segment} min={0} max={20} step={0.1} digits={1} suffix="mm" unavailable={forSmooth}
          tip="MultiPipe’s Segment: no gap between a tube’s rings longer than this, filled with evenly spaced rings. 0, its default, adds none." onChange={segment => setRhino({ segment })} />
        <RangeField label="KinkAngle" value={rp.kink} min={0} max={3.14} step={0.01} digits={2} suffix=" rad" unavailable={forSmooth}
          tip="MultiPipe’s KinkAngle, in radians: where a curve bends sharper than this, the point is a node; gentler bends carry a mitred ring. 0.6 (about 34°) is its default." onChange={kink => setRhino({ kink })} />
        <RangeField label="CubeFit" value={rp.cubeFit} min={0} max={1.5} step={0.05} digits={2} unavailable={forSmooth}
          tip="MultiPipe’s CubeFit: a node whose veins each leave through their own face of a cube, near enough square to each other, is built as that cube; more takes in veins further from square. 0, its default, builds none." onChange={cubeFit => setRhino({ cubeFit })} />
      </> : <>
      <RangeField label="Joint size" value={pipe.joint} min={0} max={1} step={0.05} digits={2} unavailable={forSmooth}
        tip="How soft the forks are, as MultiPipe’s EndOffset: how far out each branch’s first ring sits past where it leaves its tube. 0 is the tightest; 0.5, where it starts, a soft blend; 1 a long one." onChange={joint => setPipe({ joint })} />
      <SwitchField label="Round joints" checked={pipe.round} unavailable={forSmooth || (rhino && 'Rhino forks are built as MultiPipe builds them.')}
        tip="A branch at least half its trunk's width grows out of a whole face of the trunk: off, that face is short along the trunk, so the branch's tube starts a little flat; on, it is square, so the tube is round from the joint. It takes more of the trunk, so crowded branches cross a little more." onChange={round => setPipe({ round })} />
      <Segmented<'4' | '6'> label="Ring points" value={pipe.ring === 6 ? '6' : '4'} onChange={v => setPipe(v === '6' ? { ring: 6, forks: 'graft' } : { ring: 4 })} unavailable={forSmooth || (rhino && 'MultiPipe picks each tube’s ring points itself: 4 mostly, more out of busy forks.')} options={[
        { value: '4', label: '4', tip: 'Square rings of 4 points round each tube: the lightest net, and it holds up best where forks crowd. A plain tube is round within about 1.5 %.' },
        { value: '6', label: '6', tip: 'Hexagon rings of 6 points: tubes round within 0.2 %, and less flat where a branch leaves its trunk. The net has about 1.7× the faces, and every fork is grafted. Grown trees cross a little less; dense lattices and loops a little more.' },
      ]} />
      <RangeField label="Node smoothing" value={pipe.node} min={0} max={1} step={0.05} digits={2} unavailable={forSmooth || (pipe.ring === 6 && 'Shared forks need 4 ring points: with 6, every fork is grafted.') || (pipe.forks !== 'seam' && 'Set Forks to Shared first: it rounds shared forks.')}
        tip="How round a shared fork’s crotch is: 0 leaves it where its tubes meet; 1 fills it, like a fillet. Grafted forks aren’t changed." onChange={node => setPipe({ node: Math.round(node * 100) / 100 })} />
      <RangeField label="Segment" value={pipe.segment} min={0} max={20} step={0.1} digits={1} suffix="mm" unavailable={forSmooth}
        tip="MultiPipe’s Segment: how far apart the rings are along each tube, so how dense the SubD net is. Shorter follows the curves more closely, in a bigger file. 0 is Auto." onChange={segment => setPipe({ segment })} />
      {smooth && pipe.segment === 0 && <p className="hint">Auto: about one tube’s width apart.</p>}
      <RangeField label="Kink angle" value={pipe.kink} min={10} max={180} step={1} digits={0} suffix="°" unavailable={forSmooth}
        tip="MultiPipe’s Kink angle: a bend sharper than this turns at a sharp, mitred corner, rather than flowing round in a smooth curve. Bends past 135° always flow round. 180° is off." onChange={kink => setPipe({ kink: Math.round(kink) })} />
      {smooth && pipe.kink >= 180 && <p className="hint">Off: every bend flows round smoothly.</p>}
      </>}
      <Segmented<CapType> label={rhino ? 'Caps' : 'Cap type'} value={pipe.cap} onChange={cap => setPipe({ cap })} unavailable={forSmooth} options={[
        { value: 'round', label: 'Round', tip: 'Each open end closed in a round dome.' },
        { value: 'flat', label: 'Flat', tip: 'Each open end cut flat, with a crisp rim.' },
        { value: 'none', label: 'None', tip: 'Open ends left open, to join to other parts in CAD. A slicer needs them closed: the STL and 3MF are open there.' },
      ]} />
      {!rhino && <SwitchField label="Fit" checked={pipe.fit} unavailable={forSmooth || (rhino && 'Rhino forks keep MultiPipe’s rings where it puts them.')}
        tip="Fit the surface more tightly to the curves: the rings move so the smooth surface runs through each curve at every ring, rather than cutting inside its bends. The rings round a branch’s fork stay put." onChange={fit => setPipe({ fit })} />}
    </Section>
    <Section title="Solid tubes" tip="How the Solid tubes are made on their grid.">
      <RangeField label="Fillet size" value={fillet} min={0} max={1.5} step={0.05} digits={2} unavailable={forSolid}
        tip="Round the joints where veins meet, as a branch swells into a collar where it leaves its trunk: the fillet's size as a share of the thinner vein's radius. 0 is none; 0.6 suits most trees; more blends forks and the trunk's foot further. A trunk runs on through its forks, so only its branches get a collar." onChange={v => setFillet(Math.round(v * 100) / 100)} />
      <RangeField label="Surface smoothing" value={smoothing} min={0} max={10} step={1} digits={0} unavailable={forSolid}
        tip="Smoothing passes over the Solid skin, which nearly keep its volume: more takes out the grain on thin veins and big prints. 2 is the default; Tree mode uses 4." onChange={v => setSmoothing(Math.round(v))} />
      <SwitchField label="Even remesh" checked={even && !smooth} unavailable={forSolid}
        tip="Snap the Solid skin onto the tubes' true surface away from joints, then rebuild its triangles evenly on it (Remesh Studio's engine): no grid staircase on thin veins or along the flat base's rim, no creases where roots meet a trunk, and the rim stays sharp. About 3× the triangles, and a few seconds to tens of seconds more." onChange={setEven} />
    </Section>
  </>
}

export function ExportPanel({ s, onStl, on3mf, onMeshObj, onObj, onNet, onStep, onPng, onSave, onOpen, tubes, pipe, fit, setFit, fitTo, setFitTo, transparent, setTransparent, exporting, nothing, estimate, pinched, joined, setJoined, open }: {
  // Segments of interwoven tubes the Gap leaves no width.
  pinched: number
  s: Settings; onStl: () => void; on3mf: () => void; onMeshObj: () => void; onObj: () => void; onNet: () => void; onStep: () => void; onPng: (scale: number) => void; onSave: () => void; onOpen: () => void
  tubes: 'subd' | 'voxel'; pipe: Required<PipeOptions>
  fit: boolean; setFit: (on: boolean) => void; fitTo: number; setFitTo: (mm: number) => void
  transparent: boolean; setTransparent: (on: boolean) => void
  exporting: string | false; nothing: string | false; estimate: string; joined: boolean; setJoined: (on: boolean) => void; open: boolean
}) {
  const busy = exporting
  const thinnest = thinnestTube(s, pipe, tubes === 'subd')
  return <>
    <Section title="To print" tip="The surface (Surface tab) as closed tubes, ready for a slicer.">
      {s.mode === 'surface' && <Segmented label="Print" value={joined && !open ? 'joined' : 'alone'} onChange={v => setJoined(v === 'joined')} options={[
        { value: 'alone', label: 'Veins alone', tip: 'Just the veins, as one lattice where they join: a lamp shade or a vase of veins.' },
        { value: 'joined', label: 'With the model', unavailable: open && 'An open sheet has no thickness to join veins to. Print the veins alone, or close the model in your CAD app.', tip: 'The model and its raised veins together, as two parts of one object that your slicer joins as it slices.' },
      ]} />}
      <SwitchField label="Fit to height" checked={fit} tip="Scale the STL, 3MF, OBJ and STEP so the whole print stands this tall, as for your printer's build height: 180 mm for a Bambu A1 mini, 256 for an A1. The design itself keeps its size." onChange={setFit} />
      {fit && <NumberField label="Print height" value={fitTo} min={5} max={1000} step={1} digits={1} suffix="mm" tip="How tall the print stands, from the bed to its top." onChange={v => setFitTo(Math.min(1000, Math.max(5, v)))} />}
      <p className="hint">{estimate}</p>
      <div className="button-row three">
        <Button unavailable={busy || nothing} tip={tubes === 'subd' ? 'An STL of the closed tubes, in millimetres, for any slicer.' : 'A watertight STL of the tubes, in millimetres, for any slicer.'} onClick={onStl}><Icon name="export" />STL</Button>
        <Button unavailable={busy || nothing} tip={interweaving(s) ? 'A 3MF with each system as its own coloured part, for multi-colour printers.' : 'A 3MF of the tubes, in millimetres, with their colour.'} onClick={on3mf}><Icon name="export" />3MF</Button>
        <Button unavailable={busy || nothing} tip="The same closed triangle mesh as the STL, as an OBJ in millimetres, with each interwoven system as its own object: for slicers, Blender and other 3D apps." onClick={onMeshObj}><Icon name="export" />OBJ</Button>
      </div>
      {tubes === 'subd' && pipe.cap === 'none' && <p className="hint warning">Cap type None leaves the open ends open, so the STL, 3MF and OBJ are open there. Choose Round or Flat (Surface tab) to print them.</p>}
      {pinched > 0 && <p className="hint warning">{count(pinched)} vein {pinched === 1 ? 'segment has' : 'segments have'} no width left: the systems grew closer than the Gap of {mm(s.gap, 2)}. Lower the Gap (Grow tab), or Reset and grow again with it.</p>}
      {thinnest < FDM_MIN && <p className="hint">The thinnest tubes are {mm(thinnest, 2)} wide: fine on a resin printer; a filament printer needs about {FDM_MIN} mm (Surface tab).</p>}
    </Section>
    <Section title="For other apps" tip="NURBS solids for CAD, the SubD net, centre lines and pictures, for Fusion, Rhino, Blender, Houdini and illustration.">
      <Button className="wide" unavailable={busy || nothing} tip="The smooth tubes as NURBS solids in a STEP file, in millimetres, for CAD: Fusion, Rhino, SolidWorks, Onshape and FreeCAD. Each quad of the SubD net becomes one smooth patch, and the patches meet exactly. Solids that overlap can be joined in your CAD app; a network whose own tubes pass through each other may not join." onClick={onStep}><Icon name="export" />STEP NURBS</Button>
      <Button className="wide" unavailable={busy || nothing} tip="The smooth tubes’ SubD net as an OBJ, all quads: in Rhino run ToSubD, in Blender add a Subdivision Surface modifier, in Fusion convert the quad mesh to T-Splines." onClick={onNet}><Icon name="export" />OBJ SubD net</Button>
      <Button className="wide" unavailable={nothing} tip="An OBJ of the veins’ centre lines, each group named for its system and width, for Blender, Rhino and Houdini. With Forks: Rhino and Curves: Spline, the splined curves MultiPipe is given: Rhino’s MultiPipe builds the same tubes from them." onClick={onObj}><Icon name="export" />OBJ centre lines</Button>
      <div className="button-row three">
        {[1, 2, 4].map(scale => <Button key={scale} tip={`A PNG picture of the view at ${scale}× the screen’s size.`} onClick={() => onPng(scale)}>PNG {scale}×</Button>)}
      </div>
      <SwitchField label="Transparent background" checked={transparent} tip="Save pictures with no background, to place over other artwork." onChange={setTransparent} />
    </Section>
    <Section title="Project" tip="Save the whole design, veins and all, to carry on later.">
      <div className="button-row">
        <Button shortcut="⌘S" tip="Save the design as a project file, to open and carry on later." onClick={onSave}><Icon name="save" />Save</Button>
        <Button shortcut="⌘O" tip="Open a project file you saved." onClick={onOpen}><Icon name="open" />Open</Button>
      </div>
    </Section>
  </>
}
