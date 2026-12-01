// Export formats: the tube skin as binary STL, 3MF (one coloured object per system, for multi-colour printers) or an OBJ
// mesh, and the centre lines as OBJ, with each vein's width in its group's name, for Blender, Rhino and Houdini.
import type { MeshData } from './mesh'
import { writeStl } from './stl'
import { zip } from './zip'
import { LINK, type VeinNet, type VeinView } from './view'

export const stlFile = (parts: MeshData[], name: string) => {
  // All parts in one file: their triangles side by side.
  const count = parts.reduce((n, p) => n + p.positions.length, 0)
  const positions = new Float32Array(count)
  const indices = new Uint32Array(parts.reduce((n, p) => n + p.indices.length, 0))
  let pv = 0, pi = 0
  for (const p of parts) {
    positions.set(p.positions, pv)
    for (let i = 0; i < p.indices.length; i++) indices[pi + i] = p.indices[i] + pv / 3
    pv += p.positions.length; pi += p.indices.length
  }
  return writeStl({ positions, indices }, name)
}

// 3MF: millimetres, one object per part with its own colour, all in one build. together: the parts are components of
// one object, which slicers treat as a single object and join where its parts overlap.
export async function threeMf(parts: (MeshData & { name: string; color: string })[], title: string, together = false): Promise<Blob> {
  // The model's XML, in pieces of a few thousand rows, so millions of triangles never make one huge string.
  const enc = new TextEncoder()
  const pieces: Uint8Array[] = []
  let rows: string[] = []
  const flush = () => { if (rows.length) { pieces.push(enc.encode(rows.join(''))); rows = [] } }
  const put = (text: string) => { rows.push(text); if (rows.length >= 4000) flush() }
  const name = (text: string) => text.replace(/[<&>"]/g, '')
  put('<?xml version="1.0" encoding="UTF-8"?>')
  put('<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">')
  put(`<metadata name="Title">${name(title)}</metadata><metadata name="Application">Vessel Studio 3D</metadata>`)
  put('<resources><basematerials id="1">')
  for (const p of parts) put(`<base name="${name(p.name)}" displaycolor="${p.color.toUpperCase()}FF"/>`)
  put('</basematerials>')
  parts.forEach((p, k) => {
    put(`<object id="${k + 2}" type="model" name="${name(p.name)}" pid="1" pindex="${k}"><mesh><vertices>`)
    const P = p.positions
    for (let i = 0; i < P.length; i += 3) put(`<vertex x="${P[i].toFixed(4)}" y="${P[i + 1].toFixed(4)}" z="${P[i + 2].toFixed(4)}"/>`)
    put('</vertices><triangles>')
    const I = p.indices
    for (let i = 0; i < I.length; i += 3) put(`<triangle v1="${I[i]}" v2="${I[i + 1]}" v3="${I[i + 2]}"/>`)
    put('</triangles></mesh></object>')
  })
  const whole = parts.length + 2
  if (together) put(`<object id="${whole}" type="model" name="${name(title)}"><components>${parts.map((_, k) => `<component objectid="${k + 2}"/>`).join('')}</components></object>`)
  put('</resources><build>')
  if (together) put(`<item objectid="${whole}"/>`)
  else parts.forEach((_, k) => put(`<item objectid="${k + 2}"/>`))
  put('</build></model>')
  flush()
  return zip([
    { name: '[Content_Types].xml', data: enc.encode('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>') },
    { name: '_rels/.rels', data: enc.encode('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>') },
    { name: '3D/3dmodel.model', data: pieces },
  ])
}

// OBJ centre lines: every vein point once, where the view draws it, and each segment as a line in a group named for its
// system and width, such as "A_w1.20mm", so the widths survive the import. Z is up, in millimetres.
export function centreLines(net: VeinNet, view: VeinView, names: string[]): string {
  const lines = ['# Vessel Studio 3D centre lines, millimetres, Z up', '# Each group holds the segments of one system at one width (w = diameter).']
  for (let v = 0; v < net.points; v++) lines.push(`v ${view.x[v].toFixed(4)} ${view.y[v].toFixed(4)} ${view.z[v].toFixed(4)}`)
  const groups = new Map<string, string[]>()
  const add = (a: number, b: number, sys: number, width: number) => {
    const name = `${sys === LINK ? 'joins' : names[Math.min(2, sys)]}_w${width.toFixed(2)}mm`
    const list = groups.get(name)
    const line = `l ${a + 1} ${b + 1}`
    if (list) list.push(line); else groups.set(name, [line])
  }
  for (let v = 0; v < net.points; v++) if (net.parent[v] >= 0 && (!view.keep || view.keep[v])) add(net.parent[v], v, net.sys[v], view.widths[v])
  for (let i = 0; i + 1 < net.joins.length; i += 2) add(net.joins[i], net.joins[i + 1], net.sys[net.joins[i]], Math.min(view.widths[net.joins[i]], view.widths[net.joins[i + 1]]))
  for (let i = 0; i + 1 < net.links.length; i += 2) add(net.links[i], net.links[i + 1], LINK, Math.min(view.widths[net.links[i]], view.widths[net.links[i + 1]]))
  // Tree mode's roots: their own points and lines, each segment at its narrower end's width.
  const R = view.roots
  if (R) {
    let next = net.points + 1
    for (let o = 0; o + 7 < R.length; o += 8) {
      lines.push(`v ${R[o].toFixed(4)} ${R[o + 1].toFixed(4)} ${R[o + 2].toFixed(4)}`, `v ${R[o + 3].toFixed(4)} ${R[o + 4].toFixed(4)} ${R[o + 5].toFixed(4)}`)
      const name = `roots_w${(2 * Math.min(R[o + 6], R[o + 7])).toFixed(2)}mm`, line = `l ${next} ${next + 1}`
      next += 2
      const list = groups.get(name)
      if (list) list.push(line); else groups.set(name, [line])
    }
  }
  for (const [name, list] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) lines.push(`g ${name}`, ...list)
  return `${lines.join('\n')}\n`
}

// OBJ SubD net: the smooth tubes' control net, all quads, one object for each part, in millimetres with Z up. Rhino
// (ToSubD), Blender (a Subdivision Surface modifier) and Fusion (Convert, Quad Mesh to T-Splines) make the same smooth
// tubes from it, to keep editing.
export function subdNetObj(nets: { name: string; positions: ArrayLike<number>; quads: ArrayLike<number> }[]): string {
  const lines = ['# Vessel Studio 3D SubD net: Catmull–Clark control net of the tubes, all quads, millimetres, Z up']
  let base = 1
  for (const n of nets) {
    lines.push(`o ${n.name.replace(/\s+/g, '_')}`)
    for (let i = 0; i < n.positions.length; i += 3) lines.push(`v ${n.positions[i].toFixed(4)} ${n.positions[i + 1].toFixed(4)} ${n.positions[i + 2].toFixed(4)}`)
    for (let f = 0; f < n.quads.length; f += 4) lines.push(`f ${n.quads[f] + base} ${n.quads[f + 1] + base} ${n.quads[f + 2] + base} ${n.quads[f + 3] + base}`)
    base += n.positions.length / 3
  }
  return `${lines.join('\n')}\n`
}

// OBJ mesh: the same closed triangle mesh as the STL, one object a part (each system its own), in millimetres with Z up,
// for slicers, Blender and other 3D apps. Written in pieces, so millions of triangles never make one huge string.
export function meshObj(parts: (MeshData & { name: string })[]): Blob {
  const pieces: string[] = ['# Vessel Studio 3D tubes: a closed triangle mesh, millimetres, Z up\n']
  let rows: string[] = []
  const put = (row: string) => { rows.push(row); if (rows.length >= 4000) { pieces.push(`${rows.join('\n')}\n`); rows = [] } }
  let base = 1
  for (const p of parts) {
    put(`o ${p.name.replace(/\s+/g, '_')}`)
    const P = p.positions, I = p.indices
    for (let i = 0; i < P.length; i += 3) put(`v ${P[i].toFixed(4)} ${P[i + 1].toFixed(4)} ${P[i + 2].toFixed(4)}`)
    for (let i = 0; i < I.length; i += 3) put(`f ${I[i] + base} ${I[i + 1] + base} ${I[i + 2] + base}`)
    base += P.length / 3
  }
  if (rows.length) pieces.push(`${rows.join('\n')}\n`)
  return new Blob(pieces, { type: 'model/obj' })
}
