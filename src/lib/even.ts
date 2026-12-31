// Even remesh (from Remesh Studio): pmp-library's isotropic remeshing, built to WebAssembly, rebuilds a Solid skin's
// triangles evenly at a size, on the skin's own surface. It takes out the grid's staircase of facets without the seams
// a pull onto the exact field made at the trunk's foot. Edges sharper than `sharp` degrees, such as a flat base's rim,
// stay as lines of edges. pmp aims at 3/4 of the size, as it splits any edge longer than 4/3 of its aim.
import createRemeshEngine, { type RemeshModule } from '../engine/remesh.mjs'
import { count } from './format'
import { NOT_LOADED } from './jobs'
import type { MeshData } from './mesh'
import { snapToTubes } from './snap'

let engine: Promise<RemeshModule> | null = null

// The triangle size for a skin built on a grid of spacing v: a little under the spacing, as measured best on Tree mode.
export const evenSize = (v: number) => 0.75 * v

// Not enough memory, with what to change. The engine needs about 0.65 kB a triangle, up to 2 GB in all: enough for any skin
// the grid's budget lets through (lib/tubes), but a phone, or a browser with much else open, may have less to give.
const outOfMemory = (triangles: number) => new Error(`There isn’t enough memory here to even out its ${count(triangles)} triangles. Choose a lower Detail, or turn Even remesh off.`)
// The engine's own number for it (src/engine/remesh.cpp).
const NO_MEMORY = 5

// floor: the flat base's height. Its rim's corners stay where they are and its edge stays a line, however shallow the
// angle there: smoothed as the rest is, the rim drew in by a quarter of the grid spacing, and its edge turned ragged.
export async function evenRemesh(mesh: MeshData, size: number, sharp = 60, floor: number | null = null): Promise<MeshData> {
  // One that didn't load is asked for again the next time.
  const m = await (engine ??= createRemeshEngine()).catch(() => { engine = null; throw new Error(NOT_LOADED) })
  const P = mesh.positions, I = mesh.indices, nv = P.length / 3, nf = I.length / 3
  const pPos = m._malloc(nv * 24), pIdx = m._malloc(nf * 12), pLock = m._malloc(nv), pFace = floor === null ? 0 : m._malloc(nf * 4)
  try {
    if (!pPos || !pIdx || !pLock || (floor !== null && !pFace)) throw outOfMemory(nf)
    m.HEAPF64.set(Float64Array.from(P), pPos / 8)
    m.HEAPU32.set(I, pIdx / 4)
    m.HEAPU8.fill(0, pLock, pLock + nv)
    // The engine keeps the border between faces of different numbers as a sharp line, and points marked 2 as its corners.
    // Of two corners a third of the size apart or less, one is left free, so the engine can join them.
    if (floor !== null) {
      const close: [number, number][] = []
      for (let f = 0; f < nf; f++) {
        const on = [I[f * 3], I[f * 3 + 1], I[f * 3 + 2]].filter(i => P[i * 3 + 2] <= floor + 1e-6)
        m.HEAP32[pFace / 4 + f] = on.length === 3 ? 1 : 0
        if (on.length === 3) continue
        for (const i of on) m.HEAPU8[pLock + i] = 2
        if (on.length === 2 && Math.hypot(P[on[0] * 3] - P[on[1] * 3], P[on[0] * 3 + 1] - P[on[1] * 3 + 1]) < size / 3) close.push([on[0], on[1]])
      }
      for (const [a, b] of close) if (m.HEAPU8[pLock + a]) m.HEAPU8[pLock + b] = 0
    }
    const code = m._rs_remesh(pPos, nv, pIdx, nf, pLock, sharp, size * 0.75, 10, 1, Math.max(50_000, 8 * nv), pFace)
    if (code === NO_MEMORY) throw outOfMemory(nf)
    if (code !== 0) throw new Error(`The even remesh stopped: ${m.UTF8ToString(m._rs_error())}`)
    const n2 = m._rs_vertex_count(), f2 = m._rs_face_count()
    const positions = Float32Array.from(m.HEAPF64.subarray(m._rs_positions() / 8, m._rs_positions() / 8 + n2 * 3))
    if (floor !== null) for (let i = 2; i < positions.length; i += 3) if (positions[i] < floor) positions[i] = floor
    return { positions, indices: m.HEAPU32.slice(m._rs_indices() / 4, m._rs_indices() / 4 + f2 * 3) }
  } finally { m._free(pPos); m._free(pIdx); m._free(pLock); if (pFace) m._free(pFace) }
}

// A Solid skin, as Even remesh gives it: snapped onto the tubes' true surface away from joints, its triangles rebuilt
// evenly on it. A flat base's rim goes onto the tubes' outline before the rebuild, so its triangles are laid out from
// there, and again after it, for the new corners between.
export async function evenSkin(mesh: MeshData, segs: Float64Array, voxel: number, blend = 0, floor: number | null = null): Promise<MeshData> {
  try {
    const walls = snapToTubes(mesh, segs, voxel, blend, floor), ready = snapToTubes(walls, segs, voxel, blend, floor, 'rim')
    return snapToTubes(await evenRemesh(ready, evenSize(voxel), 60, floor), segs, voxel, blend, floor, 'rim')
  } catch (error) {
    // What a browser throws when it has no room for an array: "Array buffer allocation failed", and the like.
    throw error instanceof RangeError ? outOfMemory(mesh.indices.length / 3) : error
  }
}
