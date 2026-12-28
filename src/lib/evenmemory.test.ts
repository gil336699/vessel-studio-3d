// Even remesh's memory. At Finest, Surface vessels at 600 attractors make a skin of 1.97 million triangles, and until
// 1.23.9 the engine needed more than its 2 GB for it: "std::bad_alloc" was all the app said. The grid's budget
// (MAX_SAMPLES in tubes.ts) lets real designs through at up to about 2.3 million, and the densest of 400 random shapes came
// to 2.9 million, so the engine must take less than 2 GB ÷ 3 million for each. Kept apart from even.test.ts, as an engine
// never gives memory back: this file starts with a fresh one.
import { afterEach, describe, expect, it, vi } from 'vitest'
import createRemeshEngine from '../engine/remesh.mjs'
import { evenRemesh, evenSize, evenSkin } from './even'
import { fingerprint } from './fingerprint.testing'
import { buildSkins } from './skin'

const segs = Float64Array.from([-12, 0, 0, 0, 0, 0, 0.8, 0.8, 0, 0, 0, 12, 0, 0, 0.8, 0.8, 0, 0, 0, 8, 8, 0, 0.8, 0.8, 0, 0, 0, 0, 0, 14, 1.2, 0.8])
const { parts: [skin], voxel } = buildSkins('voxel', [{ name: '', color: '', segs }], 7, 1)
const triangles = skin.indices.length / 3

afterEach(() => vi.restoreAllMocks())

describe('even remesh’s memory', () => {
  it('is small enough for the largest skin the app can make to fit the engine’s 2 GB', async () => {
    // Big enough that the engine's fixed start (about 20 MB) and its growing a fifth at a time don't count for much.
    const { parts: [big], voxel: v } = buildSkins('voxel', [{ name: '', color: '', segs }], 13, 1), nf = big.indices.length / 3
    const m = await createRemeshEngine(), nv = big.positions.length / 3
    const pos = m._malloc(nv * 24), idx = m._malloc(nf * 12), lock = m._malloc(nv)
    m.HEAPF64.set(big.positions, pos / 8); m.HEAPU32.set(big.indices, idx / 4); m.HEAPU8.fill(0, lock, lock + nv)
    // One pass: the most memory is needed at the end of the first one's splitting.
    expect(m._rs_remesh(pos, nv, idx, nf, lock, 60, evenSize(v) * 0.75, 1, 1, 8 * nv, 0)).toBe(0)
    expect(nf).toBeGreaterThan(150_000)
    // 2 GB over 3 million triangles is 716 bytes each. 1.23.9's engine takes 673 here, 1.23.8's took 1,478.
    expect(m.HEAPU8.length / nf).toBeLessThan(2 ** 31 / 3e6)
  })

  it('says in plain words when there isn’t enough memory, and works again when there is', async () => {
    // A browser with nothing left to give refuses to grow the engine's memory.
    const grow = vi.spyOn(WebAssembly.Memory.prototype, 'grow').mockImplementation(() => { throw new RangeError('WebAssembly.Memory.grow(): Unable to grow instance memory') })
    const said = `There isn’t enough memory here to even out its ${triangles.toLocaleString('en-US')} triangles. Choose a lower Detail, or turn Even remesh off.`
    await expect(evenSkin(skin, segs, voxel)).rejects.toThrow(said)
    expect(grow).toHaveBeenCalled()
    grow.mockRestore()
    const after = fingerprint(await evenRemesh(skin, evenSize(voxel)))
    expect(fingerprint(await evenRemesh(skin, evenSize(voxel)))).toBe(after)
    vi.resetModules()
    expect(fingerprint(await (await import('./even')).evenRemesh(skin, evenSize(voxel)))).toBe(after)
  })

  it('says the same when the browser has no room for an array', async () => {
    const full = { ...skin, get positions(): Float32Array<ArrayBuffer> { throw new RangeError('Array buffer allocation failed') } }
    await expect(evenSkin(full, segs, voxel)).rejects.toThrow(/^There isn’t enough memory here to even out its [\d,]+ triangles\. Choose a lower Detail, or turn Even remesh off\.$/)
  })
})
