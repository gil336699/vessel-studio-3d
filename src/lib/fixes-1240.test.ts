// Problems found in the QA of 31 Dec 2026 (live 1.23.9).
import { describe, expect, it, vi } from 'vitest'
import { builtInModel, rootRequests, undone, type Design } from './design'
import { jobRunner, NOT_LOADED, type JobWorker } from './jobs'
import { drawnLength, pinched, printReport } from './print'
import { DEFAULTS } from './settings'

vi.mock('../engine/remesh.mjs', () => {
  let tries = 0
  return { default: () => (++tries === 1 ? Promise.reject(new Error('both async and sync fetching of the wasm failed')) : Promise.reject(new Error(`asked again, ${tries}`))), tries: () => tries }
})

describe('a file the site no longer has', () => {
  it('fails the job with what to do, and the next job makes a fresh worker instead of waiting for good', async () => {
    const made: JobWorker[] = []
    const run = jobRunner<{ id: number }>(() => { const w: JobWorker = { postMessage: () => {}, onmessage: null, onerror: null, terminate: () => {} }; made.push(w); return w })
    const first = run({ id: 1 }).catch((e: Error) => e.message)
    made[0].onerror?.({} as ErrorEvent)
    expect(await first).toBe(NOT_LOADED)
    const second = run({ id: 2 })
    expect(made.length).toBe(2)
    made[1].onmessage?.({ data: { id: 2 } } as MessageEvent)
    expect(await second).toEqual({ id: 2 })
  })

  it('asks for Even remesh’s engine again after it didn’t load', async () => {
    const { evenRemesh } = await import('./even'), engine = await import('../engine/remesh.mjs') as unknown as { tries: () => number }
    const mesh = { positions: new Float32Array(9), indices: new Uint32Array(3) }
    for (let i = 1; i <= 2; i++) { await expect(evenRemesh(mesh, 1)).rejects.toThrow(NOT_LOADED); expect(engine.tries()).toBe(i) }
  })
})

describe('Undo', () => {
  it('of a change of looks made while veins grew keeps the veins grown since', () => {
    const model = builtInModel('lens'), growth = (step: number) => ({ step }) as unknown as Design['growth']
    const before: Design = { settings: DEFAULTS, model, roots: rootRequests(model.mesh, 'ends', 'inside', 1), attractors: null, placedFor: '', growth: growth(10) }
    const later: Design = { ...before, settings: { ...DEFAULTS, showAttractors: true }, growth: growth(90) }
    const back = undone({ ...before, looksOnly: true }, later)
    expect(back.growth!.step).toBe(90)
    expect(back.settings.showAttractors).toBe(false)
    expect(back.looksOnly).toBeUndefined()
    // Any other change goes back to the veins as they were.
    expect(undone(before, later)).toBe(before)
  })
})

describe('Measurements', () => {
  // A tube along x from a flat entry point, 10 mm long and 2 mm in radius.
  const segs = [0, 0, 0, 10, 0, 0, 2, 2]
  it('give the length of the veins drawn', () => { expect(drawnLength([...segs, ...segs], 1)).toBe(10) })
  it('count the segments the Gap left no width', () => { expect(pinched([...segs, 0, 0, 0, 10, 0, 0, 0, 0.01], 2, 0.8)).toBe(1) })
  it('give the footprint of a tube that ends flat where the root enters', () => {
    expect(printReport(segs, 1, [0, 0])!.width).toBe(14)
    const flat = printReport(segs, 1, [0, 0], null, [0, 0, 0])!
    expect(flat.width).toBe(12)
    expect([flat.depth, flat.height]).toEqual([4, 4])
  })
})
