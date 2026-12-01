// The export worker: builds the tubes to print off the page (lib/skin), as it can take many seconds for a big network,
// and the Smooth tubes' SubD net for other apps.
import { buildSkins, type SkinInput, type SkinPart, type TubeStyle } from '../lib/skin'
import { pipeNet } from '../lib/subd'
import { evenRemesh, evenSize } from '../lib/even'
import { snapToTubes } from '../lib/snap'
import { edgeProblems } from '../lib/mesh'

export type { TubeStyle }
// floor: a flat base at this height, or null for none; blend: Solid tubes' fillets, or 0.
export type SkinJob = { id: number; kind: 'skin'; style: TubeStyle; parts: SkinInput[]; perTip: number; levels: number; floor: number | null; blend: number; smooth: number; even: boolean }
export type NetJob = { id: number; kind: 'net'; parts: SkinInput[] }
export type NetPart = { name: string; positions: Float64Array<ArrayBuffer>; quads: Uint32Array<ArrayBuffer> }
export type SkinResult =
  // levels: how many times Smooth tubes were subdivided, fewer than asked if that would pass the triangle budget.
  | { id: number; ok: true; kind: 'skin'; style: TubeStyle; parts: SkinPart[]; voxel: number; tipLimited: boolean; levels: number; ms: number }
  | { id: number; ok: true; kind: 'net'; nets: NetPart[]; ms: number }
  | { id: number; ok: false; message: string }

const scope = self as unknown as { postMessage: (message: unknown, transfer: Transferable[]) => void; onmessage: ((event: MessageEvent<SkinJob | NetJob>) => void) | null }
scope.onmessage = async ({ data }) => {
  const t0 = performance.now()
  try {
    if (data.kind === 'net') {
      const nets: NetPart[] = data.parts.map(p => {
        const { net } = pipeNet(p.segs)
        return { name: p.name, positions: net.positions as Float64Array<ArrayBuffer>, quads: net.quads as Uint32Array<ArrayBuffer> }
      })
      const result: SkinResult = { id: data.id, ok: true, kind: 'net', nets, ms: performance.now() - t0 }
      scope.postMessage(result, nets.flatMap(n => [n.positions.buffer, n.quads.buffer]))
      return
    }
    const built = buildSkins(data.style, data.parts, data.perTip, data.levels, data.floor, data.blend, data.smooth)
    const { voxel, tipLimited, levels } = built
    let parts = built.parts
    // Even remesh, for Solid tubes: the skin snapped onto the tubes' true surface away from joints, its triangles rebuilt
    // evenly on it, then the flat base's rim snapped onto the tubes' outline.
    if (data.even && data.style === 'voxel') parts = await Promise.all(parts.map(async (p, i) => {
      const segs = data.parts[i].segs
      const m = snapToTubes(await evenRemesh(snapToTubes(p, segs, voxel, data.blend, data.floor), evenSize(voxel), 60, data.floor), segs, voxel, data.blend, data.floor, 'rim')
      return { ...p, positions: m.positions as Float32Array<ArrayBuffer>, indices: m.indices as Uint32Array<ArrayBuffer>, problems: edgeProblems(m.indices) }
    }))
    const result: SkinResult = { id: data.id, ok: true, kind: 'skin', style: data.style, parts, voxel, tipLimited, levels, ms: performance.now() - t0 }
    scope.postMessage(result, parts.flatMap(p => [p.positions.buffer, p.indices.buffer]))
  } catch (error) {
    scope.postMessage({ id: data.id, ok: false, message: error instanceof Error ? error.message : String(error) } satisfies SkinResult, [])
  }
}
