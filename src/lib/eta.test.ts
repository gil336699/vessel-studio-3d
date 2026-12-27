import { describe, expect, it } from 'vitest'
import { SPEED, learn, planOf, progressOf, timeLeft } from './eta'

describe('build time', () => {
  it('plans Tree mode at Normal close to what it measured in Chrome: about 1.25 s of skin and 5.8 s of remesh', () => {
    const plan = planOf(4_123_136, 143_168, true, SPEED)
    expect(Math.abs(plan.skin / 1250 - 1)).toBeLessThan(0.15)
    expect(Math.abs(plan.remesh / 5760 - 1)).toBeLessThan(0.15)
    expect(planOf(4_123_136, 143_168, false, SPEED).remesh).toBe(0)
  })

  it('learns half way to a measured speed, within a quarter and four times the default', () => {
    expect(learn(SPEED, 'remesh', 100_000, 8000).remesh).toBeCloseTo((0.04 + 0.08) / 2)
    expect(learn(SPEED, 'remesh', 100, 1e9).remesh).toBeCloseTo((0.04 + 0.16) / 2)
    expect(learn(SPEED, 'skin', 1e9, 1).skin / ((0.0003 + 0.000075) / 2)).toBeCloseTo(1)
    expect(learn(SPEED, 'skin', 0, 5)).toBe(SPEED)
    expect(learn(SPEED, 'skin', 1e6, 500).remesh).toBe(SPEED.remesh)
    expect(learn(SPEED, 'skin', 1e6, 500).skin / ((0.0003 + 0.0005) / 2)).toBeCloseTo(1)
  })

  it('moves forward through both steps, waits at 95 % of a step that runs over, and ends near 1', () => {
    const plan = { skin: 2000, remesh: 14000 }
    expect(progressOf(1000, plan, null)).toEqual({ done: 1000 / 16000, left: 15, step: 'skin' })
    const over = progressOf(5000, plan, null)
    expect(over.done).toBeCloseTo(1900 / 16000)
    expect(over.left).toBeGreaterThan(14)
    // The skin took 3 s, longer than planned: the remesh counts from there.
    const r = progressOf(10000, plan, 3000)
    expect(r.step).toBe('remesh')
    expect(r.done).toBeCloseTo(10000 / 17000)
    expect(r.left).toBeCloseTo(7)
    expect(progressOf(60000, plan, 3000).done).toBeCloseTo((3000 + 13300) / 17000)
    expect(progressOf(0, { skin: 0, remesh: 0 }, null).done).toBe(0)
  })

  it('says the time left in steps that don’t flicker', () => {
    expect(timeLeft(0.4)).toBe('almost done')
    expect(timeLeft(7.4)).toBe('about 7 s left')
    expect(timeLeft(13)).toBe('about 15 s left')
    expect(timeLeft(95)).toBe('about 2 min left')
  })
})
