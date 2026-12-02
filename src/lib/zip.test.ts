import { inflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { crc32, zip } from './zip'

// A ZIP read back by its central directory, as a slicer reads a 3MF: each entry's name, method and bytes.
function unzip(bytes: Uint8Array): { name: string; method: number; data: Uint8Array; crc: number }[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const end = bytes.length - 22
  expect(view.getUint32(end, true)).toBe(0x06054b50)
  const count = view.getUint16(end + 10, true)
  let at = view.getUint32(end + 16, true)
  const out = []
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50)
    const method = view.getUint16(at + 10, true), crc = view.getUint32(at + 16, true), packed = view.getUint32(at + 20, true), size = view.getUint32(at + 24, true)
    const nameLength = view.getUint16(at + 28, true), local = view.getUint32(at + 42, true)
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength))
    expect(view.getUint32(local, true)).toBe(0x04034b50)
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
    const body = bytes.subarray(start, start + packed)
    const data = method === 8 ? new Uint8Array(inflateRawSync(body)) : body
    expect(data.length).toBe(size)
    out.push({ name, method, data, crc })
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  return out
}

describe('the 3MF zip', () => {
  it('reads back: every entry’s name and bytes, deflated when that is smaller, with the right CRC', async () => {
    const text = new TextEncoder().encode('<model unit="millimeter">' + '<vertex x="1" y="2" z="3"/>'.repeat(5000) + '</model>')
    // Bytes deflate can't shrink (xorshift32), which are stored as they are.
    let x = 2463534242
    const noise = Uint8Array.from({ length: 3000 }, () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x & 0xff })
    // The model in pieces, as a long one is written.
    const blob = await zip([{ name: '[Content_Types].xml', data: new TextEncoder().encode('<Types/>') }, { name: '3D/3dmodel.model', data: [text.subarray(0, 40_000), text.subarray(40_000)] }, { name: 'noise.bin', data: noise }])
    const entries = unzip(new Uint8Array(await blob.arrayBuffer()))
    expect(entries.map(e => e.name)).toEqual(['[Content_Types].xml', '3D/3dmodel.model', 'noise.bin'])
    expect(entries[1].data).toEqual(text)
    expect(entries[1].method).toBe(8)
    expect(entries[2].data).toEqual(noise)
    expect(entries[2].method).toBe(0)
    for (const e of entries) expect(e.crc).toBe(crc32(e.data))
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })
})
