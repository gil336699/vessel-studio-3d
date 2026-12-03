// STEP export: the Smooth tubes as NURBS solids, for CAD apps (Fusion, Rhino, SolidWorks, Onshape, FreeCAD).
//
// Each quad of the SubD net becomes one bicubic B-spline face, by Loop and Schaefer's "Approximating Catmull–Clark
// subdivision surfaces with bicubic patches" (2008):
// - Corners are the limit points.
// - A face's four interior points are (n·v + 2·(v's two neighbours on the face) + the opposite corner) / (n + 5), for
//   a corner v with n quads round it.
// - Each edge's two edge points are halfway between the interior points on either side of it.
// Where all four corners of a quad have four quads round them, the patch is the subdivision surface exactly. Next to
// a star point (three, five or more quads round a corner), it is a close fit. Neighbouring faces share their corner
// and edge points, so they meet exactly, and each closed piece of the net is one closed shell, a solid. The faces are
// untrimmed, so the file needs no curves on them.
//
// An open rim (Cap type None) ends on its own cubic B-spline, as subdivide and limitPositions make it, so the STL ends
// there too. Across the rim, that surface is the one a mirror image of the net would make, so the patches treat it so:
// - A rim point counts its quads twice, as its mirror image has as many: an interior point by it is (4·v + …) / 9
//   where the rim has two quads at v, as in the middle of a tube.
// - A rim edge's two edge points are a third and two thirds of the way along it: the rim's B-spline, as a cubic.
// - Its corners are the rim's limit points, a sixth of each neighbour on the rim and four sixths of the point.
// So a regular quad on the rim is the subdivision surface exactly, as one in the middle of a tube is.
import { limitPositions, type QuadNet } from './subd'

// open: the net has open rims (Cap type None), as pipeNet marks it.
// creases: sharp edges (a flat cap's rim with Forks: Rhino), as the net has them.
export type StepPart = { name: string; positions: ArrayLike<number>; quads: ArrayLike<number>; open?: boolean; creases?: ArrayLike<number> }
// solids: closed pieces; surfaces: pieces with an open edge, written as surfaces (open rims, with Cap type None).
export type StepStats = { faces: number; solids: number; surfaces: number }

// A face's 16 control points, x y z each, row by row: point (i, j) at (i * 4 + j) * 3, with i running from corner 0
// to corner 1 of the quad and j from corner 0 to corner 3.
export function quadPatches(net: QuadNet): Float64Array {
  const P = net.positions, Q = net.quads, V = P.length / 3, F = Q.length / 4
  const valence = new Uint32Array(V)
  for (let i = 0; i < Q.length; i++) valence[Q[i]]++
  const twin = new Map<number, number>()
  for (let f = 0; f < F; f++) for (let k = 0; k < 4; k++) twin.set(Q[f * 4 + k] * V + Q[f * 4 + ((k + 1) & 3)], f * 4 + k)
  // Points on an open rim: on an edge no quad uses the other way round.
  const onRim = new Uint8Array(V)
  if (net.open) for (let f = 0; f < F; f++) for (let k = 0; k < 4; k++) {
    const a = Q[f * 4 + k], b = Q[f * 4 + ((k + 1) & 3)]
    if (!twin.has(b * V + a)) onRim[a] = onRim[b] = 1
  }
  // Crease edges (a flat cap's rim): each side treats them as an open rim, so its patches end on the crease's own
  // B-spline, and the two sides meet there with a sharp edge; the solid stays closed.
  const sharp = new Set<number>()
  if (net.creases) for (let c = 0; c + 1 < net.creases.length; c += 2) { const a = net.creases[c], b = net.creases[c + 1]; sharp.add(a * V + b); sharp.add(b * V + a) }
  const onCrease = new Uint8Array(V)
  if (net.creases) for (let c = 0; c < net.creases.length; c++) onCrease[net.creases[c]]++
  // A crease point's quads on face f's side of the crease, found by turning round it until a crease stops the turn.
  const sideQuads = (f: number, k: number) => {
    const v = Q[f * 4 + k]
    let n = 1
    for (const dir of [1, 3]) {
      let g = f, gk = k
      for (let guard = 0; guard < valence[v]; guard++) {
        const w = Q[g * 4 + ((gk + dir) & 3)]
        if (sharp.has(v * V + w)) break
        const t = dir === 1 ? twin.get(w * V + v) : twin.get(v * V + w)
        if (t === undefined) break
        g = t >> 2; gk = dir === 1 ? ((t & 3) + 1) & 3 : (t & 3)
        if (Q[g * 4 + gk] !== v) gk = [0, 1, 2, 3].find(x => Q[g * 4 + x] === v)!
        if (g === f) return valence[v]
        n++
      }
    }
    return n
  }
  const inner = new Float64Array(F * 12)
  for (let f = 0; f < F; f++) for (let k = 0; k < 4; k++) {
    const v = Q[f * 4 + k], a = Q[f * 4 + ((k + 1) & 3)], b = Q[f * 4 + ((k + 3) & 3)], c = Q[f * 4 + ((k + 2) & 3)]
    const n = onRim[v] ? 2 * valence[v] : onCrease[v] >= 2 ? 2 * sideQuads(f, k) : valence[v]
    for (let d = 0; d < 3; d++) inner[(f * 4 + k) * 3 + d] = (n * P[v * 3 + d] + 2 * (P[a * 3 + d] + P[b * 3 + d]) + P[c * 3 + d]) / (n + 5)
  }
  const lim = limitPositions(net), out = new Float64Array(F * 48)
  const put = (f: number, i: number, j: number, src: ArrayLike<number>, at: number) => {
    for (let d = 0; d < 3; d++) out[f * 48 + (i * 4 + j) * 3 + d] = src[at * 3 + d]
  }
  // The edge point by corner k of face f, on its edge to corner `to` (k+1 or k−1): halfway between f's interior point
  // at k and the interior point at the same corner of the face across that edge. On an open rim, a third of the way
  // from k to `to`; an open edge of a net not marked open keeps f's own.
  const edgePoint = (f: number, k: number, to: number, i: number, j: number) => {
    const a = Q[f * 4 + k], b = Q[f * 4 + to]
    const g = to === ((k + 1) & 3) ? twin.get(b * V + a) : twin.get(a * V + b)
    const gk = g === undefined ? -1 : to === ((k + 1) & 3) ? (g & ~3) + (((g & 3) + 1) & 3) : g
    for (let d = 0; d < 3; d++) {
      const own = inner[(f * 4 + k) * 3 + d]
      out[f * 48 + (i * 4 + j) * 3 + d] = sharp.has(a * V + b) ? (2 * P[a * 3 + d] + P[b * 3 + d]) / 3 : gk >= 0 ? (own + inner[gk * 3 + d]) / 2 : net.open ? (2 * P[a * 3 + d] + P[b * 3 + d]) / 3 : own
    }
  }
  for (let f = 0; f < F; f++) {
    put(f, 0, 0, lim, Q[f * 4]); put(f, 3, 0, lim, Q[f * 4 + 1]); put(f, 3, 3, lim, Q[f * 4 + 2]); put(f, 0, 3, lim, Q[f * 4 + 3])
    put(f, 1, 1, inner, f * 4); put(f, 2, 1, inner, f * 4 + 1); put(f, 2, 2, inner, f * 4 + 2); put(f, 1, 2, inner, f * 4 + 3)
    edgePoint(f, 0, 1, 1, 0); edgePoint(f, 1, 0, 2, 0) // corner 0 → 1: j = 0
    edgePoint(f, 1, 2, 3, 1); edgePoint(f, 2, 1, 3, 2) // corner 1 → 2: i = 3
    edgePoint(f, 2, 3, 2, 3); edgePoint(f, 3, 2, 1, 3) // corner 2 → 3: j = 3
    edgePoint(f, 3, 0, 0, 2); edgePoint(f, 0, 3, 0, 1) // corner 3 → 0: i = 0
  }
  return out
}

// A point on face f's patch at (u, v) in [0, 1]², u along i and v along j.
export function patchPoint(patches: Float64Array, f: number, u: number, v: number): [number, number, number] {
  const bern = (t: number) => { const s = 1 - t; return [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t] }
  const bu = bern(u), bv = bern(v), p: [number, number, number] = [0, 0, 0]
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let d = 0; d < 3; d++) p[d] += bu[i] * bv[j] * patches[f * 48 + (i * 4 + j) * 3 + d]
  return p
}

// STEP reals need a decimal point, and an exponent written E; 5 decimals is 10 nm in millimetres. A number that isn't
// finite can't be written: the export stops and says why, rather than writing a file no CAD app opens.
const num = (x: number) => {
  if (!Number.isFinite(x)) throw new Error('a point of the tubes isn’t a finite number, so they can’t be written as STEP')
  const s = String(+x.toFixed(5))
  if (s.includes('e')) { const [m, e] = s.split('e'); return `${m.includes('.') ? m : `${m}.`}E${e}` }
  return s.includes('.') ? s : `${s}.`
}
// STEP strings: plain ASCII, quotes doubled.
const text = (s: string) => s.replace(/[^\x20-\x7e]/g, '_').replace(/'/g, "''")

// The parts' nets as one STEP file (AP214, millimetres): each closed piece of a net a solid of its own, and each piece
// with an open rim a surface. Solids go in an advanced B-rep and surfaces in a manifold surface model, the shape
// representations AP214 has for each; a file with both has one of each, joined to the part's shape. The file comes
// in chunks of lines, as one string of it can pass what a browser allows (536,870,888 characters in Chrome), about
// 73,000 segments of veins; length: its characters, all ASCII, so its bytes too.
export function stepFile(parts: StepPart[], product: string, stamp = new Date().toISOString().slice(0, 19)): { chunks: string[]; length: number; stats: StepStats } {
  const L: string[] = []
  let id = 0
  const e = (s: string) => { L.push(`#${++id}=${s};`); return id }
  const ref = (ids: number[]) => ids.map(x => `#${x}`).join(',')
  const name = text(product)
  const app = e(`APPLICATION_CONTEXT('core data for automotive mechanical design processes')`)
  e(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#${app})`)
  const pc = e(`PRODUCT_CONTEXT('',#${app},'mechanical')`)
  const prod = e(`PRODUCT('${name}','${name}','',(#${pc}))`)
  const pdf = e(`PRODUCT_DEFINITION_FORMATION('','',#${prod})`)
  const pdc = e(`PRODUCT_DEFINITION_CONTEXT('part definition',#${app},'design')`)
  const pd = e(`PRODUCT_DEFINITION('design','',#${pdf},#${pdc})`)
  const pds = e(`PRODUCT_DEFINITION_SHAPE('','',#${pd})`)
  const mm = e(`(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))`)
  const rad = e(`(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))`)
  const sr = e(`(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())`)
  const unc = e(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-03),#${mm},'distance_accuracy_value','confusion accuracy')`)
  const ctx = e(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${unc}))GLOBAL_UNIT_ASSIGNED_CONTEXT((#${mm},#${rad},#${sr}))REPRESENTATION_CONTEXT('Context3D','3D Context with UNIT and UNCERTAINTY'))`)
  const origin = e(`CARTESIAN_POINT('',(0.,0.,0.))`)
  const axis = e(`AXIS2_PLACEMENT_3D('',#${origin},#${e(`DIRECTION('',(0.,0.,1.))`)},#${e(`DIRECTION('',(1.,0.,0.))`)})`)
  const solids: number[] = [], surfaces: number[] = []
  const stats: StepStats = { faces: 0, solids: 0, surfaces: 0 }
  for (const part of parts) {
    const net: QuadNet = { positions: Float64Array.from(part.positions), quads: Uint32Array.from(part.quads), ...(part.open ? { open: true } : {}), ...(part.creases?.length ? { creases: Uint32Array.from(part.creases) } : {}) }
    const V = net.positions.length / 3, F = net.quads.length / 4
    if (F === 0) continue
    const Q = net.quads, B = quadPatches(net)
    // Pieces: quads joined through their edges.
    const root = Int32Array.from({ length: F }, (_, i) => i)
    const find = (x: number): number => { while (root[x] !== x) x = root[x] = root[root[x]]; return x }
    const owner = new Map<number, number>()
    for (let f = 0; f < F; f++) for (let k = 0; k < 4; k++) {
      const a = Q[f * 4 + k], b = Q[f * 4 + ((k + 1) & 3)], key = Math.min(a, b) * V + Math.max(a, b), g = owner.get(key)
      if (g === undefined) owner.set(key, f); else root[find(f)] = find(g)
    }
    const half = new Set<number>()
    for (let f = 0; f < F; f++) for (let k = 0; k < 4; k++) half.add(Q[f * 4 + k] * V + Q[f * 4 + ((k + 1) & 3)])
    const pieces = new Map<number, number[]>()
    for (let f = 0; f < F; f++) { const r = find(f); let list = pieces.get(r); if (!list) pieces.set(r, list = []); list.push(f) }
    // Points, vertices and edges are shared by the faces that meet there.
    const pointOf = new Map<string, number>()
    const point = (f: number, i: number, j: number) => {
      const o = f * 48 + (i * 4 + j) * 3, key = `${num(B[o])},${num(B[o + 1])},${num(B[o + 2])}`
      let p = pointOf.get(key)
      if (p === undefined) pointOf.set(key, p = e(`CARTESIAN_POINT('',(${key}))`))
      return p
    }
    const vertexOf = new Map<number, number>()
    const vertex = (v: number, f: number, i: number, j: number) => {
      let x = vertexOf.get(v)
      if (x === undefined) vertexOf.set(v, x = e(`VERTEX_POINT('',#${point(f, i, j)})`))
      return x
    }
    const edgeOf = new Map<number, { edge: number; from: number }>()
    // The patch point (i, j) of corner k's place on face f: 0 (0,0), 1 (3,0), 2 (3,3), 3 (0,3).
    const CORNER = [[0, 0], [3, 0], [3, 3], [0, 3]]
    const ROW = [[[1, 0], [2, 0]], [[3, 1], [3, 2]], [[2, 3], [1, 3]], [[0, 2], [0, 1]]] // edge k's two inner points, k → k+1
    const edge = (f: number, k: number) => {
      const a = Q[f * 4 + k], b = Q[f * 4 + ((k + 1) & 3)], key = Math.min(a, b) * V + Math.max(a, b)
      let got = edgeOf.get(key)
      if (!got) {
        const [c0, c1] = [CORNER[k], CORNER[(k + 1) & 3]], [r0, r1] = ROW[k]
        const pts = [point(f, c0[0], c0[1]), point(f, r0[0], r0[1]), point(f, r1[0], r1[1]), point(f, c1[0], c1[1])]
        const curve = e(`B_SPLINE_CURVE_WITH_KNOTS('',3,(${ref(pts)}),.UNSPECIFIED.,.F.,.F.,(4,4),(0.,1.),.UNSPECIFIED.)`)
        got = { edge: e(`EDGE_CURVE('',#${vertex(a, f, c0[0], c0[1])},#${vertex(b, f, c1[0], c1[1])},#${curve},.T.)`), from: a }
        edgeOf.set(key, got)
      }
      return e(`ORIENTED_EDGE('',*,*,#${got.edge},${got.from === a ? '.T.' : '.F.'})`)
    }
    for (const faces of pieces.values()) {
      // Outward faces: the net's quads have the solid on their left; a net turned inside out has its faces flipped.
      let volume = 0
      for (const f of faces) for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) {
        const p = Q[f * 4 + a] * 3, q = Q[f * 4 + b] * 3, r = Q[f * 4 + c] * 3, P = net.positions
        volume += P[p] * (P[q + 1] * P[r + 2] - P[q + 2] * P[r + 1]) - P[p + 1] * (P[q] * P[r + 2] - P[q + 2] * P[r]) + P[p + 2] * (P[q] * P[r + 1] - P[q + 1] * P[r])
      }
      const sense = volume >= 0 ? '.T.' : '.F.'
      const ids = faces.map(f => {
        const rows = [0, 1, 2, 3].map(i => `(${ref([0, 1, 2, 3].map(j => point(f, i, j)))})`).join(',')
        const surface = e(`B_SPLINE_SURFACE_WITH_KNOTS('',3,3,(${rows}),.UNSPECIFIED.,.F.,.F.,.F.,(4,4),(4,4),(0.,1.),(0.,1.),.UNSPECIFIED.)`)
        const loop = e(`EDGE_LOOP('',(${ref([0, 1, 2, 3].map(k => edge(f, k)))}))`)
        // Turned faces turn their loop too, so it still runs anticlockwise round the outward normal.
        return e(`ADVANCED_FACE('',(#${e(`FACE_OUTER_BOUND('',#${loop},${sense})`)}),#${surface},${sense})`)
      })
      stats.faces += ids.length
      const closed = faces.every(f => [0, 1, 2, 3].every(k => half.has(Q[f * 4 + ((k + 1) & 3)] * V + Q[f * 4 + k])))
      if (closed) { solids.push(e(`MANIFOLD_SOLID_BREP('${text(part.name || product)}',#${e(`CLOSED_SHELL('',(${ref(ids)}))`)})`)); stats.solids++ }
      else { surfaces.push(e(`SHELL_BASED_SURFACE_MODEL('${text(part.name || product)}',(#${e(`OPEN_SHELL('',(${ref(ids)}))`)}))`)); stats.surfaces++ }
    }
  }
  const brep = () => e(`ADVANCED_BREP_SHAPE_REPRESENTATION('',(${ref([axis, ...solids])}),#${ctx})`)
  const model = () => e(`MANIFOLD_SURFACE_SHAPE_REPRESENTATION('',(${ref([axis, ...surfaces])}),#${ctx})`)
  let rep: number
  if (!surfaces.length) rep = brep()
  else if (!solids.length) rep = model()
  else {
    // Both: the part's shape is a plain representation, and each of the two is related to it, as CAD apps write a
    // part with more than one representation.
    rep = e(`SHAPE_REPRESENTATION('',(#${axis}),#${ctx})`)
    for (const r of [brep(), model()]) e(`SHAPE_REPRESENTATION_RELATIONSHIP('','',#${r},#${rep})`)
  }
  e(`SHAPE_DEFINITION_REPRESENTATION(#${pds},#${rep})`)
  const head = ['ISO-10303-21;', 'HEADER;', `FILE_DESCRIPTION(('${name}: NURBS tubes, one bicubic patch a quad of the SubD net'),'2;1');`,
    `FILE_NAME('${name}.step','${stamp}',(''),(''),'Vessel Studio 3D','Vessel Studio 3D','');`, `FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));`, 'ENDSEC;', 'DATA;']
  const lines = [...head, ...L, 'ENDSEC;', 'END-ISO-10303-21;'], chunks: string[] = []
  for (let i = 0; i < lines.length; i += 20_000) chunks.push(lines.slice(i, i + 20_000).join('\n') + '\n')
  return { chunks, length: chunks.reduce((n, c) => n + c.length, 0), stats }
}
