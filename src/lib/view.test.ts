import { describe, expect, it } from 'vitest'
import { DEFAULTS } from './settings'
import { cleanedView, LINK, shapedView, veinView } from './view'

describe('veinView', () => {
  // Two trees: A is 0 → 1 → 2 (a dead end at 2) and 1 → 3, B is 4 → 5; 3 and 5 met.
  const net = {
    x: [0, 1, 2, 1, 5, 4], y: [0, 0, 0, 1, 1, 1], z: [0, 0, 0, 0, 0, 0],
    parent: [-1, 0, 1, 1, -1, 4], sys: [0, 0, 0, 0, 1, 1], joins: [], links: [3, 5], points: 6,
  }

  it('keeps a root where it is as Resample spaces the points along the curve through it', () => {
    // A root in the middle of a line, with a vein of six segments out each way.
    const x = [0, 1, 2, 3, 4, 5, 6, -1, -2, -3, -4, -5, -6], parent = [-1, 0, 1, 2, 3, 4, 5, 0, 7, 8, 9, 10, 11]
    const line = { x, y: x.map(() => 0), z: x.map(() => 0), parent, sys: x.map(() => 0), joins: [], links: [], points: x.length }
    const s = { ...DEFAULTS, resample: true, spacing: 4, widthRule: 'even' as const }
    const v = shapedView(veinView(line, s), line, s)
    // Each vein: its first and last segment, and one piece between. Without the root kept, one curve of five.
    expect(v.count).toBe(6)
    let atRoot = 0
    for (let o = 0; o < v.segs.length; o += 8) for (const at of [o, o + 3]) if (v.segs[at] === 0 && v.segs[at + 1] === 0) atRoot++
    expect(atRoot).toBe(2)
  })

  it('leaves the curves as they were when Clean up finds nothing to fix, so there is nothing to compare', () => {
    const x = [0, 1, 2, 3, 4, 5, 6], line = { x, y: x.map(() => 0), z: x.map(() => 0), parent: [-1, 0, 1, 2, 3, 4, 5], sys: x.map(() => 0), joins: [], links: [], points: x.length }
    const s = { ...DEFAULTS, clean: true }, v = veinView(line, s), c = cleanedView(v, line, s)
    expect(c.cleaned).toEqual({ duplicates: 0, gaps: 0, short: 0, stubs: 0 })
    expect(c.segs).toBe(v.segs)
    expect(c.original).toBeUndefined()
  })

  it('Join with Trim dead ends leaves out the end that never met the other tree', () => {
    const s = { ...DEFAULTS, systems: 2, coupling: 'join' as const, trim: true }
    const v = veinView(net, s)
    expect(v.keep && Array.from(v.keep)).toEqual([1, 1, 0, 1, 1, 1])
    // Segments 0-1, 1-3, 4-5, and the link 3-5.
    expect(v.count).toBe(4)
    expect(v.system[v.count - 1]).toBe(LINK)
    const untrimmed = veinView(net, { ...s, trim: false })
    expect(untrimmed.count).toBe(5)
  })

  it('puts the grown segments first and counts them, then the loop joins and the joins between trees', () => {
    // A third point grown off 2 closes a loop back to 0.
    const looped = { ...net, joins: [2, 0], parent: [-1, 0, 1, 1, -1, 4] }
    const v = veinView(looped, { ...DEFAULTS, systems: 2, coupling: 'join' as const, trim: false })
    expect(v.grown).toBe(4)
    expect(v.count).toBe(6)
    // Each grown segment ends at its own vein point and starts at that point's parent.
    expect(Array.from(v.segs.subarray(3, 6))).toEqual([1, 0, 0])
    expect(Array.from(v.segs.subarray(v.grown * 8, v.grown * 8 + 6))).toEqual([2, 0, 0, 0, 0, 0])
  })

  it('sizes the veins by MultiPipe’s Node, Strut and End size: knots at forks, struts between, ends at the tips', () => {
    // A trunk 0 → 1 → … → 20 along x, forking at 10 into a second strut up y to 30.
    const xs: number[] = [], ys: number[] = [], parent: number[] = []
    for (let i = 0; i <= 20; i++) { xs.push(i); ys.push(0); parent.push(i - 1) }
    for (let i = 1; i <= 10; i++) { xs.push(10); ys.push(i); parent.push(i === 1 ? 10 : 20 + i - 1) }
    const tree = { x: xs, y: ys, z: xs.map(() => 0), parent, sys: xs.map(() => 0), joins: [], links: [], points: xs.length }
    const s = { ...DEFAULTS, widthRule: 'pipe' as const, nodeSize: 1, strutSize: 0.4, endSize: 0.25 }
    const w = veinView(tree, s).widths
    expect(w[10]).toBeCloseTo(2, 9) // the fork: a node
    for (const tip of [0, 20, 30]) expect(w[tip]).toBeCloseTo(0.5, 9) // open ends (a root counts too)
    // Twice the node's radius from it, a strut has its own size; nearer, it eases out of the knot.
    for (const v of [8, 5, 12, 22, 25]) expect(w[v]).toBeCloseTo(0.8, 9)
    for (const v of [9, 11, 21]) { expect(w[v]).toBeGreaterThan(0.85); expect(w[v]).toBeLessThan(2) }
    // A segment runs from its parent's width to its own, as the tubes are built from them.
    const v = veinView(tree, s), o = 10 * 8 // the segment from 10 to 11
    expect(v.segs[o + 6]).toBeCloseTo(1, 9)
    expect(v.segs[o + 7]).toBeCloseTo(w[11] / 2, 9)
    // A loop with no node or end on it is all strut.
    const ring = { x: [0, 1, 1, 0], y: [0, 0, 1, 1], z: [0, 0, 0, 0], parent: [-1, 0, 1, 2], sys: [0, 0, 0, 0], joins: [3, 0], links: [], points: 4 }
    for (const width of veinView(ring, { ...s, loops: true }).widths) expect(width).toBeCloseTo(0.8, 9)
  })

  it('makes a link as wide as the narrower end it joins', () => {
    const s = { ...DEFAULTS, systems: 2, coupling: 'join' as const, trim: false, tipWidth: 0.5 }
    const v = veinView(net, s)
    const o = (v.count - 1) * 8
    expect(v.segs[o + 6]).toBeCloseTo(0.25, 9)
    expect(v.segs[o + 7]).toBeCloseTo(0.25, 9)
  })
})

describe('veinView before the trees meet', () => {
  it('shows every vein in Join while no tree has met the other yet', () => {
    const net = { x: [0, 1, 2], y: [0, 0, 0], z: [0, 0, 0], parent: [-1, 0, 1], sys: [0, 0, 0], joins: [], links: [], points: 3 }
    const v = veinView(net, { ...DEFAULTS, systems: 2, coupling: 'join' as const, trim: true })
    expect(v.count).toBe(2)
  })
})
