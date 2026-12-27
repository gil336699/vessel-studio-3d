import { describe, expect, it } from 'vitest'
import { attractorsFor, builtInModel, defaultRequests, regrown, replanted, scaleMesh, modelDoc, type Design } from './design'
import { createRunner, type FromRunner } from '../worker/runner'
import { DEFAULTS, growthParams, rootKey, scatterKey, scatterSpec, type Settings } from './settings'

// A kidney design whose attractors were placed for its settings, as the worker sends them back.
function kidney(): Design {
  const settings = { ...DEFAULTS, model: 'bean' as const }
  return {
    settings, model: builtInModel('bean'), roots: [],
    attractors: { p: Float64Array.from([1, 2, 3, 4, 5, 6]), n: null, sys: Uint8Array.from([0, 0]) },
    placedFor: scatterKey(settings), growth: null,
  }
}

describe('growing again', () => {
  it('places attractors again for a new model, even with the same attractor settings', () => {
    // Found by the demo recording: Surface vessels on the heart, then a woven vase opened with the same settings, grew
    // 19,071 vein points toward the heart's attractors and reached 373 of 3,000.
    const d = kidney()
    expect(attractorsFor(d)).toBe(d.attractors)
    const next = regrown(d, { ...d.settings, model: 'sphere' }, builtInModel('sphere'))
    expect(attractorsFor(next)).toBeNull()
    // The same model at a new size is somewhere else too.
    const bigger = regrown(d, d.settings, modelDoc(d.model.source, scaleMesh(d.model.mesh, 200)))
    expect(attractorsFor(bigger)).toBeNull()
  })

  it('keeps the attractors when only growth settings change on the same model', () => {
    const d = kidney()
    const next = regrown(d, { ...d.settings, segment: 2 }, d.model)
    expect(attractorsFor(next)).toBe(d.attractors)
    expect(next.growth).toBeNull()
  })
})

describe('roots placed for the widths they grow with', () => {
  // Root depth follows the trunk's width since 1.21.0, but a root already placed stayed where it was: Widest 12, then
  // Grow, grew 1,571 points from 3.99 mm deep, and after Reset 1,548 from 7.21 mm, with the same settings.
  const model = builtInModel('bean')
  const base: Design = { settings: { ...DEFAULTS, model: 'bean', count: 200 }, model, roots: [], attractors: null, placedFor: '', growth: null }
  const roots = defaultRequests(base)
  const placed = (settings: Settings) => {
    const messages: FromRunner[] = [], runner = createRunner(m => messages.push(m), () => 0)
    runner.handle({ kind: 'load', load: { gen: 1, meshKey: model.key, mesh: model.mesh, mode: 'inside', scatter: scatterSpec(settings), attractors: null, params: growthParams(settings), state: null, requests: roots } })
    return (messages.find(m => m.kind === 'roots') as Extract<FromRunner, { kind: 'roots' }>).added
  }

  it('rootKey changes with every growth setting that moves a root', () => {
    const at = placed(base.settings), key = rootKey(base.settings)
    for (const patch of [{ maxWidth: 12 }, { segment: 8 }, { tipWidth: 7 }]) {
      expect(placed({ ...base.settings, ...patch })).not.toEqual(at)
      expect(rootKey({ ...base.settings, ...patch })).not.toBe(key)
    }
    for (const patch of [{ kill: 5 }, { exponent: 3 }, { pull: 1 }, { inertia: 0.9 }, { tipWidth: 1.5 }] as Partial<Settings>[]) expect(placed({ ...base.settings, ...patch })).toEqual(at)
  })

  it('places them again before growing with new widths, and leaves grown veins and saved ones alone', () => {
    const none = new Float64Array(0), ints = new Int32Array(0)
    const growth = { step: 0, rng: 1, idle: 0, done: null, x: none, y: none, z: none, n: none, parent: ints, sys: ints, fixed: ints, joins: ints, links: ints, used: new Uint8Array(0) }
    const d: Design = { ...base, roots, growth, rootedFor: rootKey(base.settings) }, wide = { ...base.settings, maxWidth: 12 }
    expect(replanted(d)).toBeNull()
    expect(replanted({ ...d, settings: { ...d.settings, exponent: 3 } })).toBeNull()
    expect(replanted({ ...d, settings: wide })).toMatchObject({ growth: null, settings: wide, roots })
    expect(replanted({ ...d, settings: wide, growth: { ...growth, step: 1 } })).toBeNull()
    expect(replanted({ ...d, settings: wide, rootedFor: undefined })).toBeNull()
  })
})
