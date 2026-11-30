// The export worker: builds the tube skin off the page, as it can take many seconds for a big network. Smooth tubes
// are SubD pipes (lib/subd): a quad net round the veins, subdivided. Solid tubes are the voxel skin (lib/tubes): every
// tube's distance field, one level of it, so it never crosses itself.
import { edgeProblems } from '../lib/mesh'
import { subdLevels } from '../lib/settings'
import { pipeNet, skinNet } from '../lib/subd'
import { tubeSkin, tubeVoxel } from '../lib/tubes'

export type TubeStyle = 'subd' | 'voxel'
type Part = { name: string; color: string; segs: Float64Array }
export type SkinJob = { id: number; kind: 'skin'; style: TubeStyle; parts: Part[]; perTip: number; levels: number }
export type NetJob = { id: number; kind: 'net'; parts: Part[] }
export type SkinPart = { name: string; color: string; positions: Float32Array<ArrayBuffer>; indices: Uint32Array<ArrayBuffer>; problems: number }
export type NetPart = { name: string; positions: Float64Array<ArrayBuffer>; quads: Uint32Array<ArrayBuffer> }
export type SkinResult =
  // levels: how many times Smooth tubes were subdivided, fewer than asked if that would pass the triangle budget.
  | { id: number; ok: true; kind: 'skin'; style: TubeStyle; parts: SkinPart[]; voxel: number; tipLimited: boolean; levels: number; ms: number }
  | { id: number; ok: true; kind: 'net'; nets: NetPart[]; ms: number }
  | { id: number; ok: false; message: string }

const scope = self as unknown as { postMessage: (message: unknown, transfer: Transferable[]) => void; onmessage: ((event: MessageEvent<SkinJob | NetJob>) => void) | null }
scope.onmessage = ({ data }) => {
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
    let parts: SkinPart[], voxel = 0, tipLimited = false, levels = 0
    if (data.style === 'subd') {
      // Every part's net first: together they set how many subdivisions the budget allows.
      const nets = data.parts.map(p => pipeNet(p.segs).net)
      levels = subdLevels(nets.reduce((n, net) => n + net.quads.length / 4, 0), data.levels)
      parts = data.parts.map((p, i) => {
        const mesh = skinNet(nets[i], levels)
        return { name: p.name, color: p.color, positions: mesh.positions, indices: mesh.indices, problems: edgeProblems(mesh.indices) }
      })
    } else {
      // One grid spacing for every part, fine enough for the thinnest tip of all of them.
      const all = new Float64Array(data.parts.reduce((n, p) => n + p.segs.length, 0))
      let o = 0
      for (const p of data.parts) { all.set(p.segs, o); o += p.segs.length }
      ;({ voxel, tipLimited } = tubeVoxel(all, data.perTip))
      parts = data.parts.map(p => {
        const skin = tubeSkin(p.segs, { voxel })
        return { name: p.name, color: p.color, positions: skin.mesh.positions, indices: skin.mesh.indices, problems: skin.problems }
      })
    }
    const result: SkinResult = { id: data.id, ok: true, kind: 'skin', style: data.style, parts, voxel, tipLimited, levels, ms: performance.now() - t0 }
    scope.postMessage(result, parts.flatMap(p => [p.positions.buffer, p.indices.buffer]))
  } catch (error) {
    scope.postMessage({ id: data.id, ok: false, message: error instanceof Error ? error.message : String(error) } satisfies SkinResult, [])
  }
}
