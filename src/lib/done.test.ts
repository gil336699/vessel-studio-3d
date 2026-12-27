import { describe, expect, it } from 'vitest'
import { doneText, NO_ROOTS, type DoneCounts } from './done'

const at = (c: Partial<DoneCounts>): DoneCounts => ({ left: 0, total: 3000, missed: 0, rootless: 0, several: false, rise: 0, ...c })

describe('what the status says once growth stops', () => {
  it('says every attractor is reached only when they are', () => {
    expect(doneText('reached', at({}))).toBe('Done: every attractor is reached.')
    // Wide tubes: with Node size 2 a quarter of Organ vessels' attractors had no vein near them, and it said the above.
    expect(doneText('reached', at({ missed: 749 }))).toBe('Done, but 749 of 3,000 attractors have no vein near them: thinner veins would reach more.')
    expect(doneText('stalled', at({ left: 7, missed: 1008 }))).toMatch(/^Done, but 1,008 of 3,000 attractors have no vein near them/)
    expect(doneText('reached', at({ missed: 13 }))).toBe('Done: all but 13 of 3,000 attractors are reached; no vein has room or a clear path to the rest.')
    expect(doneText('stalled', at({ left: 6, missed: 10 }))).toMatch(/all but 16 of 3,000/)
  })

  it('says as before why growth stopped short', () => {
    expect(doneText('stalled', at({ left: 6 }))).toBe('Done: all but 6 of 3,000 attractors are reached; no vein has a clear path to the rest.')
    expect(doneText('stalled', at({ left: 500 }))).toMatch(/^Stopped: 500 of 3,000 attractors can’t be reached from here/)
    expect(doneText('stalled', at({ left: 2000 }))).toMatch(/^Stopped early: 2,000/)
    expect(doneText('stalled', at({ left: 500, rise: 45 }))).toMatch(/climbing at 45° or steeper/)
    expect(doneText('stalled', at({ left: 500, rootless: 500, several: true }))).toMatch(/all 500 attractors left are on a part of the model with no root of their system/)
    expect(doneText('out-of-reach', at({ left: 9 }))).toMatch(/beyond the attraction distance/)
    expect(doneText('cap', at({ left: 9 }))).toMatch(/limit of 400,000/)
    expect(doneText('empty', at({}))).toBe(NO_ROOTS)
  })
})
