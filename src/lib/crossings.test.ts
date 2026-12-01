import { describe, expect, it } from 'vitest'
import { pipeNet, skinNet } from './subd'
import { selfCrossings } from './crossings'

// Veins as segments that share their end points exactly.
function veins(lines: [number[], number[], number][], n = 6): Float64Array {
  const s: number[] = []
  for (const [a, b, r] of lines) for (let i = 0; i < n; i++) {
    const p = a.map((x, d) => x + ((b[d] - x) * i) / n), q = a.map((x, d) => x + ((b[d] - x) * (i + 1)) / n)
    s.push(...p, ...q, r, r)
  }
  return Float64Array.from(s)
}

describe('where a surface crosses itself', () => {
  it('finds none on a closed fork, and the pairs where two tubes pass through each other', () => {
    const y = skinNet(pipeNet(veins([[[0, 0, 0], [0, 0, 60], 5], [[0, 0, 60], [-40, 0, 100], 4], [[0, 0, 60], [40, 5, 105], 4]])).net, 2)
    expect(selfCrossings(y).pairs).toBe(0)
    const x = skinNet(pipeNet(veins([[[-30, 0, 0], [30, 0, 0], 4], [[0, -30, 1], [0, 30, 1], 4]])).net, 2)
    const found = selfCrossings(x, { keep: true })
    expect(found.pairs).toBeGreaterThan(50)
    expect(found.list!.length).toBe(2 * found.pairs)
    // Every pair is two triangles with no corner in common, both listed as crossing.
    for (let i = 0; i < found.list!.length; i += 2) {
      const a = found.list![i], b = found.list![i + 1], A = [0, 1, 2].map(k => x.indices[a * 3 + k]), B = [0, 1, 2].map(k => x.indices[b * 3 + k])
      expect(A.some(v => B.includes(v))).toBe(false)
      expect(found.triangles.includes(a) && found.triangles.includes(b)).toBe(true)
    }
  })

  it('counts only crossings inside one piece when asked: two tubes through each other are two pieces', () => {
    const x = skinNet(pipeNet(veins([[[-30, 0, 0], [30, 0, 0], 4], [[0, -30, 1], [0, 30, 1], 4]])).net, 2)
    expect(selfCrossings(x).pairs).toBeGreaterThan(0)
    expect(selfCrossings(x, { withinPieces: true }).pairs).toBe(0)
  })
})
