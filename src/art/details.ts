import {
  BufferGeometry, CatmullRomCurve3, Color, Group, Material, Mesh, MeshStandardMaterial, Object3D,
  SphereGeometry, TubeGeometry, Vector3, type ColorRepresentation,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const material = (color: ColorRepresentation, roughness = 0.79, metalness = 0) =>
  new MeshStandardMaterial({ color: new Color(color), roughness, metalness })

export function solid(parent: Object3D, geometry: BufferGeometry, mat: Material, cast = true) {
  const mesh = new Mesh(geometry, mat)
  mesh.castShadow = cast
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
export function line(parent: Object3D, points: Vector3[], r: number, mat: Material, segments = 18, sides = 6, closed = false) {
  const curve = new CatmullRomCurve3(points, closed)
  return solid(parent, new TubeGeometry(curve, segments, r, sides, closed), mat)
}
export function oval(parent: Object3D, p: Vector3, x: number, y: number, z: number, mat: Material) {
  const mesh = solid(parent, new SphereGeometry(1, 24, 16), mat)
  mesh.scale.set(x,y,z)
  mesh.position.copy(p)
  return mesh
}

/** Batch permanent details (stitching, reins fittings, timber framing) by
 * material. The group itself stays movable for tack and animated doors. */
export function batch(parent: Group) {
  const buckets = new Map<Material, Mesh[]>()
  for (const child of parent.children) {
    if (!(child instanceof Mesh) || Array.isArray(child.material)) continue
    const list = buckets.get(child.material) ?? []
    list.push(child)
    buckets.set(child.material, list)
  }
  for (const [mat, members] of buckets) {
    if (members.length < 2) continue
    const parts = members.map(mesh => {
      mesh.updateMatrix()
      const geom = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
      geom.applyMatrix4(mesh.matrix)
      if (!geom.attributes.uv) geom.setAttribute('uv', geom.attributes.position)
      return geom
    })
    const merged = mergeGeometries(parts)
    if (!merged) continue
    const item = solid(parent, merged, mat, members.some(m => m.castShadow))
    item.receiveShadow = members.some(m => m.receiveShadow)
    parent.remove(...members)
    for (const geom of parts) geom.dispose()
  }
}
