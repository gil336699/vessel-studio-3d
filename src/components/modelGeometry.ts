// The model as the view draws and picks it.
import { BufferAttribute, BufferGeometry } from 'three'
import { computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh'
import type { MeshData } from '../lib/mesh'

// Fast picking on big models.
BufferGeometry.prototype.computeBoundsTree = computeBoundsTree
BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree

// The search tree reorders the triangles it is given, in place, so it gets a copy: in the design's own list, a new order
// adds up each vertex normal in another order, which moves a root by its last digit, and the same preset grew another
// network once the view had drawn the model.
export function modelGeometry(mesh: MeshData): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(mesh.positions, 3))
  g.setIndex(new BufferAttribute(mesh.indices.slice(), 1))
  g.computeVertexNormals()
  g.computeBoundsTree()
  return g
}
