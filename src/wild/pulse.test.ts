import { describe, expect, it } from 'vitest'
import { sphere } from '../lib/models'
import { DEFAULTS, growthParams, scatterSpec } from '../lib/settings'
import { createRunner, type FromRunner } from '../worker/runner'
import { Pulse, REACH, soFar } from './pulse'

describe('Grow with your pulse', () => {
  it('grows an even step for an even pulse, a longer one after a longer wait, within its reach', () => {
    const p = new Pulse()
    for (let t = 0; t <= 8000; t += 800) expect(p.beat(t)).toBe(1)
    expect(p.rate).toBe(75)
    // A wait 5 % longer grows a step 15 % longer.
    expect(p.beat(8840)).toBeCloseTo(1.15, 9)
    expect(p.beat(9600)).toBeLessThan(1)
    expect(p.beat(11_500)).toBe(1 + REACH)
    expect(p.beat(11_800)).toBe(1 - REACH)
  })

  it('takes no bounce of the finger for a beat, and no rest for a slow pulse', () => {
    const p = new Pulse()
    for (let t = 0; t <= 4000; t += 1000) p.beat(t)
    expect(p.beat(4100)).toBeNull()
    expect(p.beat(5000)).toBe(1)
    expect(p.beat(60_000)).toBe(1)
    expect(p.rate).toBe(60)
    expect(p.steps.length).toBe(7)
  })

  it('claims only the steps that were beats', () => {
    expect(soFar(72, 68, 72, true)).toMatch(/^Grown by 72 beats of your heart, about 68 a minute\./)
    expect(soFar(20, null, 72, true)).toMatch(/^20 of its 72 steps are beats of your heart\./)
    expect(soFar(1, null, 1, false)).toMatch(/^1 beat\./)
  })

  it('grows each step as long as asked, and leaves the settings’ own segment length for the next growth', async () => {
    const settings = { ...DEFAULTS, model: 'sphere' as const, count: 300, clearance: 0.8 }, messages: FromRunner[] = []
    const runner = createRunner(m => messages.push(m), () => 0)
    runner.handle({ kind: 'load', load: { gen: 1, meshKey: 'ball', mesh: sphere(15, 3), mode: 'inside', scatter: scatterSpec(settings), attractors: null, params: growthParams(settings), state: null, requests: [{ kind: 'inside', point: [0, 0, 0], system: 0 }] } })
    runner.handle({ kind: 'ack' })
    const grow = async (run: number, segment?: number) => {
      const from = messages.length
      runner.handle({ kind: 'play', run, steps: 1, perBatch: 1, segment })
      while (!messages.slice(from).some(m => m.kind === 'stopped')) await new Promise(resolve => setTimeout(resolve, 1))
      runner.handle({ kind: 'ack' })
      const { frame } = messages.at(-1) as Extract<FromRunner, { kind: 'stopped' }>
      return frame
    }
    const P: number[][] = [[0, 0, 0]]
    for (const [i, share] of [1.25, 0.8, undefined].entries()) {
      const f = await grow(i + 1, share === undefined ? undefined : share * settings.segment)
      expect(f.x.length).toBeGreaterThan(0)
      f.x.forEach((x, k) => P.push([x, f.y[k], f.z[k]]))
      f.parent.forEach((p, k) => {
        const a = P[p], b = [f.x[k], f.y[k], f.z[k]]
        expect(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])).toBeCloseTo((share ?? 1) * settings.segment, 6)
      })
    }
  })
})
