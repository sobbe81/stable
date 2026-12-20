import {
  BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, IcosahedronGeometry,
  InstancedMesh, Matrix4, MeshLambertMaterial, Object3D, Scene, Vector3, type Material, type Texture,
} from 'three'
import { clamp, randomSeed, smooth, TAU } from '../sim/math'
import type { Tree, Trail } from '../sim/trail'
import type { WoodsTextures } from './terrain'

type Species=Exclude<Tree['kind'],'stone'>
type Cover='fern'|'grass'|'lupine'|'daisy'
type UV=[number,number,number,number]

/** Plant geometry is built just once per species. Boughs fan out from the
 * trunk, bend under their own weight, then turn upwards at the growing tips. */
class Parts {
  pos:number[]=[]
  uv:number[]=[]
  colors:number[]=[]
  indices:number[]=[]
  point(x:number,y:number,z:number,u:number,v:number,shade:number) {
    this.pos.push(x,y,z)
    this.uv.push(u,v)
    this.colors.push(shade,shade,shade)
  }
  join(span:number) {
    const n=this.pos.length/3-1
    this.indices.push(n-1-span,n-1,n,n-1-span,n,n-span)
  }
  geometry(leaves=false) {
    const mesh=new BufferGeometry()
    mesh.setAttribute('position',new Float32BufferAttribute(this.pos,3))
    mesh.setAttribute('uv',new Float32BufferAttribute(this.uv,2))
    mesh.setAttribute('color',new Float32BufferAttribute(this.colors,3))
    mesh.setIndex(this.indices)
    if(leaves) {
      // Rounded canopy normals approximate scattered light through thin foliage.
      const normals=[]
      for(let i=0;i<this.pos.length;i+=3) {
        const x=this.pos[i],z=this.pos[i+2]
        const d=Math.hypot(x,1.58,z)
        normals.push(x/d,1.58/d,z/d)
      }
      mesh.setAttribute('normal',new Float32BufferAttribute(normals,3))
    } else mesh.computeVertexNormals()
    return mesh
  }
  spray(x:number,y:number,z:number,angle:number,r:number,rise:number,width:number,
    bend:number,shade:number,[u0,v0,u1,v1]:UV,steps=2,tilt=0) {
    const dx=Math.cos(angle),dz=Math.sin(angle)
    for(let i=0;i<=steps;i++) {
      const t=i/steps
      const up=rise*t+4*t*(1-t)*bend
      for(const s of [-1,1]) {
        const w=s*width*.5
        this.point(x+dx*r*t-dz*w,y+up+tilt*w,z+dz*r*t+dx*w,s<0?u0:u1,
          v0+(v1-v0)*t,shade*(.64+t*.51))
      }
      if(i) this.join(2)
    }
  }
}

function treeShape(kind:Species) {
  const wood=new Parts(),leaves=new Parts()
  const birch=kind==='birch',pine=kind==='pine'
  const rnd=randomSeed(birch?47:pine?79:9127)
  const base=birch?.011:.014
  const centre=(h:number)=>Math.sin(h*6)*(birch?.026:.012)+h*h*(birch?.097:.014)
  const height=[-.034,.009,.031,.173,.305,.44,.58,.72,.84,.945,.99]
  const radials=9
  for(const [j,h] of height.entries()) {
    const flare=j===0?2.16:j===1?1.38:j===2?1.13:1
    for(let i=0;i<=radials;i++) {
      const a=i*TAU/radials
      const r=base*flare*(1-Math.max(0,h)**1.41)*(1+.058*Math.cos(a*4))
      wood.point(centre(h)+r*Math.cos(a),h,r*Math.sin(a),i/radials,h*8.6,
        .53+.48*smooth(.0,.076,h))
      if(j && i) wood.join(radials+1)
    }
  }
  const n=birch?84:pine?76:113
  const branch:UV=birch?[.502,.503,.998,.998]:[.002,.503,.498,.998]
  for(let i=0;i<n;i++) {
    const f=i/n,angle=i*2.397+rnd()*.41
    const h=(1-f)*(birch?.503:pine?.318:.757)+(birch?.342:pine?.569:.201)
    const radius=(birch?.068+.134*Math.sin(f*3.1)**.6:pine?.049+.092*Math.sin(f*2.52):.018+.145*f**.76)*(.78+.36*rnd())
    const rise=birch?.024+rnd()*.118-f*.067:pine?.053+rnd()*.056:.038-f*.067+rnd()*.024
    const x=centre(h)
    const shade=(.58+.57*rnd())*(birch?.67:1.14)*(.98-f*.46)
    const tilt=(rnd()-.5)*1.54
    const width=birch?.126:pine?.112:.041+radius*.42
    const bend=(birch?.039:pine?-.017:-.018)*(1+.51*rnd())
    leaves.spray(x,h,0,angle,radius,rise,width,bend,shade,branch,3,tilt)
    if(!birch && !pine && i%3===0) {
      leaves.spray(x,h,0,angle,radius*.92,rise,width*.91,bend,shade*.95,branch,2,tilt>.0?-.95:.95)
    }
    // A slim woody core supports the leaves and casts a readable shadow.
    const r=radius*.73
    const a=angle+Math.PI*.5,thick=birch?.0014:.0019
    for(let k=0;k<2;k++) {
      for(let j=0;j<=3;j++) {
        const beta=a+TAU*j/3,b=thick*(1-.82*k)
        wood.point(x+Math.cos(angle)*r*k+Math.cos(a)*b*Math.cos(beta),
          h+(rise*.73+bend*.8)*k+b*Math.sin(beta),Math.sin(angle)*r*k+Math.sin(a)*b*Math.cos(beta),
          k*.8,j*.052,birch?.42:.72)
        if(k && j) wood.join(4)
      }
    }
  }
  return {trunk:wood.geometry(),boughs:leaves.geometry(true)}
}

function distantShape(index:number) {
  const leaves=new Parts()
  for(let i=0;i<2;i++) {
    leaves.spray(0,-.013,0,i*Math.PI/2,0,1.03,index===1?.57:index===0?.424:.45,0,index===1?.29:.77,
      [index/3+.001,.001,(index+1)/3-.001,.999],1)
  }
  return leaves.geometry(true)
}

function coverShape(kind:Cover) {
  const leaf=new Parts()
  const fern=kind==='fern',grass=kind==='grass'
  const tile=fern?0:grass?1:kind==='lupine'?2:3
  const uv:UV=[tile*.25+.002,.002,tile*.25+.247,.498]
  const rnd=randomSeed(839)
  for(let i=0;i<(fern?10:grass?3:2);i++) {
    const angle=i*2.39
    if(fern) {
      const r=.31+.55*rnd()
      leaf.spray(0,0,0,angle,r,1.16-r,.36,.25,.68+rnd()*.46,uv,4,.28)
    } else leaf.spray(0,-.155,0,angle,.26,1,.62,0,1.08,uv,1)
  }
  return leaf.geometry(true)
}

function stoneShape() {
  const geo=new IcosahedronGeometry(1,1),p=geo.attributes.position
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i),z=p.getZ(i)
    const a=1+.09*Math.sin(x*7+y*5)*Math.cos(z*10)
    p.setXYZ(i,x*a,y*.85*a,z*.887*a)
  }
  geo.computeVertexNormals()
  return geo
}

function foliage(map:Texture,time:{value:number},colour:number,alphaTest=.28) {
  const mat=new MeshLambertMaterial({map,color:colour,vertexColors:true,side:DoubleSide,alphaTest})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.windTime=time
    shader.vertexShader=('uniform float windTime;\n'+shader.vertexShader).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 origin=instanceMatrix[3].xyz;
      float w=windTime*1.49+origin.x*.48+origin.z*.42+position.x*5.;
      float amp=.009*sin(w)+.005*sin(w*1.41);
      transformed.x+=amp*max(0.,position.y);
      transformed.z+=amp*.57*max(0.,position.y);
    `)
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal*=faceDirection;
    `)
  }
  return mat
}

/** Refill fixed-capacity instance buffers only on camera movement. Sending a
 * small visible set also avoids drawing the entire forest into the shadow map. */
class Batch {
  private mesh:InstancedMesh
  private count=0
  private color=new Color()
  constructor(scene:Scene,geometry:BufferGeometry,material:Material,private capacity:number,shadow=false) {
    const mesh=this.mesh=new InstancedMesh(geometry,material,capacity)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.setColorAt(0,this.color)
    mesh.instanceColor!.setUsage(DynamicDrawUsage)
    mesh.frustumCulled=false
    mesh.castShadow=shadow
    mesh.receiveShadow=true
    scene.add(mesh)
  }
  add(matrix:Matrix4,brightness:number) {
    const index=this.count
    if(index>=this.capacity) return
    this.mesh.setMatrixAt(index,matrix)
    this.mesh.setColorAt(index,this.color.setScalar(brightness))
    this.count++
  }
  flush() {
    this.mesh.count=this.count
    this.mesh.visible=this.count>0
    for(const a of [this.mesh.instanceMatrix,this.mesh.instanceColor!]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0,this.count*a.itemSize)
      a.needsUpdate=this.count>0
    }
    this.count=0
  }
}
interface Plant {kind:Cover,transform:Matrix4,shade:number}
interface PlacedTree extends Tree {transform:Matrix4,shade:number}

export class Grove {
  private trees:PlacedTree[]
  private groups=new Map<Species,{wood:Batch,leaves:Batch,far:Batch}>()
  private stones:Batch
  private brush:Record<Cover,Batch>
  private patches=new Map<number,Plant[]>()
  private last=new Vector3(Infinity,0,0)
  private eye=new Vector3()
  private quality=-1
  constructor(scene:Scene,private trail:Trail,maps:WoodsTextures,time:{value:number}) {
    trail.populate()
    const tmp=new Object3D()
    const rnd=randomSeed(931)
    this.trees=trail.trees.map(t=>{
      tmp.position.set(t.x,trail.ground(t.x,t.z),t.z)
      tmp.rotation.set(0,t.angle,0)
      const w=t.height*(.83+rnd()*.31)
      if(t.kind==='stone') tmp.scale.set(t.radius,t.height,t.radius)
      else tmp.scale.set(w,t.height,w)
      tmp.updateMatrix()
      return {...t,transform:tmp.matrix.clone(),shade:.81+rnd()*.37}
    })
    for(const [i,kind] of (['spruce','birch','pine'] as const).entries()) {
      const {trunk,boughs}=treeShape(kind)
      const wood=new MeshLambertMaterial({map:kind==='birch'?maps.birch:maps.bark,vertexColors:true})
      const tint=kind==='birch'?0xeff6c5:kind==='pine'?0xc5ddc8:0xb8cfaf
      this.groups.set(kind,{
        wood:new Batch(scene,trunk,wood,320,true),
        leaves:new Batch(scene,boughs,foliage(maps.atlas,time,tint,.235),320,true),
        far:new Batch(scene,distantShape(i),foliage(maps.distant,time,tint,.27),4080),
      })
    }
    this.stones=new Batch(scene,stoneShape(),new MeshLambertMaterial({map:maps.moss}),240,true)
    const cover=(k:Cover,n:number,colour:number)=>new Batch(scene,coverShape(k),foliage(maps.atlas,time,colour,.265),n)
    this.brush={grass:cover('grass',5700,0xcde3ae),fern:cover('fern',940,0xc5e39e),
      daisy:cover('daisy',610,0xfffcf6),lupine:cover('lupine',520,0xfffaff)}
  }
  private patch(i:number,j:number) {
    const key=i*8192+j
    let list=this.patches.get(key)
    if(list) return list
    list=[]
    const {trail}=this
    const rng=randomSeed((i+337)*978413+(j+921)*157693)
    const tmp=new Object3D()
    for(let n=0;n<230;n++) {
      const x=i*8+rng()*8,z=j*8+rng()*8
      const gap=trail.distance(x,z),edge=Math.min(trail.bank(x,z),trail.shore(x,z))
      if(gap<1.27+rng()*.52 || edge<.2 || trail.yard(x,z) || trail.deck(x,z)) continue
      const meadow=trail.glade(x,z)
      const dense=.5+.5*Math.cos(x*1.94+z*.87)*Math.sin(z*1.78-x*.61)
      const path=1-smooth(1.7,3.8,gap)
      if(rng()>.14+.46*dense+.46*path+.42*meadow) continue
      const reed=edge<1.52
      const flower=rng()<(meadow*.32+.062*path)*dense
      const kind=flower?(rng()<.35?'lupine':'daisy'):
        !reed && gap>2 && rng()<.15*(1-meadow)?'fern':'grass'
      const h=kind==='grass'?(reed?.88:.19)+rng()*(reed?.56:.26):
        kind==='fern'?.31+rng()*.54:kind==='daisy'?.39+rng()*.36:.63+rng()*.51
      const w=kind==='grass'?(reed?h*.9:h*1.46):h
      tmp.position.set(x,trail.ground(x,z)-.023,z)
      tmp.rotation.y=rng()*TAU
      tmp.scale.set(w,h,w)
      tmp.updateMatrix()
      list.push({kind,transform:tmp.matrix.clone(),shade:.66+rng()*.55})
    }
    this.patches.set(key,list)
    return list
  }
  update(horse:Vector3,camera:Vector3,quality:number,open:number) {
    if(this.last.distanceToSquared(horse)<.36 && this.eye.distanceToSquared(camera)<.22 && this.quality===quality) return
    this.last.copy(horse)
    this.eye.copy(camera)
    this.quality=quality
    const {x,z}=horse
    const dx=camera.x-x,dz=camera.z-z,len=dx*dx+dz*dz
    const near=[15,21,26][quality],far=[67,79,88][quality]+open*[53,66,79][quality],cover=[15,19,24][quality]
    for(const t of this.trees) {
      const u=t.x-x,v=t.z-z,d=u*u+v*v
      if(d>far*far) continue
      const w=clamp((u*dx+v*dz)/(len||1))
      const obstruction=(u-dx*w)**2+(v-dz*w)**2
      if(t.kind==='stone') {
        if(d<34*34 && (w<.65||obstruction>1.3)) this.stones.add(t.transform,t.shade)
        continue
      }
      // A trunk or a low branch should never hide the player in side or
      // overhead view. Keep the tree in the physics layout throughout.
      if(w>0 && len>1.25 && obstruction<(t.kind==='spruce'?3.76:1.75)) continue
      const batch=this.groups.get(t.kind)!
      if(d<near*near) {
        batch.wood.add(t.transform,t.shade)
        batch.leaves.add(t.transform,t.shade)
      } else batch.far.add(t.transform,t.shade)
    }
    for(const b of this.groups.values()) {
      b.wood.flush()
      b.leaves.flush()
      b.far.flush()
    }
    this.stones.flush()
    for(let i=Math.floor((x-cover)/8);i<=Math.floor((x+cover)/8);i++)
      for(let j=Math.floor((z-cover)/8);j<=Math.floor((z+cover)/8);j++) {
        for(const p of this.patch(i,j)) {
          const e=p.transform.elements
          if((e[12]-x)**2+(e[14]-z)**2<cover*cover) this.brush[p.kind].add(p.transform,p.shade)
        }
      }
    for(const b of Object.values(this.brush)) b.flush()
    if(this.patches.size>150) {
      for(const k of this.patches.keys()) {
        const i=Math.round(k/8192),j=k-i*8192
        if(Math.abs(x-8*i)>42 || Math.abs(z-8*j)>42) this.patches.delete(k)
      }
    }
  }
}
