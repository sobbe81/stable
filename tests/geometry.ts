import { readFile } from 'node:fs/promises'
import { Group, Mesh, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Horse } from '../src/art/horse'
import { restMotion } from '../src/sim/motion'
import { strideTime } from '../src/sim/ride'

/** Decode the exact packed model with no image loader or graphics context. */
export async function horseGeometry() {
  const file=await readFile(new URL('../assets/models/dimma.glb',import.meta.url))
  const length=file.readUInt32LE(12)
  const json=JSON.parse(file.subarray(20,20+length).toString())
  json.materials=[{}]
  json.animations=[]
  json.images=[]
  json.textures=[]
  file.write(JSON.stringify(json).padEnd(length),20)
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const gltf=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'')
  let skin!:Mesh
  gltf.scene.traverse(mesh=>{if(mesh instanceof Mesh) skin=mesh})
  const root=new Group()
  const horse=new Horse(root,skin)
  const model=root.children.find(c=>c instanceof SkinnedMesh) as SkinnedMesh
  const p=model.geometry.getAttribute('position')
  const indexes=Array.from({length:p.count},(_,i)=>i).filter(i=>p.getY(i)<.44&&model.geometry.attributes.skinIndex.getX(i)<17)
  const feeler=new Vector3()
  function clearance(height:number,speed:number,dist:number,back=0,phase=.4,drop=0,size=1) {
    const m={...restMotion(),speed,height,size}
    const gap=[Infinity,Infinity,Infinity,Infinity]
    const fraction=gap.slice()
    for(let i=0;i<100;i++) {
      m.jump=i/100
      m.phase=(phase+m.jump*1.436/size)%1
      horse.pose(m)
      root.updateMatrixWorld(true)
      const z=dist+back-speed*m.jump*strideTime(height)
      if(Math.abs(z)>1.65) continue
      for(const j of indexes) {
        const pt=feeler.fromBufferAttribute(p,j)
        const leg=(pt.z>0?0:2)+(pt.x>0?0:1)
        model.applyBoneTransform(j,pt)
        const dz=pt.z*1.085*size-z
        if(Math.abs(dz)>.052) continue
        const delta=pt.y*size-height+drop
        if(delta<gap[leg]) {
          gap[leg]=delta
          fraction[leg]=m.jump
        }
      }
    }
    return {gap,fraction}
  }
  return {horse,model,indexes,root,clearance}
}
