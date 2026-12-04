// Two interwoven grown as the app grows it (the lens, a root at each end, 3,000 attractors): with Grow as a front
// (1.23.0), attractors appear as a front spreading from each system's roots, so each tree fans out from its root and
// branches on the way. Before, each root sent one straight trunk down the lens's middle, 52 mm, as Vessel Studio 2D's
// twelve edge roots met in a star.
import { describe, expect, it } from 'vitest'
import { DEFAULTS, PRESETS, applyPreset, growthParams, sanitizeSettings, scatterSpec } from './settings'
import { builtInModel, longestSide, rootRequests } from './design'
import { createRunner, type FromRunner } from '../worker/runner'
import { Engine, type Root } from '../veins/engine'
import { buildSdf, InsideDomain } from '../veins/inside'

// From each root its main trunk (each step, the child that feeds the most ends), and how far it runs straight: the
// longest start of it that stays within 1.5 mm of the line from the root to its end, as Vessel Studio 2D measures it.
function straightRuns(e: Engine): number[] {
  const n = e.points, feeds = new Float64Array(n), best = new Int32Array(n).fill(-1)
  for (let v = n - 1; v >= 0; v--) {
    if (!feeds[v]) feeds[v] = 1
    const p = e.parent[v]
    if (p >= 0) { feeds[p] += feeds[v]; if (best[p] < 0 || feeds[v] > feeds[best[p]]) best[p] = v }
  }
  const runs: number[] = []
  for (let r = 0; r < n; r++) {
    if (e.parent[r] >= 0) continue
    const path = [r]
    for (let v = best[r]; v >= 0; v = best[v]) path.push(v)
    let straight = 0
    for (let k = 2; k < path.length; k++) {
      const b = [e.x[path[k]] - e.x[r], e.y[path[k]] - e.y[r], e.z[path[k]] - e.z[r]], L = Math.hypot(b[0], b[1], b[2])
      let off = 0
      for (let m = 1; m < k; m++) {
        const a = [e.x[path[m]] - e.x[r], e.y[path[m]] - e.y[r], e.z[path[m]] - e.z[r]]
        off = Math.max(off, Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / L)
      }
      if (off > 1.5) break
      straight = L
    }
    runs.push(straight)
  }
  return runs
}

describe('Two interwoven', () => {
  it('fans out from each root instead of sending one straight trunk down the middle', () => {
    const p = PRESETS.find(q => q.id === 'interweave')!, mesh = builtInModel(p.model!).mesh
    const st = sanitizeSettings(applyPreset({ ...DEFAULTS }, 'interweave', longestSide(mesh)))
    expect(st.front).toBeGreaterThan(0)
    const got: FromRunner[] = [], r = createRunner(m => { got.push(m) }, () => 0)
    r.handle({ kind: 'load', load: { gen: 1, meshKey: 'lens', mesh, mode: 'inside', scatter: scatterSpec(st), attractors: null, params: growthParams(st), state: null, requests: rootRequests(mesh, p.roots!, 'inside', st.systems) } })
    const ready = got.find(m => m.kind === 'ready') as Extract<FromRunner, { kind: 'ready' }>
    const roots: Root[] = (got.find(m => m.kind === 'roots') as Extract<FromRunner, { kind: 'roots' }>).added
    const e = new Engine(new InsideDomain(buildSdf(mesh).sdf), ready.attractors, growthParams(st), { roots })
    for (let s = 0; s < 2000 && e.stepOnce() && !e.done; s++) { /* grow */ }
    const runs = straightRuns(e)
    expect(runs.length).toBe(2)
    expect(Math.max(...runs)).toBeLessThan(15)
    // It still fills the lens: nearly every attractor is reached.
    expect(e.live).toBeLessThan(0.03 * 6000)
  }, 30_000)

  it('is the only preset that grows as a front, and choosing another turns it off', () => {
    const lens = longestSide(builtInModel('lens').mesh)
    const woven = applyPreset({ ...DEFAULTS }, 'interweave', lens)
    for (const q of PRESETS) if (q.id !== 'interweave') expect(applyPreset(woven, q.id, lens).front).toBe(0)
  })
})
