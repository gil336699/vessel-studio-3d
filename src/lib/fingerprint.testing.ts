// For tests: a short fingerprint of a mesh, every bit of its corners and triangles (FNV-1a), so a speed-up can be held to
// the very same result.
import type { MeshData } from './mesh'

// The same over any arrays, as 8 hex digits.
export function fnv(...arrays: ArrayBufferView[]): string {
  let h = 0x811c9dc5
  for (const a of arrays) for (const byte of new Uint8Array(a.buffer, a.byteOffset, a.byteLength)) h = Math.imul(h ^ byte, 0x01000193)
  return (h >>> 0).toString(16).padStart(8, '0')
}

export const fingerprint = (mesh: MeshData): string => `${mesh.indices.length / 3}:${fnv(mesh.positions, mesh.indices)}`
