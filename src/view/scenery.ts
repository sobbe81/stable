import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide,
  Float32BufferAttribute, Group, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
  PlaneGeometry, Scene, Shape, ShapeGeometry, SphereGeometry, Vector3, type ColorRepresentation,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { randomSeed, TAU } from '../sim/math'
import { halls, type Hall } from '../sim/stable'
import { trainingSteps } from '../sim/aids'
import { markers, type Course, type Fence } from '../sim/course'
import type { Frame } from '../sim/ride'
import { v } from '../art/rig'
import { painted, radial } from './arena'
import { emblem } from '../ui/mark'

const halfPi = Math.PI / 2
const palette = [
  ['#254578','#f4bd31'],['#1b6354','#f4eee3'],['#ad4236','#faf5ea'],
  ['#28487a','#f7f5ea'],['#edb738','#1d4e4c'],['#842e45','#faf6f0'],
]

function plate(parent:Object3D, tex:CanvasTexture, point:Vector3,w:number,h:number,angle=0) {
  const mesh = new Mesh(new PlaneGeometry(w,h),new MeshBasicMaterial({map:tex,transparent:true}))
  mesh.rotation.y=angle
  mesh.position.copy(point)
  parent.add(mesh)
  return mesh
}
function onGround(parent:Object3D,tex:CanvasTexture,point:Vector3,w:number,h:number,opacity:number) {
  const shadow=plate(parent,tex,point,w,h)
  shadow.rotation.x=-halfPi
  shadow.material.color.setHex(0x281707)
  shadow.material.depthWrite=false
  shadow.material.opacity=opacity
  return shadow
}

function banner(local:boolean) {
  return painted(384,784,ctx=>{
    ctx.beginPath()
    ctx.moveTo(0,0)
    ctx.lineTo(384,0)
    ctx.lineTo(384,710)
    ctx.lineTo(192,784)
    ctx.lineTo(0,710)
    ctx.closePath()
    ctx.clip()
    ctx.fillStyle='#153a33'
    ctx.fillRect(0,0,384,784)
    ctx.strokeStyle='#e2bc7b'
    ctx.lineWidth=4
    ctx.beginPath()
    ctx.moveTo(16,0)
    ctx.lineTo(16,697)
    ctx.lineTo(192,764)
    ctx.lineTo(368,697)
    ctx.lineTo(368,0)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(192,323,117,0,TAU)
    ctx.stroke()
    emblem(ctx,192,323,218,'#edca8e')
    ctx.font='34px Georgia, serif'
    ctx.fillStyle='#f9ebce'
    ctx.textAlign='center'
    ctx.fillText(local?'ÖSTERÄNG':'LINDÄNGEN',192,517)
    ctx.font='18px Arial, sans-serif'
    ctx.fillText(local?'V E N D E L S Ö':'R I D K L U B B',192,564)
    for (let i=0;i<384;i++) {
      ctx.fillStyle=`rgba(0,0,0,${0.12+0.12*Math.cos(i/17)+0.05*Math.cos(i/11)})`
      ctx.fillRect(i,0,1,784)
    }
  })
}
function clock() {
  return painted(384,384,ctx=>{
    ctx.translate(192,192)
    ctx.beginPath()
    ctx.arc(0,0,179,0,TAU)
    ctx.fillStyle='#f9f0e2'
    ctx.fill()
    ctx.lineWidth=13
    ctx.strokeStyle='#44362a'
    ctx.stroke()
    ctx.fillStyle='#25221e'
    for(let i=0;i<60;i++){
      ctx.fillRect(-2,-162,i%5?3:6,i%5?9:17)
      ctx.rotate(TAU/60)
    }
    ctx.font='bold 30px Arial'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    for(let i=1;i<=12;i++) ctx.fillText(String(i),Math.sin(i*TAU/12)*121,-Math.cos(i*TAU/12)*121)
    const now=new Date()
    ctx.save()
    ctx.rotate((now.getHours()+now.getMinutes()/60)*TAU/12)
    ctx.fillRect(-6,-86,12,100)
    ctx.restore()
    ctx.rotate(now.getMinutes()*TAU/60)
    ctx.fillRect(-4,-132,8,145)
  })
}

export function decorate(scene:Group,hall:Hall) {
  const local=hall!=='club'
  const club=banner(local)
  const {width,length}=halls[hall]
  const sx=width/22,sz=length/42
  for (const s of [-1,1]) {
    plate(scene,club,v(s*3.395*sx,3.892,20.722*sz),1.53,3.124,Math.PI)
    plate(scene,club,v(s*8.01*sx,3.196,-20.71*sz),1.1,2.25)
  }
  plate(scene,clock(),v(0,2.928,20.794*sz),1.25,1.25,Math.PI)
  const name=painted(1024,152,ctx=>{
    ctx.fillStyle='#153731'
    ctx.fillRect(0,0,1024,152)
    ctx.lineWidth=3
    ctx.strokeStyle='#d9b469'
    ctx.strokeRect(8,8,1008,136)
    ctx.font='65px Georgia,serif'
    ctx.fillStyle='#f2e4cf'
    ctx.textAlign='center'
    ctx.fillText(local?'ÖSTERÄNG   ·   '+halls[hall].name.toUpperCase():'LINDÄNGENS RIDKLUBB',512,99,956)
  })
  plate(scene,name,v(0,2.216,-20.509*sz),5.41,0.8)
  for(const [letter,x,z] of markers(hall)) {
    const sign=painted(256,308,ctx=>{
      ctx.fillStyle='#fffef9'
      ctx.fillRect(0,0,256,308)
      ctx.strokeStyle='#c2b9ad'
      ctx.lineWidth=6
      ctx.strokeRect(0,0,256,308)
      ctx.textAlign='center'
      ctx.fillStyle='#19211e'
      ctx.font='bold 209px Arial'
      ctx.fillText(letter,128,222)
      for (const x of [18,238]) for(const y of [18,290]) {
        ctx.fillStyle='#928574'
        ctx.fillRect(x-2,y-2,5,5)
      }
    })
    const angle=x ? -Math.sign(x)*halfPi : z>0?Math.PI:0
    const signMesh=plate(scene,sign,v(x*1.105*sx,1.244,x?z:Math.sign(z)*21.05*sz),0.51,0.61,angle)
    signMesh.rotateX(-0.12)
  }
}

// Draw large collections of details in a single call using per-vertex colours.
class Built {
  private parts:BufferGeometry[]=[]
  add(geom:BufferGeometry,p:Vector3,color:ColorRepresentation,rx=0,ry=0,rz=0) {
    const part=geom.index ? geom.toNonIndexed() : geom
    part.rotateX(rx).rotateY(ry).rotateZ(rz).translate(p.x,p.y,p.z)
    const colors=new Float32Array(part.attributes.position.count*3)
    const c=new Color(color)
    for(let j=0;j<colors.length;j+=3) {colors[j]=c.r;colors[j+1]=c.g;colors[j+2]=c.b}
    part.setAttribute('color',new Float32BufferAttribute(colors,3))
    this.parts.push(part)
  }
  box(p:Vector3,w:number,h:number,d:number,c:ColorRepresentation,rx=0,ry=0,rz=0) {
    this.add(new BoxGeometry(w,h,d),p,c,rx,ry,rz)
  }
  merge(parent:Group,cast=true) {
    const geo=mergeGeometries(this.parts)
    const mat=new MeshStandardMaterial({vertexColors:true,roughness:0.72,side:DoubleSide})
    const mesh=new Mesh(geo,mat)
    mesh.castShadow=cast
    mesh.receiveShadow=true
    parent.add(mesh)
    for(const g of this.parts) g.dispose()
    this.parts.length=0
    return mesh
  }
}

function flowers(group:Built,x:number,z:number,random:()=>number,colour:string) {
  const wood = '#473727'
  group.add(new CylinderGeometry(0.174,0.125,0.214,10),v(x,0.108,z),wood)
  group.add(new CylinderGeometry(0.184,0.18,0.046,10),v(x,0.217,z),'#73543a')
  group.add(new CylinderGeometry(0.168,0.168,0.011,10),v(x,0.24,z),'#2d281e')
  for(let i=0;i<27;i++) {
    const a=TAU*random()
    const offset=random()*0.13
    const y=0.277+random()*0.134
    const pos=v(x+Math.sin(a)*offset,y,z+Math.cos(a)*offset)
    const leaf=new ConeGeometry(0.033+random()*0.032,0.168+random()*0.09,4)
    leaf.scale(0.86,1,0.46)
    group.add(leaf,pos,['#50672e','#3d5a2e','#889248','#38542c'][i%4],random()*1.14,a)
    if(i%3===0) group.add(new SphereGeometry(0.034+0.015*random(),6,4),pos.add(v(0,0.087,0)),i%2===0?'#ffffe4':colour)
  }
}

function pole(parent:Group,height:number,width:number,colors:string[],z=0) {
  const builder=new Built()
  const count=9
  for(let i=0;i<count;i++) {
    const l=width/count
    const x=(i-(count-1)/2)*l
    builder.add(new CylinderGeometry(0.048,0.048,l+0.0006,16,1,true),v(x,0,0),colors[i%2],0,0,halfPi)
  }
  for(const s of [-1,1]) builder.add(new CylinderGeometry(0.049,0.049,0.038,16),v(s*width*0.49,0,0),'#e1decf',0,0,halfPi)
  const bar=builder.merge(parent)
  bar.position.set(0,height,z)
  return bar
}

function makeFence(f:Fence, contact:CanvasTexture,school=false) {
  const root=new Group()
  const random=randomSeed(85*f.number+9)
  const colours=palette[school||f.height===.4?0:(f.number-1)%palette.length]
  const standard=new Built()
  const barY=f.height-0.048
  const side=f.width*0.5
  const width=f.width-0.106
  const rear=f.oxer?0.522:0
  for(const s of [-1,1]) {
    const x=s*side
    for(const z of f.oxer?[0,rear]:[0]) {
      const highest=1.38+Math.max(0,barY-0.7)
      standard.box(v(x,highest/2,z),0.115,highest,0.123,'#fbf8eb')
      standard.box(v(x,highest+0.014,z),0.143,0.033,0.149,'#e1d9c7')
      standard.box(v(x,0.095,z),0.131,0.19,0.139,'#77746b')
      for(let j=0;j<4;j++) standard.box(v(x,0.038,z),j===0?0.114:0.066,0.051,0.85,'#999a8f',0,j*Math.PI/4)
      for(let y=0.225;y<highest-0.023;y+=0.073)
        standard.add(new CylinderGeometry(0.011,0.011,0.128,7),v(x,y,z),'#66584c',halfPi)
      standard.box(v(x-0.07*s,barY-0.06,z),0.075,0.033,0.131,'#8e8d82')
      if(z===0) standard.box(v(x-0.07*s,barY*0.5-0.046,z),0.075,0.024,0.117,'#777267')
      if(z===rear && !school) {
        standard.add(new CylinderGeometry(0.01,0.01,0.323,7),v(x,highest+0.164,z),'#efeee7')
        const flag = new Shape()
        flag.moveTo(0,0)
        flag.lineTo(s*0.239,0.069)
        flag.lineTo(0,0.152)
        flag.closePath()
        standard.add(new ShapeGeometry(flag),v(x,highest+0.15,z),s===-1?'#ce342b':'#f9f7ed')
      }
    }
    if(!school) flowers(standard,x+s*0.352,-0.005,random,colours[1])
    onGround(root,contact,v(x+s*0.143,0.009,0.05),1.59,1.17,0.625)
  }
  onGround(root,contact,v(0,0.008,-0.142),width*1.64,0.59,0.47)
  standard.merge(root)
  pole(root,0.051,width,colours,-0.21)
  if(f.height>0.48 && !school) pole(root,barY*0.5,width,[...colours].reverse())
  if(f.oxer) pole(root,barY-0.087,width,colours,0)
  const bar=pole(root,barY,width,colours,rear)
  root.position.set(f.x,0,f.z)
  root.rotation.y=f.heading
  if(school) return {root,bar,barY,rear}
  const number=painted(208,220,ctx=>{
    ctx.fillStyle='#faf9ee'
    ctx.fillRect(0,0,208,220)
    ctx.fillStyle='#192d26'
    ctx.font='bold 164px Arial'
    ctx.textAlign='center'
    ctx.fillText(String(f.number),104,169)
  })
  const placard=plate(root,number,v(-side-0.027,0.232,-0.391),0.338,0.371,Math.PI)
  placard.rotateX(-0.25)
  return {root,bar,barY,rear}
}

export class CourseScene {
  readonly root=new Group()
  private obstacles:ReturnType<typeof makeFence>[]=[]
  private contact=radial([[0,1],[0.33,0.64],[0.58,0.23],[1,0]])
  private course?: Course
  constructor(scene:Scene) {scene.add(this.root)}
  use(course:Course) {
    if(this.course===course) return
    this.course=course
    const mats=new Set<Material>()
    this.root.traverse(node=>{
      if(node instanceof Mesh) {
        node.geometry.dispose()
        mats.add(node.material)
      }
    })
    for(const mat of mats) {
      if(mat instanceof MeshBasicMaterial && mat.map && mat.map!==this.contact) mat.map.dispose()
      mat.dispose()
    }
    this.root.clear()
    this.obstacles=course.fences.map(f=>makeFence(f,this.contact,course.lesson))
    for(const obstacle of this.obstacles) this.root.add(obstacle.root)
    if(course.drill) {
      const flags=new Built()
      for(const {at,action} of trainingSteps(course)) {
        const {x,z,heading}=course.track.at(at)
        for(const s of [-1,1]) {
          const point=v(x+s*Math.cos(heading)*.97,.012,z-s*Math.sin(heading)*.97)
          const tone=action==='halt'?'#9c503a':'#28665a'
          flags.add(new CylinderGeometry(.138,.138,.022,10),point,tone)
          flags.add(new CylinderGeometry(.061,.108,.13,10),point.clone().setY(.085),tone)
          flags.add(new CylinderGeometry(.057,.066,.029,10),point.clone().setY(.149),'#fff4d2')
        }
      }
      flags.merge(this.root)
    }
    if(course.mode==='dressage') {
      const dressage=new Built()
      const rnd = randomSeed(154)
      for(const [letter,x,z] of markers(course.hall)) {
        const angle=x?-Math.sign(x)*halfPi:z>0?Math.PI:0
        const base=v(x*1.039,0.21,x?z:course.hall==='large'?z*.98:z*1.019)
        dressage.add(new CylinderGeometry(0.192,0.285,0.416,4,1,false,Math.PI/4),base,'#f9f4e3')
        const mark=painted(192,192,ctx=>{
          ctx.textAlign='center'
          ctx.fillStyle='#272720'
          ctx.font='bold 164px Arial'
          ctx.fillText(letter,96,152)
        })
        plate(this.root,mark,base.clone().add(v(0.182*Math.sin(angle),0,0.182*Math.cos(angle))),0.293,0.293,angle).rotateX(-0.155)
        flowers(dressage,base.x+(x?0:0.431),base.z+(x?0.415:0),rnd,'#f7cf8e')
      }
      dressage.merge(this.root)
    }
  }
  update(s:Frame, fallen:Map<number,number>) {
    this.obstacles.forEach(({bar,barY,rear},i)=>{
      const t=s.time-(fallen.get(i+1)??Infinity)
      if(t<0) {
        bar.position.set(0,barY,rear)
        bar.rotation.set(0,0,0)
        return
      }
      const hit=Math.sqrt((barY-0.048)/4.91)
      const bounce=Math.max(0,t-hit)
      bar.position.y=t<hit?barY-4.91*t*t:0.048+Math.max(0,Math.sin(bounce*15.3))*0.142*Math.exp(-bounce*6)
      const run=1-Math.exp(-3.1*t)
      bar.position.z=rear+0.89*run
      bar.rotation.set(-run*7.28,run*(i%2?-0.12:0.12),0.055*Math.sin(clampTime(t/hit)*Math.PI))
    })
  }
}
function clampTime(t:number) {return Math.min(1,Math.max(0,t))}
