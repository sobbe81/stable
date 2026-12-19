import {
  Bone, BufferGeometry, Euler, Float32BufferAttribute, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

export const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const q = new Quaternion()
const e = new Euler()
const d1 = v()
const d2 = v()
const d3 = v()
const identity = new Matrix4()
const uniform = v(1, 1, 1)
export function pivot(matrix: Matrix4, center: Vector3, x: number, y = 0, z = 0, target = center, size = 1) {
  q.setFromEuler(e.set(x, y, z, 'YXZ'))
  return around(matrix, center, target, q, size)
}
function around(matrix: Matrix4, p: Vector3, target: Vector3, rotation: Quaternion, size: number) {
  const translation = d3.copy(p).multiplyScalar(-size).applyQuaternion(rotation).add(target)
  return matrix.compose(translation, rotation, uniform.setScalar(size))
}

/** Affine skin transform between the original and posed segment, preserving
 * cross section when the IK chain has to lengthen near full extension. */
const stretch = new Matrix4()
export function segment(matrix: Matrix4, from: Vector3, to: Vector3, a: Vector3, b: Vector3, scale = 1) {
  d1.subVectors(to, from)
  d2.subVectors(b, a)
  const k = d2.length() / (d1.length() * scale) - 1
  q.setFromUnitVectors(d1.normalize(), d2.normalize())
  const { x, y, z } = d1
  stretch.set(1 + k*x*x, k*x*y, k*x*z, 0,
    k*y*x, 1 + k*y*y, k*y*z, 0,
    k*z*x, k*z*y, 1 + k*z*z, 0,
    0, 0, 0, 1)
  matrix.makeRotationFromQuaternion(q).multiply(stretch).scale(uniform.setScalar(scale))
  return matrix.setPosition(d3.copy(from).applyMatrix4(matrix).negate().add(a))
}

export function twoBones(a: Vector3, b: Vector3, lenA: number, lenB: number, direction: number, out: Vector3) {
  const dy = b.y - a.y
  const dz = b.z - a.z
  const dist = Math.max(0.00001, Math.hypot(dy, dz))
  const t = Math.min(lenA, Math.max(-lenA, (dist * dist + lenA * lenA - lenB * lenB) / (2 * dist)))
  const n = Math.sqrt(Math.max(0, lenA * lenA - t * t)) * direction
  return out.set((a.x + b.x) * 0.5, a.y + (t * dy + n * dz) / dist, a.z + (t * dz - n * dy) / dist)
}
export async function loadMesh(url: string) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const gltf = await loader.loadAsync(url)
  let result!: Mesh<BufferGeometry, MeshStandardMaterial>
  gltf.scene.traverse(node => { if (node instanceof Mesh) result = node })
  if (!result) throw new Error('Modellen saknar geometri')
  const mat = result.material
  mat.metalness = 0
  mat.roughness = 0.93
  mat.envMapIntensity = 0.6
  if (mat.map) mat.map.anisotropy = 4
  return result
}

/** All bones store absolute transforms in model space. This allows the
 * four hooves to be positioned in arena space independently of the saddle. */
export function skin(parent: Group, mesh: Mesh, count: number) {
  const bones = Array.from({ length: count }, () => {
    const b = new Bone()
    b.matrixAutoUpdate = false
    return b
  })
  const character = new SkinnedMesh(mesh.geometry, mesh.material)
  character.add(...bones)
  character.castShadow = true
  character.receiveShadow = true
  character.frustumCulled = false
  character.bind(new Skeleton(bones, bones.map(() => identity)), identity)
  parent.add(character)
  return bones.map(b => b.matrix)
}

export function attributes(geometry: BufferGeometry, weights: (x: number, y: number, z: number, i: number) => [number, number, number]) {
  const p = geometry.attributes.position
  const indices = new Uint16Array(p.count * 4)
  const values = new Float32Array(p.count * 4)
  for (let i = 0; i < p.count; i++) {
    const [a, b, t] = weights(p.getX(i), p.getY(i), p.getZ(i), i)
    indices[i * 4] = a
    indices[i * 4 + 1] = b
    values[i * 4] = 1 - t
    values[i * 4 + 1] = t
  }
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4))
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(values, 4))
}
