// The base of a growth, where the vessel comes in through the model's skin, on Gil's kidney (the bean, 100 attractors,
// test-fixtures/kidney.vessel3d.json, saved by 1.20.2), regrown from its attractors as the app grows it now (Reset,
// Grow): the root placed for the trunk's width, Space forks on. Before, its trunk forked four times in its first 3 mm,
// at a 2.4 mm radius, into one lump, and its round end cap bulged 2.4 mm out of the skin.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseProject } from './project'
import { growthParams } from './settings'
import { cleanedView, entryPoints, shapedView, veinView } from './view'
import { pipeNet, skinNet } from './subd'
import { PIPE } from './skin'
import { Engine } from '../veins/engine'
import { buildSdf, InsideDomain } from '../veins/inside'
import { trunkRadius } from '../worker/runner'

describe('The base of Gil’s kidney', () => {
  const d = parseProject(readFileSync('test-fixtures/kidney.vessel3d.json', 'utf8')), st = d.settings
  const dom = new InsideDomain(buildSdf(d.model.mesh).sdf)
  const req = d.roots[0] as { point: [number, number, number]; normal: [number, number, number] }
  const params = growthParams(st), placed = dom.rootFromSkin(req.point, req.normal, st.clearance, st.segment, trunkRadius(params))!
  const e = new Engine(dom, d.attractors!, params, { roots: [{ ...placed, system: 0 }] })
  for (let s = 0; s < 2000 && e.stepOnce() && !e.done; s++) { /* grow */ }
  const fixed = new Uint8Array(e.points)
  for (const i of e.fixedPoints()) fixed[i] = 1
  const net = { x: e.x, y: e.y, z: e.z, parent: e.parent, sys: e.sys, joins: e.joins, links: e.links, points: e.points, fixed }
  const view = shapedView(cleanedView(veinView(net, st, { separate: true, settled: true }), net, st, true), net, st, true)
  const segs = view.segs.slice(0, view.count * 8)

  it('grows to every attractor, with no fork of four veins', () => {
    expect(e.done).toBe('reached')
    expect(e.live).toBe(0)
    const kids = new Array(e.points).fill(0)
    for (let v = 0; v < e.points; v++) if (e.parent[v] >= 0) kids[e.parent[v]]++
    expect(kids.filter(k => k >= 3).length).toBe(0)
  })

  it('comes in through the skin as a tube: the trunk runs in past the clearance by its radius before it forks', () => {
    // From the entry point, along the trunk to its first fork.
    const entry = e.fixedPoints()[0], kids: number[][] = Array.from({ length: e.points }, () => [])
    for (let v = 0; v < e.points; v++) if (e.parent[v] >= 0) kids[e.parent[v]].push(v)
    let v = entry, run = 0
    while (kids[v].length === 1) { const c = kids[v][0]; run += Math.hypot(e.x[c] - e.x[v], e.y[c] - e.y[v], e.z[c] - e.z[v]); v = c }
    // The trunk's radius where it comes in, as the view draws it (the entry's segment); 1.55 mm before, less than it.
    let r = 0
    for (let o = 0; o < segs.length; o += 8) if (Math.hypot(segs[o] - e.x[entry], segs[o + 1] - e.y[entry], segs[o + 2] - e.z[entry]) < 1e-9) r = segs[o + 6]
    expect(r).toBeGreaterThan(2)
    expect(run).toBeGreaterThan(st.clearance + r)
  })

  it('stays inside the bean with Forks: Rhino, its trunk ending flat at the skin', () => {
    const sk = skinNet(pipeNet(segs, undefined, { ...PIPE, forks: 'rhino', ends: entryPoints(net) }).net, 1)
    let out = 0
    for (let i = 0; i < sk.positions.length; i += 3) out = Math.max(out, dom.at(sk.positions[i], sk.positions[i + 1], sk.positions[i + 2]))
    expect(out).toBeLessThan(0.05)
  })

  it('stays inside the bean with Grafted too: its flat end lies at the entry point, not past it', () => {
    // A flat end's face sat 0.12 of its ring's radius past the end, so the trunk ended 0.42 mm out of the bean.
    const sk = skinNet(pipeNet(segs, undefined, { ...PIPE, forks: 'graft', ends: entryPoints(net) }).net, 1)
    let out = 0
    for (let i = 0; i < sk.positions.length; i += 3) out = Math.max(out, dom.at(sk.positions[i], sk.positions[i + 1], sk.positions[i + 2]))
    expect(out).toBeLessThan(0.05)
  })
}, 60000)
