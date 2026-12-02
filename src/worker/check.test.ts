import { describe, expect, it } from 'vitest'
import { checkCurves } from '../lib/check'
import type { CurveSegs } from '../lib/curves'
import { answer } from './check'

// A vein with a twig one segment long near its middle: a stub.
const segs = (): CurveSegs => {
  const s: number[] = []
  for (let i = 0; i < 10; i++) s.push(i, 0, 0, i + 1, 0, 0, 0.5, 0.5)
  s.push(5, 0, 0, 5, 0.6, 0, 0.5, 0.5)
  return { segs: Float64Array.from(s), system: new Uint8Array(s.length / 8), count: s.length / 8, grown: s.length / 8, roots: 0 }
}

describe('the curve check’s worker', () => {
  it('answers a job with the check the page would have made, by its id', () => {
    const reply = answer({ id: 7, input: segs(), pinned: [0, 0, 0] })
    expect(reply).toEqual({ id: 7, ok: true, result: checkCurves(segs(), [0, 0, 0]) })
    expect(reply.ok && reply.result.counts.stub).toBe(1)
  })

  it('answers a job it can’t check with why, rather than stopping', () => {
    const reply = answer({ id: 8, input: { ...segs(), segs: undefined as unknown as Float64Array }, pinned: [] })
    expect(reply.id).toBe(8)
    expect(reply.ok).toBe(false)
    expect(!reply.ok && reply.message.length).toBeGreaterThan(0)
  })
})
