// Two triangles back to back on the same three points enclose nothing. Until 1.23.8 the remesh engine split a pair's long
// edges, which joined the new point to the pair's third point by two edges. Asked as the app asks, it then finished with
// edges shared by four triangles; with sharp edges off, which the app never asks for, it could hang or read outside its
// memory. The fix is in split_long_edges in src/engine/pmp-remesh.patch (Remesh Studio 1.14.3's). No surface the app made
// in the checks has such a pair. The engines of 1.23.5 to 1.23.7 fail 10 of these 11: they never split the shortest pair.
import { Worker } from 'node:worker_threads'
import { describe, expect, it } from 'vitest'
import { ball } from './bitShapes.testing'
import { evenRemesh } from './even'
import type { MeshData } from './mesh'

type Case = { positions: Float64Array; indices: Uint32Array; sharp: number }
type Result = { positions: ArrayLike<number>; indices: Uint32Array } | string
const SIZE = 5, LIMIT = 15, WAIT = 120_000

// The engine in a thread of its own: nothing in this one could stop it if it hung, and the whole run would stand still.
const THREAD = `
const { parentPort, workerData: { engine, aim, cases } } = require('node:worker_threads')
import(engine).then(async ({ default: create }) => {
  const m = await create()
  for (const { positions, indices, sharp } of cases) {
    parentPort.postMessage('started')
    const nv = positions.length / 3, nf = indices.length / 3, pPos = m._malloc(nv * 24), pIdx = m._malloc(nf * 12), pLock = m._malloc(nv)
    m.HEAPF64.set(positions, pPos / 8); m.HEAPU32.set(indices, pIdx / 4); m.HEAPU8.fill(0, pLock, pLock + nv)
    const code = m._rs_remesh(pPos, nv, pIdx, nf, pLock, sharp, aim, 10, 1, 50000, 0), P = m._rs_positions() / 8, I = m._rs_indices() / 4
    parentPort.postMessage({ result: code ? m.UTF8ToString(m._rs_error()) : { positions: m.HEAPF64.slice(P, P + 3 * m._rs_vertex_count()), indices: m.HEAPU32.slice(I, I + 3 * m._rs_face_count()) } })
    m._free(pPos); m._free(pIdx); m._free(pLock)
  }
}).catch(e => parentPort.postMessage({ crash: e.message }))`

// Each case's mesh, or why there is none. After a hang or a crash, the cases left aren't run.
function apart(cases: Case[]): Promise<Result[]> {
  return new Promise((resolve, reject) => {
    const workerData = { engine: new URL('../engine/remesh.mjs', import.meta.url).href, aim: 0.75 * SIZE, cases }
    const out: Result[] = [], thread = new Worker(THREAD, { eval: true, workerData })
    let limit: ReturnType<typeof setTimeout> | undefined
    const end = (last?: string) => { if (last) out.push(last); void thread.terminate().then(() => resolve(out)) }
    thread.on('error', reject)
    thread.on('message', (m: 'started' | { result: Result } | { crash: string }) => {
      clearTimeout(limit)
      if (m === 'started') limit = setTimeout(() => end('hung'), LIMIT * 1000)
      else if ('crash' in m) end(`crashed: ${m.crash}`)
      else if (out.push(m.result) === cases.length) end()
    })
  })
}

// A pair so many triangle sizes long, its third point at x and y of that length; beside a ball, or alone.
function pair(sizes: number, [x, y]: [number, number], sharp: number, beside = false): Case {
  const a = SIZE * sizes, P = [100, 0, 0, 100 + a, 0, 0, 100 + x * a, y * a, 0], I = [0, 1, 2, 0, 2, 1]
  if (beside) { const b = ball(20, 3); P.push(...b.positions); I.push(...Array.from(b.indices, v => v + 3)) }
  return { positions: Float64Array.from(P), indices: Uint32Array.from(I), sharp }
}

// What a mesh has: triangles, pairs, and what a sound one has none of.
function look(m: Result) {
  if (typeof m === 'string') return m
  const edges = new Map<string, number>(), faces = new Map<string, number>(), used = new Set(m.indices)
  const add = (to: Map<string, number>, points: number[]) => { const key = points.sort((a, b) => a - b).join(); to.set(key, (to.get(key) ?? 0) + 1) }
  for (let f = 0; f < m.indices.length; f += 3) {
    const [a, b, c] = m.indices.subarray(f, f + 3)
    add(faces, [a, b, c]); add(edges, [a, b]); add(edges, [b, c]); add(edges, [c, a])
  }
  return { triangles: m.indices.length / 3, pairs: [...faces.values()].filter(n => n > 1).length, badEdges: [...edges.values()].filter(n => n !== 2).length, loosePoints: m.positions.length / 3 - used.size }
}
const whole = (triangles: number) => ({ triangles, pairs: 1, badEdges: 0, loosePoints: 0 })

describe('two triangles back to back come through the even remesh as they are', () => {
  it.each([0.6, 1.2, 2, 6])('%s triangle sizes long, as the app asks: alone, and beside a ball', async sizes => {
    expect((await apart([pair(sizes, [0.4, 0.9], 60), pair(sizes, [0.4, 0.9], 60, true)])).map(look)).toEqual([whole(2), whole(962)])
  }, WAIT)

  // These three hung.
  it.each<[number, [number, number]]>([[1.2, [0.5, 0.2]], [2, [0.5, 0.2]], [2.2, [0.1, 0.5]]])('%s sizes long with its third point at %s, sharp edges off', async (sizes, third) => {
    expect((await apart([pair(sizes, third, 0)])).map(look)).toEqual([whole(2)])
  }, WAIT)

  it('one after another in the same engine, twice over, the same both times', async () => {
    const cases = [1.2, 2, 6].flatMap(sizes => [pair(sizes, [0.4, 0.9], 60, true), pair(sizes, [0.5, 0.2], 0)])
    const out = await apart([...cases, ...cases])
    expect(out.map(look)).toEqual([...cases, ...cases].map(c => whole(c.indices.length > 6 ? 962 : 2)))
    expect(out.slice(cases.length)).toEqual(out.slice(0, cases.length))
  }, WAIT)

  it.each([1.2, 2, 6])('%s sizes long, beside a ball, through the app’s own evenRemesh', async sizes => {
    const { positions, indices } = pair(sizes, [0.4, 0.9], 60, true), mesh: MeshData = { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) }
    expect(look(await evenRemesh(mesh, SIZE))).toEqual(whole(962))
  })
})
