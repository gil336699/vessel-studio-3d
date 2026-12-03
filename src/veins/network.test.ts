// Murray widths with Length taper (veinWidths): a vein narrows a little at every point, and the flows still add up at
// each fork, so Murray's law holds there.
import { describe, expect, it } from 'vitest'
import { veinWidths, type WidthSettings } from './network'
import { DEFAULTS, sanitizeSettings, widthSettings } from '../lib/settings'

// A Y: a trunk from the root up 4 points to a fork, then a branch of 3 points and one of 5 (only the parents matter).
function yFork() {
  const x: number[] = [], y: number[] = [], z: number[] = [], parent: number[] = []
  const add = (px: number, py: number, p: number) => { x.push(px); y.push(py); z.push(0); parent.push(p); return x.length - 1 }
  let v = add(0, 0, -1)
  const trunk = [v]
  for (let k = 1; k <= 4; k++) trunk.push(v = add(0, k, v))
  const fork = v, left = [fork], right = [fork]
  for (let k = 1; k <= 3; k++) left.push(add(-k, 4 + k, left[left.length - 1]))
  for (let k = 1; k <= 5; k++) right.push(add(k, 4 + k, right[right.length - 1]))
  return { parent, n: x.length, fork, trunk, left, right }
}
const murray: WidthSettings = { rule: 'murray', tip: 0.5, max: 100, exponent: 2.5 }

describe('Length taper', () => {
  it('keeps a vein one width from fork to fork when it is off', () => {
    const t = yFork(), w = veinWidths(t.parent, t.n, { ...murray, perSegment: 0 })
    expect(new Set(t.trunk.slice(1).map(v => w[v].toFixed(9))).size).toBe(1)
    expect(new Set(t.right.slice(1).map(v => w[v].toFixed(9))).size).toBe(1)
  })

  it('narrows a vein a little at every point toward its tip, which keeps the tip width', () => {
    const t = yFork(), w = veinWidths(t.parent, t.n, { ...murray, perSegment: 0.5 })
    for (const path of [t.trunk, t.left, t.right]) for (let k = 1; k + 1 < path.length; k++) expect(w[path[k + 1]]).toBeLessThan(w[path[k]])
    expect(w[t.left[t.left.length - 1]]).toBeCloseTo(murray.tip, 12)
    expect(w[t.right[t.right.length - 1]]).toBeCloseTo(murray.tip, 12)
  })

  it('keeps Murray’s law at a fork: the flows add up, each child’s first segment included', () => {
    const t = yFork(), perSegment = 0.5, n = murray.exponent, w = veinWidths(t.parent, t.n, { ...murray, perSegment })
    const flow = (v: number) => (w[v] / murray.tip) ** n
    const children = [t.left[1], t.right[1]]
    expect(flow(t.fork)).toBeCloseTo(children.reduce((s, c) => s + flow(c) + perSegment, 0), 9)
  })

  it('counts segments, not millimetres: Segment length changed after growing leaves the widths alone', () => {
    const at = (segment: number) => widthSettings(sanitizeSettings({ ...DEFAULTS, lengthTaper: 0.2, segment }))
    expect(at(2)).toEqual(at(1))
    // The trunk's first point feeds 2 ends and 11 segments beyond it.
    const t = yFork(), w = veinWidths(t.parent, t.n, { ...murray, perSegment: 0.5 })
    expect(w[t.trunk[1]]).toBeCloseTo(murray.tip * (2 + 0.5 * 11) ** (1 / murray.exponent), 9)
  })
})
