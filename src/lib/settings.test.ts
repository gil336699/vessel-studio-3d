import { describe, expect, it } from 'vitest'
import { applyPreset, curveKey, curveSettings, DEFAULTS, growthParams, leaveTree, PRESETS, sanitizeSettings, SUBD_MAX_TRIANGLES, subdLevels, treeValues, type Settings } from './settings'
import { builtInModel, longestSide } from './design'

describe('settings', () => {
  it('drop unknown keys, fill missing ones and bring numbers into range', () => {
    const s = sanitizeSettings({ count: 1e9, segment: -1, mode: 'sideways', colorA: 'red', wat: 1, systems: 2.6 })
    expect(s.count).toBe(60_000)
    expect(s.segment).toBe(0.1)
    expect(s.mode).toBe(DEFAULTS.mode)
    expect(s.colorA).toBe(DEFAULTS.colorA)
    expect(s.systems).toBe(3)
    expect('wat' in s).toBe(false)
  })

  it('keep the curve shaping in range, its counts whole, and scale its lengths with a preset', () => {
    const s = sanitizeSettings({ smoothAmount: 3, smoothPasses: 7.6, spacing: 0, bevelSize: -1, bevelSegments: 12.2 })
    expect([s.smoothAmount, s.smoothPasses, s.spacing, s.bevelSize, s.bevelSegments]).toEqual([1, 8, 0.05, 0.01, 8])
    expect([DEFAULTS.resample, DEFAULTS.bevel, DEFAULTS.smoothAmount, DEFAULTS.smoothPasses]).toEqual([false, false, 0.45, 4])
    const big = applyPreset(DEFAULTS, 'organ', 200)
    expect(big.spacing).toBe(big.segment)
    expect(big.bevelSize).toBeCloseTo(0.4 * big.segment, 6)
  })

  it('turns Min rise off on leaving Tree mode for a preset, and keeps your own otherwise', () => {
    const tree = treeValues(DEFAULTS)
    expect(tree.minRise).toBe(45)
    for (const p of PRESETS) expect(applyPreset(tree, p.id, 100).minRise).toBe(0)
    expect(applyPreset({ ...DEFAULTS, minRise: 30 }, 'organ', 100).minRise).toBe(30)
    expect(leaveTree(tree)).toEqual({ minRise: 0, smoothLines: false, taper: false, tidyOpen: false, stubSegments: 2 })
    expect(leaveTree(DEFAULTS)).toEqual({})
  })

  // Two interwoven left Tree mode growing as a front, and Tree mode left every preset smoothed, tapered and its twigs out.
  it('makes a preset, and Tree mode, the same whatever was chosen before it', () => {
    const size = new Map(PRESETS.map(p => [p.id, longestSide(builtInModel(p.model!).mesh)]))
    const go = (s: Settings, id: string): Settings => {
      const p = PRESETS.find(q => q.id === id)
      return p ? { ...applyPreset(s, p.id, size.get(p.id)!), model: p.model! } : treeValues(s)
    }
    const all = [...PRESETS.map(p => p.id as string), 'Tree mode']
    for (const before of all) for (const id of all) expect(go(go(DEFAULTS, before), id), `${before}, then ${id}`).toEqual(go(DEFAULTS, id))
    // Your own choices that no preset makes stay.
    const mine = applyPreset({ ...DEFAULTS, attraction: 40, lengthTaper: 0.2, smoothLines: true, seed: 7 }, 'coral', 100)
    expect([mine.attraction, mine.lengthTaper, mine.smoothLines, mine.seed]).toEqual([40, 0.2, true, 7])
  })

  it('presets scale their lengths with the model and suit its mode', () => {
    const small = applyPreset(DEFAULTS, 'organ', 50), big = applyPreset(DEFAULTS, 'organ', 200)
    expect(big.segment / small.segment).toBeCloseTo(4, 6)
    for (const p of PRESETS) {
      const s = applyPreset(DEFAULTS, p.id, 100)
      expect(s.modelLook).toBe(s.mode === 'surface' ? 'solid' : 'glass')
    }
  })

  it('keeps Smooth exports within the triangle budget by subdividing fewer times, but always at least once', () => {
    expect(subdLevels(10_000, 3)).toBe(3) // 1.3 million triangles at Fine
    expect(subdLevels(77_000, 3)).toBe(2) // a 22,000-point network: 9.9 million at Fine, 2.5 million at Normal
    expect(subdLevels(77_000, 2)).toBe(2)
    expect(subdLevels(1_000_000, 3)).toBe(1) // even Draft passes the budget: it's still subdivided once
    expect(77_000 * 4 ** subdLevels(77_000, 3) * 2).toBeLessThanOrEqual(SUBD_MAX_TRIANGLES)
  })

  it('gives the engine Min rise in radians, from degrees kept between 0 and 80', () => {
    expect(DEFAULTS.minRise).toBe(0)
    expect(growthParams(DEFAULTS).minRise).toBe(0)
    expect(growthParams({ ...DEFAULTS, minRise: 45 }).minRise).toBeCloseTo(Math.PI / 4, 12)
    expect(sanitizeSettings({ minRise: 120 }).minRise).toBe(80)
    expect(sanitizeSettings({ minRise: -5 }).minRise).toBe(0)
  })

  it('Join never grows loops, which would close the network on its own', () => {
    const p = growthParams({ ...DEFAULTS, loops: true, systems: 2, coupling: 'join' })
    expect(p.topology).toBe('open')
    expect(growthParams({ ...DEFAULTS, loops: true }).topology).toBe('closed')
  })

  it('keep the curves’ key while only a colour, the model’s look, Speed or what is shown changes', () => {
    const s = { ...DEFAULTS, resample: true, bevel: true, spacing: 2.5 }, key = curveKey(s)
    const drawing = { colorA: '#000000', colorB: '#111111', colorC: '#222222', linkColor: '#333333', modelColor: '#444444', modelLook: 'solid', speed: 40, showVeins: false, showAttractors: true, showModel: false, showRoots: false } as const
    for (const [k, v] of Object.entries(drawing)) expect(curveKey({ ...s, [k]: v }), k).toBe(key)
    // Every other setting is part of the key: each changed on its own changes it.
    const other = (Object.keys(DEFAULTS) as (keyof typeof DEFAULTS)[]).filter(k => !(k in drawing))
    for (const k of other) {
      const v = s[k], changed = typeof v === 'number' ? v + 1 : typeof v === 'boolean' ? !v : `${v}x`
      expect(curveKey({ ...s, [k]: changed }), k).not.toBe(key)
    }
    // And the settings it gives back are the curves' own.
    const back = curveSettings(key)
    for (const k of other) expect(back[k], k).toEqual(s[k])
  })
})
