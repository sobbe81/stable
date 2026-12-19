import { Color, Float32BufferAttribute, Mesh, type BufferGeometry, type MeshStandardMaterial } from 'three'
import { smooth } from '../sim/math'

const kits=[
  {pad:'#16314d',jacket:0x637569},
  {pad:'#d1cec0',jacket:0x753e33},
  {pad:'#5f2538',jacket:0x525771},
]
type Model=Mesh<BufferGeometry,MeshStandardMaterial>
export function copyModel(mesh:Model) {
  return new Mesh(mesh.geometry.clone(),mesh.material.clone())
}
export function schoolKit(rider:Model,index:number) {
  const pattern=kits[index]
  const c=new Color()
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

// Render study based on the school portraits. Each coat uses the same rig,
// normals and fine hair grain. No reference photograph ships with the game.
const ponies=[
  // body, long hair, points, socks (LF, RF, LH, RH), blaze
  {body:0xfffdf5,mane:0xe8dbc4,point:0xeae3d8,socks:[0,0,0,0],blaze:0},
  {body:0xad592e,mane:0x833916,point:0x8c4122,socks:[.11,0,.255,.237],blaze:.071},
  {body:0x5e3426,mane:0x231e1a,point:0x2a211e,socks:[.342,.35,.284,.258],blaze:0},
  {body:0xcf8945,mane:0xf8ddaa,point:0x87512a,socks:[.37,.355,.244,.248],blaze:.04},
  {body:0x814329,mane:0x2f211a,point:0x30201d,socks:[0,0,0,.211],blaze:0},
  {body:0x974f2c,mane:0x2b221e,point:0x33231e,socks:[0,0,0,0],blaze:0},
  {body:0xab572c,mane:0x2d1f1a,point:0x35231f,socks:[.268,0,.216,.145],blaze:.014},
]
export function paintPony(mesh:Model,index:number) {
  const {geometry,material}=mesh
  const p=geometry.attributes.position
  const joints=geometry.attributes.skinIndex
  const colors=geometry.getAttribute('color') ?? new Float32BufferAttribute(new Float32Array(p.count*3),3)
  if(!geometry.hasAttribute('color')) geometry.setAttribute('color',colors)
  material.vertexColors=index!==0
  material.roughness=index?.78:.93
  material.needsUpdate=true
  if(!index) {
    material.onBeforeCompile=()=>{}
    return
  }
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #ifdef USE_MAP
        vec4 fur = texture2D(map, vMapUv);
        float value = dot(fur.rgb,vec3(.27,.59,.14));
        // Retain shadows, the grooves in the hooves and subtle hair streaks.
        diffuseColor.rgb *= mix(.18,.61,smoothstep(.002,.12,value))+.59*value;
        diffuseColor.a *= fur.a;
      #endif
    `)
  }
  const pattern=ponies[index-1]
  const white=new Color(0xfffcf4), hoof=new Color(0x736356), dark=new Color(0x302627), pink=new Color(0xdf9f94)
  const base=new Color(pattern.body), points=new Color(pattern.point), hair=new Color(pattern.mane)
  const tint=new Color()
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
    const bone=joints.getX(i)
    const leg=(z>0?0:2)+(x>0?0:1)
    const sock=pattern.socks[leg]
    const variation=.52*Math.sin(53*z+32*x)+.33*Math.sin(82*x-96*y)+.15*Math.sin(234*z+135*x)
    tint.copy(base).lerp(points,1-smooth(.33,.75,y))
    if(bone>=20 && bone<=28) {
      tint.copy(hair).lerp(base,.2*smooth(-.98,-.84,z))
    } else if(y<.67) {
      if(sock) tint.lerp(white,1-smooth(sock-.012,sock+.013,y+variation*.035))
      tint.lerp(sock || index===1?hoof:dark,1-smooth(.108,.139,y+variation*.008))
    } else if(y>1.258 && z>.15 && z<.856) {
      const crest=1.48+smooth(.255,.87,z)*.493
      const flow=smooth(.008,.1,x)*smooth(.21,.32,z)*smooth(.836,.655,z)
      const amount=smooth(crest-.083-.254*flow,crest-.006-.181*flow,y)*smooth(.176,.317,z)
      tint.lerp(hair,amount)
    } else if(z>.907 && y>1.47) {
      const stripe=Math.abs(x-.008*Math.sin(67*y)-variation*.008)
      const nose=smooth(1.05,1.155,z)*(1-smooth(1.62,1.702,y))
      const front=smooth(.911,.98,z+.74*Math.min(0,y-1.785))
      if(index===1) {
        const dapple=.5+.3*Math.sin(245*x+87*y)+.32*Math.cos(172*y-198*z)
        tint.lerp(dark,nose).lerp(pink,nose*smooth(.16,.57,dapple))
      } else {
        tint.lerp(dark,nose*.94)
        const star=index===5?.031:index===6?.014:index===3?.011:0
        if(star) {
          const dist=Math.hypot(stripe,(y-1.869)*.92)
          tint.lerp(white,front*(1-smooth(star*.58,star+.004,dist)))
        }
        if(pattern.blaze) {
          const width=pattern.blaze*(1+.31*Math.sin(y*31)+.17*variation)
          const line=(1-smooth(width*.78,width+.009,stripe))*front*smooth(1.969,1.883,y)
          tint.lerp(white,line)
          tint.lerp(pink,nose*line*.84)
        }
      }
      const nostril=Math.hypot((Math.abs(x)-.046)*.78,y-1.623,z-1.183)
      tint.lerp(dark,1-smooth(.007,.021,nostril))
    }
    if(y>1.742 && z>.915) {
      const orbit=Math.hypot((Math.abs(x)-.112),y-1.822,(z-.974)*.675)
      tint.lerp(dark,1-smooth(.016,.039,orbit))
    }
    colors.setXYZ(i,tint.r,tint.g,tint.b)
  }
  colors.needsUpdate=true
}
