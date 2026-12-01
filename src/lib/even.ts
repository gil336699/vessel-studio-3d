// Even remesh (from Remesh Studio): pmp-library's isotropic remeshing, built to WebAssembly, rebuilds a Solid skin's
// triangles evenly at a size, on the skin's own surface. It takes out the grid's staircase of facets without the seams
// a pull onto the exact field made at the trunk's foot. Edges sharper than `sharp` degrees, such as a flat base's rim,
// stay as lines of edges. pmp aims at 3/4 of the size, as it splits any edge longer than 4/3 of its aim.
import createRemeshEngine, { type RemeshModule } from '../engine/remesh.mjs'
import type { MeshData } from './mesh'

let engine: Promise<RemeshModule> | null = null

// The triangle size for a skin built on a grid of spacing v: a little under the spacing, as measured best on Tree mode.
export const evenSize = (v: number) => 0.75 * v

export async function evenRemesh(mesh: MeshData, size: number, sharp = 60, floor: number | null = null): Promise<MeshData> {
  const m = await (engine ??= createRemeshEngine())
  const nv = mesh.positions.length / 3, nf = mesh.indices.length / 3
  const pPos = m._malloc(nv * 24), pIdx = m._malloc(nf * 12), pLock = m._malloc(nv)
  try {
    m.HEAPF64.set(Float64Array.from(mesh.positions), pPos / 8)
    m.HEAPU32.set(mesh.indices, pIdx / 4)
    m.HEAPU8.fill(0, pLock, pLock + nv)
    const code = m._rs_remesh(pPos, nv, pIdx, nf, pLock, sharp, size * 0.75, 10, 1, Math.max(50_000, 8 * nv), 0)
    if (code !== 0) throw new Error(`The even remesh stopped: ${m.UTF8ToString(m._rs_error())}`)
    const n2 = m._rs_vertex_count(), f2 = m._rs_face_count()
    const positions = Float32Array.from(m.HEAPF64.subarray(m._rs_positions() / 8, m._rs_positions() / 8 + n2 * 3))
    if (floor !== null) for (let i = 2; i < positions.length; i += 3) if (positions[i] < floor) positions[i] = floor
    return { positions, indices: m.HEAPU32.slice(m._rs_indices() / 4, m._rs_indices() / 4 + f2 * 3) }
  } finally { m._free(pPos); m._free(pIdx); m._free(pLock) }
}
