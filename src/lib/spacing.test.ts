// Space forks on the bean as the app grows it (100 attractors, seed 3, Space forks at 2): one step Space forks changed
// grew nothing and used nothing, so it was taken again without the rule, and there a fork took a third branch.
import { describe, expect, it } from 'vitest'
import { DEFAULTS, defaultRootRule, growthParams, sanitizeSettings, scatterSpec } from './settings'
import { builtInModel, rootRequests } from './design'
import { createRunner, type FromRunner } from '../worker/runner'
import { Engine, type Root } from '../veins/engine'
import { buildSdf, InsideDomain } from '../veins/inside'

describe('Space forks on the bean', () => {
  it('makes no 4-way fork in a step taken again without the rule', () => {
    const st = sanitizeSettings({ ...DEFAULTS, model: 'bean', count: 100, seed: 3 }), mesh = builtInModel('bean').mesh
    const got: FromRunner[] = [], r = createRunner(m => { got.push(m) }, () => 0)
    r.handle({ kind: 'load', load: { gen: 1, meshKey: 'bean', mesh, mode: 'inside', scatter: scatterSpec(st), attractors: null, params: growthParams(st), state: null, requests: rootRequests(mesh, defaultRootRule('bean', 'inside'), 'inside', 1) } })
    const ready = got.find(m => m.kind === 'ready') as Extract<FromRunner, { kind: 'ready' }>
    const roots: Root[] = (got.find(m => m.kind === 'roots') as Extract<FromRunner, { kind: 'roots' }>).added
    const e = new Engine(new InsideDomain(buildSdf(mesh).sdf), ready.attractors, { ...growthParams(st), spaceForks: 2 }, { roots })
    for (let s = 0; s < 2000 && e.stepOnce() && !e.done; s++) { /* grow */ }
    expect(e.spacing.retakes).toBeGreaterThan(0)
    const kids = new Array(e.points).fill(0)
    for (let v = 0; v < e.points; v++) if (e.parent[v] >= 0) kids[e.parent[v]]++
    expect(kids.filter(k => k >= 3).length).toBe(0)
  })
})
