import { Color, Float32BufferAttribute, Mesh, type BufferGeometry, type MeshStandardMaterial } from 'three'
import { smooth } from '../sim/math'

// The grey's texture retains its hair and occlusion detail. Vertex colours
// supply the bay's dark points, the chestnut's flaxen hair and white socks.
const coats=[
  {body:0xa75832,mane:0x301f1b,point:0x402521,pad:'#16314d',socks:[0,.16,.245,0],jacket:0x637569},
  {body:0x5c362a,mane:0x201e1c,point:0x2a211e,pad:'#d1cec0',socks:[.19,0,0,.19],jacket:0x753e33},
  {body:0xbf6d39,mane:0xe6bf8c,point:0x995333,pad:'#5f2538',socks:[0,0,0,.32],jacket:0x525771},
]
type Model=Mesh<BufferGeometry,MeshStandardMaterial>
export function copyModel(mesh:Model) {
  return new Mesh(mesh.geometry.clone(),mesh.material.clone())
}
export function schoolCoat(mesh:Model,rider:Model,index:number) {
  const pattern=coats[index]
  const white=new Color(0xfaf5eb)
  const base=new Color(pattern.body), dark=new Color(pattern.point), hair=new Color(pattern.mane)
  const p=mesh.geometry.attributes.position
  const colors=new Float32Array(p.count*3)
  const c=new Color()
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
    const leg=(z>0?0:2)+(x>0?0:1)
    const sock=pattern.socks[leg]
    c.copy(base).lerp(dark,1-smooth(.3,.72,y))
    if(sock>0) c.lerp(white,1-smooth(sock-.025,sock+.01,y))
    if(z<-.82 || (y>1.45&&z<-.725)) c.copy(hair)
    else if(y>1.43&&z>.27&&z<.87) {
      const crest=1.48+smooth(.26,.86,z)*.406
      c.lerp(hair,smooth(crest-.024,crest+.051,y))
    } else if(z>1.008) {
      const width=index===0?.025:index===1?.011:.038
      c.lerp(white,(1-smooth(width*.5,width,Math.abs(x-.005)))*smooth(1.055,1.116,z))
    }
    c.toArray(colors,3*i)
  }
  mesh.geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  mesh.material.vertexColors=true
  mesh.material.roughness=.786
  const body=rider.geometry.attributes.position
  const kit=new Float32Array(body.count*3)
  const jacket=new Color(pattern.jacket).multiplyScalar(5.8)
  for(let i=0;i<body.count;i++){
    const y=body.getY(i)
    const t=smooth(-.015,.043,y)*(1-smooth(.53,.61,y))
    c.setRGB(1,1,1).lerp(jacket,t)
    c.toArray(kit,3*i)
  }
  rider.geometry.setAttribute('color',new Float32BufferAttribute(kit,3))
  rider.material.vertexColors=true
  return pattern.pad
}
