// Vessel Studio 3D: grow vessels, roots and trees in 3D by space colonization, inside a model or across its surface,
// and export them as watertight tubes to print, centre lines for 3D apps, or pictures.
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { Dock, Inspector, ViewBar, type ViewKey } from './components/Bars'
import { ConfirmDialog, HelpDialog, QuickStart, type Pending } from './components/Help'
import { ExportPanel, GrowPanel, LookPanel, ModelPanel, SurfacePanel } from './components/Panels'
import { TabPanel, Tabs } from './components/Tabs'
import { TooltipLayer } from './components/Tooltip'
import { Viewport, type Compare, type CurveLook, type Pick, type Stage, type SurfacePart, type ViewHandle } from './components/Viewport'
import { builtInModel, defaultRequests, longestSide, modelDoc, rootRequests, scaleMesh, type Design } from './lib/design'
import { centreLines, meshObj, stlFile, subdNetObj, threeMf } from './lib/exports'
import { about, bytes, count } from './lib/format'
import { openEdges, type MeshData } from './lib/mesh'
import { floorOf, pinched } from './lib/print'
import { curvesFingerprint, previewBuilds, type PreviewBuild } from './lib/preview'
import { SPEED, learn, planOf, progressOf, skinTriangles, timeLeft, tubeArea, type Plan } from './lib/eta'
import { PIPE, PRINTS, fitHeight, type Print } from './lib/skin'
import { rhinoCurves, type PipeOptions } from './lib/subd'
import { hubRing, rootSpec, rootsFor, withRoots } from './lib/tree'
import { MODELS, type ModelId } from './lib/models'
import { EXTENSION, parseProject, ProjectError, projectJson } from './lib/project'
import { saveFile } from './lib/saveFile'
import { CANCELLED, jobRunner, NOT_LOADED } from './lib/jobs'
import { curveKey, curveSettings, inTreeMode, leaveTree, treeSpec, treeValues, applyPreset, DEFAULTS, defaultRootRule, DETAIL_PER_TIP, SUBD_LEVELS, SUBD_MAX_TRIANGLES, subdLevels, interweaving, joining, PRESETS, SYSTEM_NAMES, type Detail, type PresetName, type Settings } from './lib/settings'
import { parseStl, StlError } from './lib/stl'
import { BLEND_MAX_SAMPLES, MAX_SAMPLES, countSamples, tubeVoxel } from './lib/tubes'
import { cleanedView, entryPoints, LINK, pinnedPoints, shapedView, veinView } from './lib/view'
import type { CurveCheck } from './lib/check'
import { NO_ROOTS, doneText } from './lib/done'
import { takesSpace, typingIn } from './lib/keys'
import { useBack } from './useBack'
import type PulseBarType from './wild/PulseBar'
import { useMedia } from './useMedia'
import { useVeins, type Status } from './useVeins'
import type { NetJob, SkinJob, SkinProgress, SkinResult, StepJob } from './worker/export.worker'
import type { CheckJob, CheckReply } from './worker/check'
import { version } from '../package.json'

// Written into project files; it comes from package.json, so it moves with every release.
const VERSION = version
const QUICK_START_KEY = 'vessel-studio-3d:quick-start-seen'

const storage = {
  get: (key: string) => { try { return window.localStorage.getItem(key) } catch { return null } },
  set: (key: string, value: string) => { try { window.localStorage.setItem(key, value) } catch { /* private mode */ } },
}

function firstDesign(): { design: Design; saved: boolean } {
  const model = builtInModel('bean')
  const settings: Settings = { ...DEFAULTS, model: 'bean' }
  const base = { settings, model, roots: [], attractors: null, placedFor: '', growth: null }
  return { design: { ...base, roots: defaultRequests(base) }, saved: true }
}

// The system a skin's part holds, by its name (skinParts): the first, unless there are several.
const systemOfPart = (name: string) => Math.max(0, SYSTEM_NAMES.findIndex(n => name === `System ${n}`))

const modelLabel = (id: ModelId | 'imported') => MODELS.find(m => m.id === id)?.label ?? 'Your model'

// The Detail choices by how many times Smooth tubes are subdivided.
const LEVEL_NAMES: Record<number, string> = { 1: 'Draft', 2: 'Normal', 3: 'Fine' }

export function App() {
  const [status, setStatus] = useState<Status>(null)
  const model = useVeins(firstDesign, setStatus)
  const { design, stats, net } = model
  // The experiment Grow with your pulse (Grow tab), open: its bar, whose code loads when it's first opened. Between two
  // beats the veins are still growing, so they're neither tidied nor measured until it ends.
  const [PulseBar, setPulseBar] = useState<ComponentType<Parameters<typeof PulseBarType>[0]> | null>(null)
  const [pulsing, setPulsing] = useState(false)
  const growing = useRef(false)
  useEffect(() => { growing.current = model.running }, [model.running])
  const running = model.running || (pulsing && stats.step > 0 && !stats.done)
  const s = design.settings
  const [tab, setTab] = useState<'model' | 'grow' | 'surface' | 'look' | 'export'>('model')
  const [showHelp, setShowHelp] = useState(false)
  const [showQuickStart, setShowQuickStart] = useState(() => storage.get(QUICK_START_KEY) !== '1')
  const [pending, setPending] = useState<Pending | null>(null)
  const [rooting, setRooting] = useState(false)
  // Inside: whether a click puts a root where it lands on the skin, or in the middle of the model under it.
  const [rootPlace, setRootPlace] = useState<'skin' | 'middle'>('skin')
  // On the surface: print the veins alone, or joined to the model as raised veins.
  const [joined, setJoined] = useState(false)
  const [chosenSystem, setSystem] = useState(0)
  // The system the next root starts: the chosen one, while there are that many.
  const system = chosenSystem < s.systems ? chosenSystem : 0
  const [detail, setDetail] = useState<Detail>('normal')
  // Smooth or Solid tubes; for Solid ones the fillet size (a share of the thinner vein's radius, 0 for none), smoothing
  // passes and Even remesh (the triangles rebuilt evenly by Remesh Studio's engine); and Flat base, which cuts the tubes
  // flat at the lowest vein, so they sit flat on the bed. Tree mode has a set of its own.
  const [prints, setPrints] = useState(PRINTS)
  const tree = inTreeMode(s), printFor = tree ? 'tree' as const : 'other' as const
  const { tubes, fillet, smoothing, even, flat } = prints[printFor]
  const setPrint = (patch: Partial<Print>) => setPrints(p => ({ ...p, [printFor]: { ...p[printFor], ...patch } }))
  // Smooth tubes: MultiPipe's settings (lib/subd): Joint size, Segment, Kink angle, Cap type and Fit.
  const [pipe, setPipeAll] = useState<Required<PipeOptions>>(PIPE)
  const setPipe = useCallback((patch: Partial<PipeOptions>) => setPipeAll(p => ({ ...p, ...patch })), [])
  // The two stages: the curve network on its own, then the surface built round it, in the view (5); and over the
  // surface, the curves shown, dimmed or hidden.
  const [stage, setStage] = useState<Stage>('curves')
  const [curves, setCurves] = useState<CurveLook>('dim')
  // Stage 1: the shaped curves, the curves as they grew under them, or the curves as they grew alone (6).
  const [compare, setCompare] = useState<Compare>('shaped')
  const [previewMesh, setPreviewMesh] = useState<{ parts: SurfacePart[]; key: string } | null>(null)
  // Scale the print to stand this tall, as for a printer's build height.
  const [fit, setFit] = useState(false)
  const [fitTo, setFitTo] = useState(180)
  const [transparent, setTransparent] = useState(false)
  const [exporting, setExporting] = useState<string | false>(false)
  const handle = useRef<ViewHandle | null>(null)
  const stlInput = useRef<HTMLInputElement>(null)
  const projectInput = useRef<HTMLInputElement>(null)
  // With the panels below the model, the quick start goes below it too, so it covers no buttons and no model.
  const stacked = useMedia('(max-width: 899px)')
  // Back closes an open dialog rather than leaving the page.
  useBack(showHelp || pending !== null, () => { setShowHelp(false); setPending(null) })

  const change = useCallback((patch: Partial<Settings>, key: string | null = null) => { void model.change(patch, key) }, [model])
  const size = useMemo(() => longestSide(design.model.mesh), [design.model.mesh])
  const open = useMemo(() => openEdges(design.model.mesh.indices).length > 0, [design.model.mesh])
  const modelName = design.model.source.kind === 'file' ? design.model.source.name : modelLabel(design.model.source.id)
  const attractorCount = model.attractors ? model.attractors.p.length / 3 : 0

  // What the exports hold: the veins as the view draws them once settled, with Tree mode's roots joined on.
  // join: how the roots meet the trunk. Solid tubes climb it in a fluted flare; Smooth tubes, and the SubD net and STEP
  // made from them, grow the roots from four buttresses that meet in the middle of the trunk's foot (lib/tree ROOT_HUB),
  // one network with the crown, as SubD pipes can't join tubes that run alongside each other without crossing. The roots
  // take their widths from Sizes (Surface tab), as the crown does.
  // The curves come from every setting but those that only draw them (colours, the model's look) or set how fast
  // growth plays (Speed): changing one of those leaves the curves, and their check, as they are, rather than working
  // Clean up, Resample and Bevel out again, a second or more on a big network.
  const curvesKey = curveKey(s)
  const cs = useMemo(() => curveSettings(curvesKey), [curvesKey])
  const printView = useCallback((now: typeof net, opts: { separate?: boolean; settled?: boolean; join?: 'climb' | 'bed' } = {}) => {
    const v = veinView(now, cs, opts), join = opts.join ?? (tubes === 'subd' ? 'bed' : 'climb')
    const roots = opts.settled === false || !now.points || !inTreeMode(cs) || !cs.roots ? null
      : rootsFor(rootSpec(cs, join === 'bed' ? hubRing(v, now, cs.rootSpread) : undefined))
    const whole = roots ? withRoots(v, now, roots, cs.crownHeight / 160, { low: cs.rootClimbLow, high: cs.rootClimbHigh, collar: cs.collar, mode: join }) : v
    return shapedView(cleanedView(whole, now, cs, opts.settled !== false), now, cs, opts.settled !== false)
  }, [cs, tubes])
  // What the view draws and the exports hold. Narrowing where systems pass close waits until growth pauses.
  const view = useMemo(() => printView(net, { separate: !running, settled: !running }), [net, running, printView])
  // Smooth tubes end flat at the roots' entry points, flush with the model's skin, rather than bulging out of it.
  const tubePipe = useMemo(() => ({ ...pipe, ends: entryPoints(net) }), [pipe, net])
  // Comparing needs curves that something moved.
  const compareOff: string | false = view.original ? false : running ? 'The curves are smoothed and shaped once growth pauses.'
    : 'The curves are as they grew: turn on Smooth centre lines, Resample or Bevel corners (Grow tab) to compare.'
  const shownCompare: Compare = compareOff ? 'shaped' : compare
  // The curve check (lib/check), on the curves the surface is built from, once growth pauses: 0.3 s after they last
  // changed, in a worker of its own, as it takes up to a second or two on the biggest networks. A check nobody wants
  // any more, as the curves changed again, is stopped. Its problems can be marked in the view.
  const [curveCheck, setCurveCheck] = useState<{ view: typeof view; result: CurveCheck } | null>(null)
  const [showIssues, setShowIssues] = useState(false)
  const checkJobs = useRef<ReturnType<typeof jobRunner<CheckReply>> | null>(null)
  const checkIds = useRef(0)
  useEffect(() => {
    if (running || !view.count) return
    let wanted = true
    const timer = window.setTimeout(() => {
      const runner = checkJobs.current ??= jobRunner<CheckReply>(() => new Worker(new URL('./worker/check.worker.ts', import.meta.url), { type: 'module' }))
      runner.cancel()
      const input = { segs: view.segs, system: view.system, count: view.count, grown: view.grown, roots: view.roots ? view.roots.length / 8 : 0 }
      const job: CheckJob = { id: ++checkIds.current, input, pinned: pinnedPoints(view, net), before: view.unshaped }
      runner(job).then(reply => {
        if (!wanted) return
        if (reply.ok) setCurveCheck({ view, result: reply.result })
        else setStatus({ text: `The curves couldn’t be checked: ${reply.message}`, warning: true })
      }, (error: Error) => { if (wanted && error.message !== CANCELLED) setStatus({ text: `The curves couldn’t be checked: ${error.message}`, warning: true }) })
    }, 300)
    return () => { wanted = false; window.clearTimeout(timer) }
  }, [view, running, net, setStatus])
  const shownCheck = !running && curveCheck?.view === view ? curveCheck.result : null
  // Printed with the model, the veins sit on it and the model's own base stands on the bed.
  const withModel = s.mode === 'surface' && joined && !open
  const flatOff: string | false = withModel ? 'Printed with the model, the model’s own base stands on the bed, and the veins sit above it.' : false
  const floor = useMemo(() => (flat && !flatOff ? floorOf(view.segs) : null), [flat, flatOff, view])
  // A handle for checking the app from the browser console while developing; the production build leaves it out.
  useEffect(() => { if (import.meta.env.DEV) (window as unknown as { vs3d: unknown }).vs3d = { net, view, design, stats } }, [net, view, design, stats])


  // Roots, and how many each system has.
  const { roots, rootsBy } = useMemo(() => {
    let n = 0
    const by = [0, 0, 0]
    for (let v = 0; v < net.points; v++) if (!net.fixed[v] && (net.parent[v] < 0 || net.fixed[net.parent[v]])) { n++; by[Math.min(2, net.sys[v])]++ }
    return { roots: n, rootsBy: by }
  }, [net])
  // A system with no root grows nothing: Join needs both trees, and each interwoven system its own root.
  const missing = s.systems > 1 ? SYSTEM_NAMES.slice(0, s.systems).filter((_, t) => rootsBy[t] === 0) : []
  const missingText = missing.length && roots ? `System ${missing.join(' and ')} has no root yet, so it won’t grow${joining(s) ? ' and the trees can’t join' : ''}: pick ${missing[0]} in the bar above the model and click the model.` : ''

  const setModel = useCallback((doc: Design['model'], id: ModelId | 'imported') => {
    void model.change({ model: id, ...(id === 'crown' ? {} : leaveTree(s)) }, null, { model: doc })
    setStatus({ text: `Using ${id === 'imported' ? doc.source.kind === 'file' ? doc.source.name : 'your model' : modelLabel(id)}.` })
  }, [model, s])

  const pickModel = (id: ModelId) => setModel(builtInModel(id), id)

  // Tree mode: the crown made from its measurements, the contest's growth values for its size, and its own print setup
  // (PRINTS.tree): Solid tubes with fillets, on a flat base.
  const setMode = (mode: 'inside' | 'surface' | 'tree') => {
    if (mode === 'tree') {
      if (tree) return
      const next = treeValues(s)
      void model.change(next, null, { model: builtInModel('crown', treeSpec(next)) })
      setStatus({ text: 'Tree mode: shape the crown and the roots on the Model tab, then press Grow. It grows with Min rise 45°, to print with no supports.' })
      return
    }
    const look = mode === 'inside' ? 'glass' as const : 'solid' as const
    if (tree) { const id = mode === 'inside' ? 'bean' : 'heart'; void model.change({ mode, model: id, modelLook: look, ...leaveTree(s) }, null, { model: builtInModel(id) }); return }
    change({ mode, modelLook: look })
  }
  const shapeTree = (patch: Partial<Settings>) => {
    const next = { ...s, ...patch }
    const crown = (['treeShape', 'crownHeight', 'crownWidth', 'crownBase', 'trunkHeight', 'trunkWidth'] as const).some(k => k in patch && patch[k] !== s[k])
    if (crown) void model.change(patch, null, { model: builtInModel('crown', treeSpec(next)) })
    else change(patch)
  }

  const resize = (mm: number) => {
    const target = Math.min(2000, Math.max(10, mm))
    if (Math.abs(target - size) < 0.05) return
    const doc = modelDoc(design.model.source, scaleMesh(design.model.mesh, target))
    void model.change({}, null, { model: doc })
    setStatus({ text: `The model is now ${target.toFixed(1)} mm on its longest side. Lengths such as Segment stay as they are: choose a preset again to fit them to the new size.` })
  }

  // A chosen file can take a while to come, from a cloud folder that fetches it first, so the status says it is on its
  // way. Null when another was chosen since: the last one chosen is the one opened, whichever comes first.
  const reading = useRef(0)
  const read = async <T,>(file: File, get: () => Promise<T>): Promise<T | null> => {
    const id = ++reading.current
    setStatus({ text: `Opening ${file.name}…` })
    try {
      const data = await get()
      return id === reading.current ? data : null
    } catch (error) {
      if (id === reading.current) throw error
      return null
    }
  }
  const readStl = async (file: File) => {
    try {
      const data = await read(file, () => file.arrayBuffer())
      if (!data) return
      const mesh: MeshData = parseStl(data)
      const doc = modelDoc({ kind: 'file', name: file.name }, mesh)
      const side = longestSide(mesh)
      setModel(doc, 'imported')
      const closed = openEdges(mesh.indices).length === 0
      setStatus({ text: `Opened ${file.name}: ${count(mesh.indices.length / 3)} triangles, ${side.toFixed(1)} mm on its longest side, ${closed ? 'closed' : 'open'}.${!closed && s.mode === 'inside' ? ' Its openings are closed with flat caps to find its inside.' : ''}${side < 20 || side > 1000 ? ' Check its size: STL files carry no units, and this one is read as millimetres.' : ''}` })
    } catch (error) {
      setStatus({ text: error instanceof StlError ? error.message : `That file couldn’t be read as an STL: ${error instanceof Error ? error.message : String(error)}`, warning: true })
    }
  }

  const preset = (name: PresetName) => {
    const p = PRESETS.find(x => x.id === name)!
    const keepOwn = s.model === 'imported'
    const doc = !keepOwn && p.model && p.model !== s.model ? builtInModel(p.model) : null
    const mesh = doc ? doc.mesh : design.model.mesh
    const next = applyPreset(s, name, longestSide(mesh))
    const patch: Partial<Settings> = { ...next, model: doc ? p.model! : s.model }
    void model.change(patch, null, { model: doc ?? design.model }).then(recorded => {
      // A preset's roots go on its own spots, one for each system. On a model you opened, its spots mean nothing, so
      // the roots go where the model suits best, except along a rim (or round the top), which any model has. They're
      // the preset's own step, so one Undo takes the preset back, grown veins and all.
      const mode = patch.mode ?? s.mode, systems = patch.systems ?? s.systems
      const rule = p.roots ?? defaultRootRule(keepOwn ? 'imported' : (p.model ?? s.model), mode)
      void model.setRoots(keepOwn && rule !== 'rim'
        ? Array.from({ length: systems }, (_, t) => ({ kind: 'auto' as const, system: t, systems }))
        : rootRequests(mesh, rule, mode, systems), undefined, { sameStep: recorded })
    })
    setStatus({ text: `${p.label}: ${p.tip} Press Grow.` })
  }

  const onPick = (pick: Pick) => {
    if (!rooting) return
    const t = Math.min(system, s.systems - 1)
    // Inside, a root can enter at the click or start in the middle of the model under it (or Shift-click).
    const middle = s.mode === 'inside' && (rootPlace === 'middle') !== pick.shift && pick.middle
    model.addRoot(middle ? { kind: 'inside', point: middle, system: t } : { kind: 'skin', point: pick.point, normal: pick.normal, system: t })
    const where = middle ? 'Added a root in the middle of the model, under the click.' : s.mode === 'inside' ? 'Added a root: the vessel enters the model there.' : 'Added a root.'
    setStatus({ text: `${where}${s.systems > 1 ? ` It starts system ${SYSTEM_NAMES[t]}.` : ''}${stats.step > 0 ? ' It grows a vein of its own. Undo removes it.' : ''}` })
  }

  // Files.
  const saveProject = async () => {
    const result = await saveFile(`vessel-studio-3d-${modelName.replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-').toLowerCase()}${EXTENSION}`, projectJson(model.current(), VERSION), 'application/json', 'Vessel Studio 3D project')
    if (result === 'saved' || result === 'downloaded') { model.markSaved(); setStatus({ text: result === 'saved' ? 'Project saved.' : 'Project downloaded.' }) }
    else if (result === 'failed') setStatus({ text: 'The project couldn’t be saved. Try again, or try another browser.', warning: true })
  }
  const openProject = () => {
    const go = () => projectInput.current?.click()
    if (model.unsaved && stats.step > 0) setPending({ title: 'Open a project?', body: 'The veins you have grown aren’t saved. Opening a project replaces them; Undo can bring them back during this session.', confirm: 'Open', run: go })
    else go()
  }
  const readProject = async (file: File) => {
    try {
      const text = await read(file, () => file.text())
      if (text === null) return
      const d = parseProject(text)
      await model.replace(d)
      model.markSaved()
      setStatus({ text: `Opened ${file.name}.` })
    } catch (error) {
      setStatus({ text: error instanceof ProjectError ? error.message : `That file couldn’t be opened: ${error instanceof Error ? error.message : String(error)}`, warning: true })
    }
  }

  const baseName = `vessel-studio-3d-${modelName.replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-').toLowerCase()}`
  const nothing: string | false = !s.showVeins ? 'The veins are hidden: show them (1) to export them.' : view.count === 0 ? 'Nothing has grown yet. Press Grow first.' : false

  // The skin's parts: each interwoven system on its own, or everything together.
  const skinParts = (view: ReturnType<typeof veinView>) => {
    const colors = [s.colorA, s.colorB, s.colorC]
    const systems = interweaving(s) ? s.systems : 1
    const parts: { name: string; color: string; segs: Float64Array }[] = []
    for (let t = 0; t < systems; t++) {
      const picked: number[] = []
      for (let i = 0; i < view.count; i++) if (systems === 1 || view.system[i] === t || (view.system[i] === LINK && t === 0)) picked.push(i)
      const segs = new Float64Array(picked.length * 8)
      picked.forEach((i, k) => segs.set(view.segs.subarray(i * 8, i * 8 + 8), k * 8))
      if (segs.length) parts.push({ name: systems > 1 ? `System ${SYSTEM_NAMES[t]}` : 'Vessels', color: colors[t], segs })
    }
    return parts
  }
  // The export worker, made when first needed; each reply goes to the job that asked for it.
  const exportJobs = useRef<ReturnType<typeof jobRunner<SkinResult, SkinProgress>> | null>(null)
  const jobs = useRef(0)
  // The surface in the view counts its own builds, so an export started while one builds doesn't make it look stale.
  const previewIds = useRef(0)
  // Set before anything is awaited, so a second click while the first export starts can't start another.
  const busy = useRef(false)
  // The surface in the view has a worker of its own, so a change can stop a slow build nobody wants any more without
  // stopping an export.
  const previewJobs = useRef<ReturnType<typeof jobRunner<SkinResult, SkinProgress>> | null>(null)
  const runnerOf = (runner: typeof exportJobs) => runner.current ??= jobRunner<SkinResult, SkinProgress>(() => new Worker(new URL('./worker/export.worker.ts', import.meta.url), { type: 'module' }))
  const runJob = async (job: SkinJob | NetJob | StepJob, runner = exportJobs, onProgress?: (message: SkinProgress) => void): Promise<Extract<SkinResult, { ok: true }>> => {
    const reply = await runnerOf(runner)(job, job.parts.map(p => p.segs.buffer), onProgress)
    if (!reply.ok) throw new Error(reply.message)
    return reply
  }
  // The progress bar over the view, for a Solid build that should take more than a second and a half: its plan from
  // the grid samples and the skin's triangles, at this computer's speeds, learnt from every build. The worker says when
  // the remesh starts and how many triangles it has, and the plan's remesh is made again from that.
  const [building, setBuilding] = useState<{ owner: 'view' | 'export'; t0: number; plan: Plan; remeshFrom: number | null } | null>(null)
  const [now, setNow] = useState(0)
  const speed = useRef(SPEED)
  const track = (owner: 'view' | 'export', segs: Float64Array, b: PreviewBuild) => {
    if (tubes !== 'voxel') return { onProgress: undefined, finish: () => {} }
    const { voxel } = tubeVoxel(segs, b.perTip, fillet > 0 ? BLEND_MAX_SAMPLES : MAX_SAMPLES, fillet, floor)
    const samples = countSamples(segs, voxel, fillet, floor), plan = planOf(samples, skinTriangles(tubeArea(segs), voxel), b.even, speed.current)
    const t0 = performance.now(), shown = Number.isFinite(plan.skin + plan.remesh) && plan.skin + plan.remesh > 1500
    if (shown) { setNow(t0); setBuilding({ owner, t0, plan, remeshFrom: null }) }
    let skinMs: number | null = null, triangles = 0
    return {
      onProgress: (m: SkinProgress) => {
        skinMs = m.ms; triangles = m.triangles
        speed.current = learn(speed.current, 'skin', samples, m.ms)
        const remesh = m.triangles * speed.current.remesh
        if (shown) setBuilding(p => p?.t0 === t0 ? { ...p, remeshFrom: m.ms, plan: { ...p.plan, remesh } } : p)
      },
      // ms: how long the worker took, or nothing when the build failed or was stopped.
      finish: (ms?: number) => {
        if (ms !== undefined) speed.current = skinMs === null ? learn(speed.current, 'skin', samples, ms) : learn(speed.current, 'remesh', triangles, ms - skinMs)
        setBuilding(p => p?.t0 === t0 ? null : p)
      },
    }
  }
  useEffect(() => {
    if (!building) return
    const timer = window.setInterval(() => setNow(performance.now()), 250)
    return () => window.clearInterval(timer)
  }, [building])
  const buildSkin = async (view: ReturnType<typeof veinView>) => {
    const t = track('export', view.segs, { perTip: DETAIL_PER_TIP[detail], levels: SUBD_LEVELS[detail], even })
    try {
      const done = await runJob({ id: ++jobs.current, kind: 'skin', style: tubes, parts: skinParts(view), perTip: DETAIL_PER_TIP[detail], levels: SUBD_LEVELS[detail], floor: flat && !flatOff ? floorOf(view.segs) : null, blend: tubes === 'voxel' ? fillet : 0, smooth: smoothing, even, pipe: tubes === 'subd' ? tubePipe : {} }, exportJobs, t.onProgress)
      if (done.kind !== 'skin') throw new Error('The export worker sent the wrong result.')
      t.finish(done.ms)
      return done
    } catch (error) { t.finish(); throw error }
  }
  const exportSkin = async (kind: 'stl' | '3mf' | 'obj') => {
    if (nothing || busy.current) return
    busy.current = true
    setExporting('Building the tube skin…')
    try {
      await model.halt()
      setStatus({ text: tubes === 'subd' ? 'Building the smooth SubD tubes…' : 'Building the watertight tube skin… This can take a few seconds for many veins.' })
      // The veins as they are now growth has stopped, with every width settled: the view drawn while growing can be a
      // few steps behind, and interwoven systems are only narrowed apart once growth pauses.
      const skin = await buildSkin(printView(model.mirror.view(), { separate: true }))
      const problems = skin.parts.reduce((n, p) => n + p.problems, 0)
      // Joined: the model goes in as well, as another part of the same object; the slicer joins them into one solid.
      const parts = withModel ? [...skin.parts, { name: 'Model', color: s.modelColor, positions: design.model.mesh.positions, indices: design.model.mesh.indices, problems: 0 }] : skin.parts
      const tris = parts.reduce((n, p) => n + p.indices.length / 3, 0)
      // Fit to height: copies, so the model's own mesh is never scaled.
      const scaled = fit ? parts.map(p => ({ ...p, positions: Float32Array.from(p.positions) })) : parts
      const factor = fit ? fitHeight(scaled, fitTo) : 1
      parts.splice(0, parts.length, ...scaled)
      const data = kind === 'stl' ? stlFile(parts, 'Vessel Studio 3D') : kind === 'obj' ? meshObj(parts) : await threeMf(parts, baseName, withModel)
      const size = data instanceof Blob ? data.size : data.byteLength
      const result = await saveFile(`${baseName}.${kind}`, data, kind === 'stl' ? 'model/stl' : kind === 'obj' ? 'model/obj' : 'model/3mf', kind === 'stl' ? 'STL model' : kind === 'obj' ? 'OBJ mesh' : '3MF model')
      if (result === 'saved' || result === 'downloaded') setStatus({
        text: `${kind.toUpperCase()} ${result}: ${count(tris)} triangles, ${bytes(size)}, ${problems ? `${count(problems)} open edges${skin.style === 'subd' && pipe.cap === 'none' ? ', as Cap type None leaves the ends open' : ''}` : skin.style === 'subd' ? 'smooth SubD tubes, closed' : 'watertight'}, made in ${(skin.ms / 1000).toFixed(1)} s.${fit ? ` Scaled ×${factor.toFixed(3)} to stand ${fitTo} mm tall.` : ''}${skin.style === 'voxel' && even ? ' Triangles rebuilt evenly.' : ''}${skin.style === 'voxel' && fillet > 0 ? ` Joints filleted at ${fillet} of the thinner vein's radius.` : ''}${flat && !flatOff ? ' Cut flat at the lowest vein, to sit on the bed.' : ''}${withModel ? ' The veins and the model are two parts of one object, which your slicer joins as it slices.' : ''}${skin.tipLimited ? ' The finest tips are rounder than this Detail asks for, as the grid reached its size limit: wider tips come out smoother.' : ''}${skin.style === 'subd' && skin.levels < SUBD_LEVELS[detail] ? ` Made at ${LEVEL_NAMES[skin.levels]} detail, not ${LEVEL_NAMES[SUBD_LEVELS[detail]]}, to stay under ${count(SUBD_MAX_TRIANGLES)} triangles.` : ''}`,
        warning: problems > 0 && !(skin.style === 'subd' && pipe.cap === 'none'),
      })
      else if (result === 'failed') setStatus({ text: 'The file couldn’t be saved. Try again.', warning: true })
    } catch (error) {
      setStatus({ text: `The tube skin couldn’t be made: ${error instanceof Error ? error.message : String(error)}`, warning: true })
    } finally { busy.current = false; setExporting(false) }
  }
  const exportObj = async () => {
    if (nothing) return
    await model.halt()
    const now = model.mirror.view()
    // With Forks: Rhino and Curves: Spline, the curves MultiPipe gets, splined system by system, so Rhino's MultiPipe
    // builds the same tubes from them.
    const print = printView(now, { separate: true }), splined = tubes === 'subd' && pipe.forks === 'rhino' && pipe.rhino.curves === 'spline'
    let lines: Parameters<typeof centreLines>[0] = print
    if (splined) {
      const parts = skinParts(print).map((part, t) => ({ t, segs: rhinoCurves(part.segs, pipe.rhino) }))
      const n = parts.reduce((k, p) => k + p.segs.length / 8, 0), segs = new Float64Array(n * 8), system = new Uint8Array(n)
      let k = 0
      for (const p of parts) { segs.set(p.segs, k * 8); system.fill(interweaving(s) ? p.t : 0, k, k + p.segs.length / 8); k += p.segs.length / 8 }
      lines = { segs, system, count: n, grown: n }
    }
    const text = centreLines(lines, SYSTEM_NAMES)
    const result = await saveFile(`${baseName}-centre-lines.obj`, text, 'model/obj', 'OBJ centre lines')
    if (result === 'saved' || result === 'downloaded') setStatus({ text: `OBJ ${result}: ${count((text.match(/^v /gm) ?? []).length)} points and ${count((text.match(/^l /gm) ?? []).length)} lines, grouped by system and width${splined ? ', splined as Forks: Rhino gives them to MultiPipe' : ''}.` })
  }
  const exportNet = async () => {
    if (nothing || busy.current) return
    busy.current = true
    setExporting('Building the SubD net…')
    try {
      await model.halt()
      const done = await runJob({ id: ++jobs.current, kind: 'net', parts: skinParts(printView(model.mirror.view(), { separate: true, join: 'bed' })), pipe: tubePipe })
      if (done.kind !== 'net') throw new Error('The export worker sent the wrong result.')
      const text = subdNetObj(done.nets)
      const quads = done.nets.reduce((n, p) => n + p.quads.length / 4, 0)
      const result = await saveFile(`${baseName}-subd-net.obj`, text, 'model/obj', 'OBJ SubD net')
      if (result === 'saved' || result === 'downloaded') setStatus({ text: `OBJ SubD net ${result}: ${count(quads)} quads, ${bytes(text.length)}. In Rhino, run ToSubD on it; in Blender, add a Subdivision Surface modifier.` })
      else if (result === 'failed') setStatus({ text: 'The file couldn’t be saved. Try again.', warning: true })
    } catch (error) {
      setStatus({ text: `The SubD net couldn’t be made: ${error instanceof Error ? error.message : String(error)}`, warning: true })
    } finally { busy.current = false; setExporting(false) }
  }
  // The Smooth tubes as NURBS for CAD apps: one bicubic patch a quad of their SubD net, each closed piece a solid.
  const exportStep = async () => {
    if (nothing || busy.current) return
    busy.current = true
    setExporting('Building the NURBS tubes…')
    try {
      await model.halt()
      const stepView = printView(model.mirror.view(), { separate: true, join: 'bed' })
      const done = await runJob({ id: ++jobs.current, kind: 'step', parts: skinParts(stepView), levels: SUBD_LEVELS[detail], fitTo: fit ? fitTo : null, floor: flat && !flatOff ? floorOf(stepView.segs) : null, product: baseName, pipe: tubePipe })
      if (done.kind !== 'step') throw new Error('The export worker sent the wrong result.')
      const result = await saveFile(`${baseName}.step`, new Blob(done.chunks, { type: 'model/step' }), 'model/step', 'STEP model')
      const { faces, solids, surfaces } = done.stats
      // Closed pieces are solids; with Cap type None, a piece with an end is an open surface.
      const pieces = [solids || !surfaces ? `${solids} closed solid${solids === 1 ? '' : 's'}` : '', surfaces ? `${surfaces} open surface${surfaces === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ')
      if (result === 'saved' || result === 'downloaded') setStatus({
        text: `STEP ${result}: ${count(faces)} NURBS faces in ${pieces}, ${bytes(done.length)}, made in ${(done.ms / 1000).toFixed(1)} s.${solids > 1 ? ' Where they overlap, join them in your CAD app (Fusion: Combine; Rhino: BooleanUnion).' : ''}${surfaces ? ' Cap type None leaves the ends open, as in the STL.' : ''}${fit ? ` Scaled ×${done.factor.toFixed(3)} to stand ${fitTo} mm tall.` : ''}${flat && !flatOff ? ' Flat base isn’t in the STEP yet: its undersides stay round.' : ''}${withModel ? ' The STEP has the veins only, not the model.' : ''} Its shape is the Smooth tubes’ shape.`,
        warning: surfaces > 0,
      })
      else if (result === 'failed') setStatus({ text: 'The file couldn’t be saved. Try again.', warning: true })
    } catch (error) {
      setStatus({ text: `The NURBS tubes couldn’t be made: ${error instanceof Error ? error.message : String(error)}`, warning: true })
    } finally { busy.current = false; setExporting(false) }
  }
  const exportPng = async (scale: number) => {
    const blob = await handle.current?.capture(scale, transparent)
    if (!blob) { setStatus({ text: 'The picture couldn’t be made. Try again.', warning: true }); return }
    const result = await saveFile(`${baseName}.png`, blob, 'image/png', 'PNG picture')
    if (result === 'saved' || result === 'downloaded') setStatus({ text: `Picture ${result}, ${bytes(blob.size)}.` })
  }

  const estimate = useMemo(() => {
    if (running && view.count) return 'The file size shows once growth pauses.'
    if (tab !== 'export' || !view.count) return 'Grow some veins to see the file size.'
    // Smooth tubes: about four quads of net (six with 6 ring points) for each vein segment (with Segment set, a ring every Segment along the veins,
    // and the rings round each fork), each subdivided into four, two triangles a quad.
    if (tubes === 'subd' && pipe.forks === 'rhino') {
      // Forks: Rhino: about 4.9 faces of net a ring (its own ring and its share of the nodes, loops and caps), each made
      // four quads by the first subdivision; a ring at every point, or with Spline about every Ring spacing tube radii.
      const rp = pipe.rhino, strut = rp.strutSize
      let rings = view.count
      if (rp.curves === 'spline') {
        rings = 0
        for (let o = 0; o < view.segs.length; o += 8) {
          const L = Math.hypot(view.segs[o + 3] - view.segs[o], view.segs[o + 4] - view.segs[o + 1], view.segs[o + 5] - view.segs[o + 2])
          const r = (rp.sizes === 'one' ? rp.nodeSize : rp.sizes === 'gradient' ? (rp.from + rp.to) / 2 : (view.segs[o + 6] + view.segs[o + 7]) / 2) * strut
          rings += L / Math.max(rp.spacing * r, 0.75 * L, 1e-9)
        }
      }
      const quads = 4 * 4.9 * rings, wanted = SUBD_LEVELS[detail], levels = subdLevels(quads, wanted)
      const tris = quads * 4 ** levels * 2
      const capped = levels < wanted ? ` ${LEVEL_NAMES[wanted]} would pass ${count(SUBD_MAX_TRIANGLES)} triangles, so it’s made at ${LEVEL_NAMES[levels]} detail.` : ''
      return `About ${count(about(tris))} triangles, ${bytes(tris * 50)} as STL.${capped}`
    }
    if (tubes === 'subd') {
      let length = 0
      for (let o = 0; o < view.segs.length; o += 8) length += Math.hypot(view.segs[o + 3] - view.segs[o], view.segs[o + 4] - view.segs[o + 1], view.segs[o + 5] - view.segs[o + 2])
      const ring = pipe.ring === 6 ? 6 : 4
      const quads = pipe.segment > 0 ? ring * Math.max(0.3 * view.count, length / Math.max(pipe.segment, 0.2 * (length / view.count))) : ring * view.count
      const wanted = SUBD_LEVELS[detail], levels = subdLevels(quads, wanted)
      const tris = quads * 4 ** levels * 2
      const capped = levels < wanted ? ` ${LEVEL_NAMES[wanted]} would pass ${count(SUBD_MAX_TRIANGLES)} triangles, so it’s made at ${LEVEL_NAMES[levels]} detail.` : ''
      return `About ${count(about(tris))} triangles, ${bytes(tris * 50)} as STL.${capped}`
    }
    // The tube surface over the grid spacing's square, about two triangles a square.
    let tip = Infinity, area = 0
    for (let o = 0; o < view.segs.length; o += 8) {
      tip = Math.min(tip, view.segs[o + 6], view.segs[o + 7])
      area += Math.PI * (view.segs[o + 6] + view.segs[o + 7]) * Math.hypot(view.segs[o + 3] - view.segs[o], view.segs[o + 4] - view.segs[o + 1], view.segs[o + 5] - view.segs[o + 2])
    }
    const v = Math.max(1e-3, tip / DETAIL_PER_TIP[detail])
    const samples = countSamples(view.segs, v, tubes === 'voxel' ? fillet : 0)
    // Even remesh rebuilds them at 3/4 of the grid spacing: about 3 times as many, as measured on Tree mode.
    const tris = Math.min(samples * 0.15, (2.2 * area) / (v * v)) * (even ? 3 : 1)
    return `About ${count(about(tris))} triangles, ${bytes(tris * 50)} as STL.`
  }, [tab, running, view, detail, tubes, fillet, even, pipe.segment, pipe.ring, pipe.forks, pipe.rhino])

  // The surface in the view (stage 2): built in the export worker whenever the veins or a surface setting change and
  // growth has paused; only the newest build is shown. A slow surface builds at Draft detail first, quickly, while you
  // adjust (Smooth tubes above Draft; Solid tubes with Even remesh, or finer than Normal, without the remesh), then as
  // the STL will be once nothing has changed for a moment (previewBuilds). A surface over PREVIEW_MAX triangles isn't
  // drawn: the Draft one stays, or the veins.
  const PREVIEW_MAX = 1_500_000
  const surfaceOn = stage === 'surface'
  const curvesPrint = useMemo(() => curvesFingerprint(view.segs, view.count, view.system), [view])
  const previewKey = surfaceOn && !running && view.count && s.showVeins ? JSON.stringify([tubes, detail, fillet, smoothing, even, pipe, flat && !flatOff, curvesPrint]) : ''
  // The note is the build's for this key, so an old one never shows for a new surface.
  const [previewNote, setPreviewNote] = useState({ key: '', text: '' })
  useEffect(() => {
    if (!previewKey) return
    const id = ++previewIds.current, t0 = performance.now(), full = SUBD_LEVELS[detail]
    const builds = previewBuilds(tubes, detail, even), quick = builds.length > 1, runner = runnerOf(previewJobs)
    let later = 0
    const build = (b: PreviewBuild, final: boolean) => {
      const t = track('view', view.segs, b)
      return runJob({ id, kind: 'skin', style: tubes, parts: skinParts(view), perTip: b.perTip, levels: b.levels, floor: flat && !flatOff ? floorOf(view.segs) : null, blend: tubes === 'voxel' ? fillet : 0, smooth: smoothing, even: b.even, pipe: tubes === 'subd' ? tubePipe : {}, most: PREVIEW_MAX }, previewJobs, t.onProgress)
        .then(done => {
          t.finish(done.ms)
          if (id !== previewIds.current || done.kind !== 'skin') return false
          const tris = done.parts.reduce((n, p) => n + p.indices.length / 3, 0)
          if (tris > PREVIEW_MAX) { if (!quick) setPreviewMesh(null); setPreviewNote({ key: previewKey, text: `The surface would be ${count(tris)} triangles, too many to draw: export to see it.` }); return false }
          setPreviewMesh({ parts: done.parts.map(p => ({ ...p, system: systemOfPart(p.name) })), key: previewKey })
          const seconds = ((performance.now() - t0) / 1000).toFixed(1)
          setPreviewNote({ key: previewKey, text: !final ? `Surface at Draft detail${tubes === 'voxel' && even ? ', before Even remesh,' : ''} while you adjust: ${count(tris)} triangles. ${tubes === 'voxel' && even ? 'The finished surface' : `${LEVEL_NAMES[full] ?? 'Your'} detail`} follows…`
            : tubes === 'subd' && done.levels < full ? `Surface at ${LEVEL_NAMES[done.levels]} detail, to draw quickly: ${count(tris)} triangles, built in ${seconds} s. The STL is at ${LEVEL_NAMES[full] ?? 'your'} detail.`
              : `Surface, as the STL will be: ${count(tris)} triangles, built in ${seconds} s.` })
          return true
        })
        .catch((error: unknown) => {
          t.finish()
          // A build stopped because the surface was turned off or changed again isn't a failure: the next one says so.
          if (id === previewIds.current && !(error instanceof Error && error.message === CANCELLED)) setPreviewNote({ key: previewKey, text: `The surface couldn’t be built: ${error instanceof Error ? error.message : String(error)}` })
          return false
        })
    }
    const first = window.setTimeout(() => {
      if (!quick) { void build(builds[0], true); return }
      void build(builds[0], false).then(drawn => { if (drawn !== false && id === previewIds.current) later = window.setTimeout(() => void build(builds[1], true), 450) })
    }, quick ? 120 : 300)
    // A newer surface, or none, is wanted: a build still running for this one is stopped.
    return () => { window.clearTimeout(first); window.clearTimeout(later); runner.cancel() }
    // The key holds everything the build depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey])
  const surfaceNote = !surfaceOn ? '' : running ? 'The surface builds when growth pauses.' : previewNote.key === previewKey ? previewNote.text : 'Building the surface…'
  const shownPreview = previewKey && previewMesh?.key === previewKey ? previewMesh.parts : null
  // The bar over the view: which step, how far, and about how long is left.
  const progress = (() => {
    if (!building) return null
    const p = progressOf(Math.max(0, now - building.t0), building.plan, building.remeshFrom)
    const what = building.owner === 'view' ? 'Building the surface' : 'Building the file'
    const step = !building.plan.remesh ? '' : p.step === 'skin' ? ': step 1 of 2, the tubes' : ': step 2 of 2, evening out the triangles'
    return { label: what + step, done: p.done, left: timeLeft(p.left) }
  })()

  const canGrow: string | false = !model.ready ? 'The model is still being prepared.' : model.placingRoots ? 'The roots are being placed.'
    : roots === 0 ? NO_ROOTS
      : stats.done === 'reached' ? 'Growth is done: no attractors are left. Reset to grow again, or add more attractors.' : false
  const resetBlocked: string | false = stats.step === 0 ? 'Nothing has grown yet.' : false

  // Closing it part way says how to finish.
  const closePulse = () => {
    setPulsing(false)
    if (stats.step > 0 && !stats.done) setStatus({ text: 'The veins are kept as they are. Press Grow to finish at the computer’s speed.' })
  }
  // A beat's step may still be growing, so it ends first.
  const grow = () => { setStatus(null); if (showQuickStart) closeQuickStart(); if (pulsing) { setPulsing(false); void model.halt().then(model.play) } else model.play() }
  const noPulse: string | false = pulsing ? false : model.running ? 'Pause the growth first.' : canGrow || (stats.done ? 'Growth is done. Reset, or pick a preset, to grow it with your pulse.' : false)
  useBack(pulsing, closePulse)
  const openPulse = async () => {
    if (pulsing) { closePulse(); return }
    try { const { default: Bar } = await import('./wild/PulseBar'); setPulseBar(() => Bar) } catch { setStatus({ text: `The experiment couldn’t be opened: ${NOT_LOADED}`, warning: true }); return }
    // Growth may have started while the code loaded.
    if (growing.current) return
    setStatus(null)
    if (showQuickStart) closeQuickStart()
    setPulsing(true)
  }
  const pause = () => { model.pause(); setStatus({ text: 'Paused. Press Grow to carry on.' }) }
  const toggleGrow = () => { if (model.running) pause(); else if (!canGrow) grow(); else setStatus({ text: canGrow }) }
  const toggle = (key: ViewKey) => change({ [key]: !s[key] }, key)
  const closeQuickStart = () => { setShowQuickStart(false); storage.set(QUICK_START_KEY, '1') }
  const reset = () => { void model.reset(); setStatus({ text: 'Back to the roots. Undo brings the veins back.' }) }

  // Keyboard shortcuts, ignored while typing. Re-registered each render so handlers see current state.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null
      const typing = typingIn(target)
      const mod = event.metaKey || event.ctrlKey
      const key = event.key.toLowerCase()
      if (event.key === 'Escape') { setShowHelp(false); setPending(null); if (!typing && !showHelp && !pending) { if (pulsing) closePulse(); else setRooting(false) } return }
      if (pending || showHelp) return
      if (mod && key === 's') { event.preventDefault(); void saveProject(); return }
      if (mod && key === 'o') { event.preventDefault(); openProject(); return }
      if (typing) return
      if (mod && key === 'z') { event.preventDefault(); if (event.shiftKey) void model.redo(); else void model.undo(); return }
      if (mod && key === 'y') { event.preventDefault(); void model.redo(); return }
      if (mod || event.altKey) return
      if (event.key === ' ') { if (takesSpace(target)) return; event.preventDefault(); toggleGrow() }
      else if (key === 's') { if (!model.running && !canGrow) { setStatus(null); model.step() } }
      else if (key === 'r') { if (!resetBlocked) reset() }
      else if (key === 'o') setRooting(on => !on)
      else if ((key === 'a' || key === 'b' || key === 'c') && s.systems > 1) { const t = key.charCodeAt(0) - 97; if (t < s.systems) { setSystem(t); setRooting(true) } }
      else if (key === '1') toggle('showVeins')
      else if (key === '2') toggle('showAttractors')
      else if (key === '3') toggle('showModel')
      else if (key === '4') toggle('showRoots')
      else if (key === '5') { if (!nothing) setStage(on => (on === 'curves' ? 'surface' : 'curves')) }
      else if (key === '6') {
        if (compareOff) { setStatus({ text: compareOff }); return }
        setStage('curves')
        setCompare(c => (c === 'shaped' ? 'both' : c === 'both' ? 'original' : 'shaped'))
      }
      else if (key === 'f') handle.current?.fit()
      else if (event.key === '?') setShowHelp(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // The design isn't kept between visits, so closing or reloading the page with grown veins that aren't saved asks
  // first, in the browser's own dialog (the only one a page may show as it closes).
  const atRisk = model.unsaved && stats.step > 0
  useEffect(() => {
    if (!atRisk) return
    const ask = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [atRisk])

  // As Attractors left counts them.
  const left = stats.live + (stats.done ? stats.missed : 0)
  const counts = `${count(stats.points)} vein ${stats.points === 1 ? 'point' : 'points'} · ${count(left)} ${left === 1 ? 'attractor' : 'attractors'} left · step ${count(stats.step)}`
  const endText = stats.done ? doneText(stats.done, { left: stats.live, total: attractorCount, missed: stats.missed, rootless: stats.rootless, several: s.systems > 1, rise: s.minRise }) : ''
  const statusText = status?.text ?? (model.stopping ? 'Stopping after the current step…'
    : running ? `${pulsing ? 'Waiting for your next beat' : 'Growing'} · ${counts}` : !model.ready ? 'Preparing the model…' : model.placingRoots ? 'Placing the roots…'
      : missingText ? missingText
        : endText ? (stats.done === 'reached' ? `${endText} ${counts}${joining(s) ? ` · ${count(net.links.length / 2)} joins` : ''}` : endText) : roots ? `Ready: press Grow. ${counts}` : NO_ROOTS)

  return <main className="studio" data-pulsing={pulsing ? (status ? 'says' : 'quiet') : undefined}>
    <TooltipLayer />
    <div className="stage">
      <Viewport mesh={design.model.mesh} settings={s} view={view} stage={stage} curves={curves} compare={shownCompare} issues={showIssues ? shownCheck : null} preview={shownPreview} net={net} attractors={model.attractors} picking={rooting} onPick={onPick} handleRef={handle} fitKey={design.model.key} raised={pulsing} />
    </div>

    <header className="brand glass">
      <div><p className="app-kicker" data-tip="How it works: points are scattered in or on the model, and veins grow toward them, using up each one they reach.">Space colonization in 3D</p><h1>Vessel Studio 3D</h1></div>
      <div className="brand-actions">
        {atRisk && <span className="dot" role="img" aria-label="Unsaved changes" data-tip="Unsaved changes: save a project (⌘S) to keep them." />}
        <button type="button" className="icon-button" aria-label="Keyboard shortcuts and help" data-tip="Keyboard shortcuts and the quick start." data-key="?" onClick={() => setShowHelp(true)}>?</button>
      </div>
    </header>

    <aside className="sidebar side-panel glass" aria-label="Design controls">
      <Tabs label="Design controls" idBase="design" value={tab} onChange={setTab} tabs={[
        { id: 'model', label: 'Model', title: 'Where veins grow, the model, the attractors and the roots.' },
        { id: 'grow', label: 'Grow', title: 'Stage 1: presets, systems, how the veins grow, and refining the curves they make.' },
        { id: 'surface', label: 'Surface', title: 'Stage 2: the SubD MultiPipe surface built round the curves: its sizes, joints, caps and detail.' },
        { id: 'look', label: 'Look', title: 'Colours, and how the model looks.' },
        { id: 'export', label: 'Export', title: 'STL, 3MF and OBJ to print, STEP and the SubD net for other apps, pictures, and project files.', badge: atRisk ? 'unsaved changes' : undefined },
      ]} />
      <TabPanel idBase="design" id="model" value={tab}>
        <ModelPanel s={s} change={change} onMode={setMode} onTree={shapeTree} smoothTubes={tubes === 'subd'} modelName={modelName} triangles={design.model.mesh.indices.length / 3} open={open} info={model.info} size={size}
          onSize={resize} onModel={pickModel} onOpenStl={() => stlInput.current?.click()} roots={roots} placingRoots={model.placingRoots} busy={model.running && !pulsing && 'Pause the growth first.'}
          rootPlace={rootPlace} setRootPlace={place => { setRootPlace(place); setRooting(true) }}
          onDefaultRoots={() => void model.setRoots(defaultRequests(design), 'Roots are back on the model’s own spots.')}
          onRimRoots={() => void model.setRoots([{ kind: 'rim', count: 6, systems: s.systems }], 'Six roots along the rim.')}
          onClearRoots={() => { void model.setRoots([], 'Roots cleared. Click the model with the Roots tool (O) to add your own.'); setRooting(true) }} />
      </TabPanel>
      <TabPanel idBase="design" id="grow" value={tab}><GrowPanel s={s} change={change} onPreset={preset} shape={view.shape} compare={shownCompare} setCompare={c => { setCompare(c); setStage('curves') }} compareOff={compareOff}
        check={shownCheck} cleaned={view.cleaned} running={running} showIssues={showIssues} setShowIssues={setShowIssues} onPulse={() => void openPulse()} pulsing={pulsing} noPulse={noPulse} /></TabPanel>
      <TabPanel idBase="design" id="surface" value={tab}>
        <SurfacePanel s={s} change={change} stage={stage} setStage={setStage} curves={curves} setCurves={setCurves} note={surfaceNote}
          tubes={tubes} setTubes={tubes => setPrint({ tubes })} detail={detail} setDetail={setDetail} pipe={pipe} setPipe={setPipe}
          fillet={fillet} setFillet={fillet => setPrint({ fillet })} smoothing={smoothing} setSmoothing={smoothing => setPrint({ smoothing })} even={even} setEven={even => setPrint({ even })}
          flat={flat && !flatOff} setFlat={flat => setPrint({ flat })} flatOff={flatOff} nothing={nothing} />
      </TabPanel>
      <TabPanel idBase="design" id="look" value={tab}><LookPanel s={s} change={change} /></TabPanel>
      <TabPanel idBase="design" id="export" value={tab}>
        <ExportPanel s={s} tubes={tubes} pipe={pipe} fit={fit} setFit={setFit} fitTo={fitTo} setFitTo={setFitTo} onNet={() => void exportNet()} onStep={() => void exportStep()} transparent={transparent} setTransparent={setTransparent} exporting={exporting} nothing={nothing} estimate={estimate} pinched={!running && interweaving(s) ? pinched(view.segs, view.count, s.tipWidth) : 0}
          joined={joined} setJoined={setJoined} open={open}
          onStl={() => void exportSkin('stl')} on3mf={() => void exportSkin('3mf')} onMeshObj={() => void exportSkin('obj')} onObj={() => void exportObj()} onPng={scale => void exportPng(scale)}
          onSave={() => void saveProject()} onOpen={openProject} />
      </TabPanel>
      <input ref={stlInput} type="file" accept=".stl,model/stl,application/sla" hidden aria-label="Choose an STL model" onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) void readStl(file)
      }} />
      <input ref={projectInput} type="file" accept=".json,application/json" hidden aria-label="Choose a project file" onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) void readProject(file)
      }} />
    </aside>

    <div className="center">
      <ViewBar s={s} rooting={rooting} setRooting={setRooting} system={system} setSystem={setSystem} toggle={toggle} stage={stage} setStage={setStage} noSurface={nothing} progress={progress}
        onFit={() => handle.current?.fit()} onView={dir => handle.current?.view(dir)} />
      <div className="sheet-frame">{showQuickStart && !stacked && <QuickStart onClose={closeQuickStart} />}</div>
      {pulsing && PulseBar && <PulseBar onBeat={model.beat} onClose={closePulse} step={stats.step} busy={model.running} done={Boolean(stats.done)}
        off={stats.done ? 'Growth is done.' : canGrow} />}
      <Dock quiet={pulsing && !status} running={model.running && !pulsing} stopping={model.stopping} canGrow={canGrow}
        onGrow={grow} onPause={pause} onStep={() => { setStatus(null); model.step() }} onReset={reset} canReset={resetBlocked}
        status={statusText} warning={status ? Boolean(status.warning) : !running && (stats.done === 'out-of-reach' || stats.done === 'cap')}
        canUndo={model.canUndo} canRedo={model.canRedo} onUndo={() => void model.undo()} onRedo={() => void model.redo()} />
    </div>

    {showQuickStart && stacked && <QuickStart onClose={closeQuickStart} />}

    <aside className="inspector side-panel glass" aria-label="Measurements">
      <Inspector s={s} stats={stats} net={net} view={view} mesh={design.model.mesh} modelName={modelName} info={model.info} attractors={attractorCount} running={running} floor={floor} flatEnds={tubes === 'subd' ? tubePipe.ends : undefined} />
    </aside>

    {pending && <ConfirmDialog pending={pending} onCancel={() => setPending(null)} />}
    {showHelp && <HelpDialog version={VERSION} onClose={() => setShowHelp(false)} onQuickStart={() => {
      setShowHelp(false); setShowQuickStart(true)
      window.setTimeout(() => document.querySelector<HTMLElement>('.quick-start button')?.focus(), 0)
    }} />}
  </main>
}
