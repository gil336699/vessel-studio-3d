// Drawing the model mustn't touch the design's own mesh. The search tree for picking sorts the triangles it is given in
// place; on the design's own list, that changed the order each vertex normal is added up in, so a root's normal changed
// in its last digit, and Organ vessels grew 5,009 vein points on a fresh page but 4,984 after another preset.
import { describe, expect, it } from 'vitest'
import { builtInModel, rootRequests } from '../lib/design'
import { modelGeometry } from './modelGeometry'

describe('modelGeometry', () => {
  it('leaves the design’s mesh, and where its roots go, as they were', () => {
    const { mesh } = builtInModel('bean'), indices = mesh.indices.slice(), positions = mesh.positions.slice()
    const roots = rootRequests(mesh, 'hilum', 'inside', 1), g = modelGeometry(mesh)
    // The tree did sort its own copy, so this test can fail.
    expect(g.index!.array).not.toEqual(indices)
    expect(mesh.indices).toEqual(indices)
    expect(mesh.positions).toEqual(positions)
    expect(rootRequests(mesh, 'hilum', 'inside', 1)).toEqual(roots)
  })
})
