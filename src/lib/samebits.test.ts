// The remesh engine's speed-ups (1.23.6) must not change a single bit of a mesh. These fingerprints come from the engine
// before them (1.23.5's); the shapes are in bitShapes.testing.ts. The engine of 1.23.6 and 1.23.7 fails 20 of the 35: its
// quick search for the nearest triangle relied on needles' planes and distances, which are mostly rounding. The guard is
// search_near in src/engine/pmp-remesh.patch, with its rule for when the quick answer is sure to be pmp's own. Checked with
// 14 engines broken on purpose: 11 fail here. The other three (part of the tree skipped, and two of the rule's safety nets
// left out) gave the same mesh on every shape tried; those rules stay, as nothing proves they aren't needed.
//
// If a change is meant to alter remeshes (a new pmp, another number of passes), take new fingerprints: the test prints them.
import { describe, expect, it } from 'vitest'
import createRemeshEngine from '../engine/remesh.mjs'
import { bitCase, type BitCase } from './bitShapes.testing'
import { evenRemesh } from './even'
import { fingerprint, fnv } from './fingerprint.testing'

// seed: triangles and fingerprint, by how flat the shapes' needles are. Each is there because 1.23.6's engine, or one
// broken in the way its line says, gives another mesh.
const BEFORE: [why: string, thin: number, Record<number, string>][] = [
  ['ties: another triangle is as near', 0, { 2: '270 592d1c3c', 24: '288 ca932a93', 36: '1264 2aedcc29', 41: '500 30edf74a', 54: '750 8d486019', 56: '1018 e673044c', 180: '296 41f89190', 363: '500 4d2a8b5b', 433: '224 1114588a', 471: '552 8ff3fa8c' }],
  ['its part of the search tree too small', 0, { 1973: '3882 90634500' }],
  ['ties beside needles', 1e-9, { 1: '838 ec36ebe9', 103: '536 1da2b40d', 136: '1292 f5d694f4', 177: '634 7136523e', 1108: '1614 e282f293' }],
  ['needles, where 1.23.6 went wrong', 1e-9, { 6: '824 45099860', 39: '1104 181ecf35', 56: '872 a198cc63', 73: '488 12456f64', 89: '418 edbb8cb1', 219: '1118 f832cb60', 267: '1008 0ad0c9ea' }],
  ['flatter needles, where 1.23.6 went wrong', 1e-11, { 6: '824 745a8de1', 8: '382 69f140b9', 12: '390 60223c2c', 14: '380 3650cc0d', 29: '326 bb294ce3', 83: '570 a808ac22', 89: '418 0a0c1b8c', 106: '724 9d9d36cb' }],
  ['needles in single precision, as the app sends them', 1e-9, { 301: '2042 c99cffad', 668: '732 6a54b212', 1137: '1804 48f6a46e', 1159: '1600 2794d448' }],
]

const engine = await createRemeshEngine()

// Every bit the engine gives: its points in double precision, its triangles, and which points are the shape's own.
function bits({ positions, indices, lock, cad, sharp, aim }: BitCase) {
  const m = engine, nv = positions.length / 3, nf = indices.length / 3
  const pPos = m._malloc(nv * 24), pIdx = m._malloc(nf * 12), pLock = m._malloc(nv), pCad = cad ? m._malloc(nf * 4) : 0
  try {
    m.HEAPF64.set(positions, pPos / 8); m.HEAPU32.set(indices, pIdx / 4); m.HEAPU8.set(lock, pLock)
    if (cad) m.HEAP32.set(cad, pCad / 4)
    const code = m._rs_remesh(pPos, nv, pIdx, nf, pLock, sharp, aim, 10, 1, Math.max(50_000, 8 * nv), pCad)
    if (code) return m.UTF8ToString(m._rs_error())
    const n = m._rs_vertex_count(), f = m._rs_face_count(), P = m._rs_positions() / 8, I = m._rs_indices() / 4, S = m._rs_sources() / 4
    return `${f} ${fnv(m.HEAPF64.subarray(P, P + n * 3), m.HEAPU32.subarray(I, I + f * 3), m.HEAP32.subarray(S, S + n))}`
  } finally { m._free(pPos); m._free(pIdx); m._free(pLock); if (pCad) m._free(pCad) }
}

describe('the same mesh as before the remesh engine was sped up (1.23.5), to the bit', () => {
  it.each(BEFORE)('%s (needles %s flat)', (_, thin, seeds) => {
    const now = Object.fromEntries(Object.keys(seeds).map(seed => [seed, bits(bitCase(Number(seed), thin))]))
    expect(now).toEqual(seeds)
  })

  it('gives the same again, last to first: nothing is carried from one remesh to the next', () => {
    for (const [, thin, seeds] of [...BEFORE].reverse()) for (const [seed, was] of Object.entries(seeds).reverse()) expect(`${seed}: ${bits(bitCase(Number(seed), thin))}`).toBe(`${seed}: ${was}`)
  })

  it('and as the app asks for it, on a slab with needles, where 1.23.6 and 1.23.7 gave another surface', async () => {
    const { positions, indices, aim } = bitCase(668, 1e-9)
    expect(fingerprint(await evenRemesh({ positions: Float32Array.from(positions), indices: Uint32Array.from(indices) }, aim / 0.75))).toBe('732:dc6566c5')
  })
})
