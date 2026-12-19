import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, DoubleSide, FogExp2, Group,
  HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry,
  RepeatWrapping, Scene, TorusGeometry, type Material, type Texture,
} from 'three'
import { batch, line, material, solid } from '../art/details'
import { v } from '../art/rig'
import type { Team } from '../art/team'
import type { Care, Point } from '../sim/care'
import { clamp, damp, randomSeed } from '../sim/math'
import { restMotion } from '../sim/motion'
import { horses, horseSize } from '../sim/stable'
import { painted, radial } from './arena'

const box=(group:Group,mat:Material,x:number,y:number,z:number,w:number,h:number,d:number)=>{
  const m=solid(group,new BoxGeometry(w,h,d),mat,false)
  m.position.set(x,y,z)
  return m
}
function floorTexture() {
  const rand=randomSeed(583)
  return painted(1024,1024,ctx=>{
    ctx.fillStyle='#584e42'
    ctx.fillRect(0,0,1024,1024)
    for(let i=0;i<87000;i++){
      const n=rand()
      ctx.fillStyle=n>.61?'#a493782e':'#271d123b'
      ctx.fillRect(rand()*1024,rand()*1024,n*4,rand()*3)
    }
    for(let i=0;i<9500;i++) {
      const x=rand()*1024,y=rand()*1024
      const rim=Math.max(Math.abs(512-x),Math.abs(512-y))
      if(rand()>((rim-100)/380)**2+.02) continue
      ctx.strokeStyle=['#a88a53','#cfac67','#b59255','#826033','#5a3e21'][i%5]
      ctx.lineWidth=.6+rand()*1.8
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.lineTo(x+(rand()-.5)*36,y+(rand()-.5)*36)
      ctx.stroke()
    }
  })
}
function timber(source:Texture,tone:number) {
  const map=source.clone()
  map.repeat.set(.36,1.3)
  map.wrapS=map.wrapT=RepeatWrapping
  map.needsUpdate=true
  return new MeshStandardMaterial({map,color:tone,roughness:.79})
}
function paintSign(map:CanvasTexture,name:string) {
  const ctx=map.image.getContext('2d')!
  ctx.fillStyle='#193932'
  ctx.fillRect(0,0,768,256)
  ctx.strokeStyle=ctx.fillStyle='#ecd6a5'
  ctx.lineWidth=4
  ctx.strokeRect(10,10,748,236)
  ctx.textAlign='center'
  ctx.font='bold 34px Georgia'
  ctx.fillText('Ö S T E R Ä N G',384,65)
  ctx.font='108px Georgia'
  ctx.fillText(name,384,183)
  map.needsUpdate=true
}
function room(wood:Texture,sky:Texture,sign:CanvasTexture) {
  const g=new Group(),rand=randomSeed(66213)
  const boards=[0xaa6843,0x965c39,0x945333,0xa5643e,0x995937].map(t=>timber(wood,t))
  const frame=timber(wood,0x613721)
  const green=material(0x244136,.52,.085),dark=material(0x32271f)
  const enamel=material(0xede6d7),metal=material(0x484742,.46,.38)
  const bronze=material(0xc5934a,.39,.45)
  const outside=sky.clone()
  outside.repeat.set(.27,.188)
  outside.offset.set(.24,.444)
  outside.needsUpdate=true
  const glass=new MeshBasicMaterial({map:outside,color:new Color(2.36,2.1,1.68)})
  // Back wall, stall partitions and high windows. Keep the opposite side
  // open to the camera. The complete backdrop is mirrored for the off side.
  for(let n=-2;n<=2;n++){
    const z=n*3.48
    box(g,dark,-2.116,.733,z,.13,1.47,3.54)
    for(let k=0;k<23;k++){
      const f=box(g,boards[Math.floor(rand()*5)],-2.02,.746,z-1.65+k*.1496,.065,1.47,.1465)
      f.geometry.attributes.uv.array.forEach((value,i,arr)=>{arr[i]=value+(i%2?.2*k:.13*k)})
    }
    box(g,green,-1.978,1.419,z,.097,.098,3.48)
    box(g,green,-1.977,.107,z,.098,.195,3.48)
    box(g,frame,-2.054,3.45,z,.17,1.04,3.48)
    const pane=solid(g,new PlaneGeometry(3.43,1.69),glass,false)
    pane.rotation.y=Math.PI/2
    pane.position.set(-2.154,2.235,z)
    for(let j=0;j<=4;j++) box(g,enamel,-2.089,2.25,z-1.71+j*.855,.047,1.55,.041)
    for(const y of [1.507,2.33,3.021]) box(g,enamel,-2.082,y,z,.066,.065,3.477)
    for(let k=0;k<23;k++) {
      const rod=solid(g,new CylinderGeometry(.011,.013,1.481,8),metal,false)
      rod.position.set(-1.986,2.201,z-1.655+k*.15)
    }
    box(g,green,-1.961,2.949,z,.121,.113,3.45)
    box(g,green,-1.976,1.491,z-1.715,.167,2.976,.157)
    box(g,green,-1.976,1.491,z+1.715,.167,2.976,.157)
    box(g,frame,-1.845,2,z+1.735,.164,4,.187)
    box(g,frame,0,3.416,z+1.735,8.2,.23,.186)
    const brace=box(g,frame,-1.425,3.021,z+1.735,.105,1.25,.134)
    brace.rotation.z=-Math.PI*.24
    for(const y of [.265,1.327,2.854]) for(const dir of [-1,1]){
      const head=solid(g,new CylinderGeometry(.021,.021,.019,8),bronze,false)
      head.rotation.z=Math.PI/2
      head.position.set(-1.879,y,z+dir*1.704)
    }
  }
  box(g,frame,-1.96,3.122,0,.24,.225,17.4)
  box(g,dark,0,3.998,0,12,.1,17.4)
  for(const z of [-5.07,5.07]) {
    box(g,frame,0,1.94,z,12,4,.135)
    for(let i=0;i<25;i++) box(g,boards[i%5],.14,.075+i*.15,z*.98,8,.146,.1)
  }
  // Nameplate, leather loops and hanging brass rings.
  box(g,bronze,-1.958,1.119,-1.055,.046,.414,1.219)
  const plate=solid(g,new PlaneGeometry(1.19,.394),new MeshStandardMaterial({map:sign}),false)
  plate.position.set(-1.932,1.12,-1.054)
  plate.rotation.y=Math.PI/2
  for(const z of [1.776,-1.798,2.08]) {
    box(g,bronze,-1.671,1.734,z,.177,.04,.05)
    const loop=solid(g,new TorusGeometry(.127,.014,7,36),z>0?green:dark,false)
    loop.scale.y=3.67
    loop.rotation.y=Math.PI/2
    loop.position.set(-1.647,1.287,z)
    const ring=solid(g,new TorusGeometry(.045,.008,8,24),bronze,false)
    ring.rotation.y=Math.PI/2
    ring.position.set(-1.651,.803,z)
  }
  const bucket=solid(g,new CylinderGeometry(.205,.153,.326,32,1,true),green,false)
  green.side=DoubleSide
  bucket.position.set(-1.43,.166,1.23)
  const lip=solid(g,new TorusGeometry(.209,.012,8,32),green,false)
  lip.rotation.x=Math.PI/2
  lip.position.set(-1.43,.329,1.23)
  line(g,[v(-1.43,.292,1.42),v(-1.198,.309,1.23),v(-1.43,.292,1.03)],.006,metal)
  const water=solid(g,new CylinderGeometry(.19,.178,.08,32),material(0x284146,.25),false)
  water.position.set(-1.43,.21,1.23)
  // Bales of hay, with individual dark and light stalks in the texture.
  const hay=painted(512,256,ctx=>{
    ctx.fillStyle='#9c7236'
    ctx.fillRect(0,0,512,256)
    for(let i=0;i<14000;i++){
      const x=rand()*512,y=rand()*256
      ctx.strokeStyle=['#6e563577','#edc976aa','#a58041b8','#4b432577'][i%4]
      ctx.lineWidth=.5+rand()*1.3
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.lineTo(x+rand()*56-28,y+rand()*15-7)
      ctx.stroke()
    }
  })
  const bale=new MeshStandardMaterial({map:hay})
  for(const [x,y,z] of [[-1.462,.221,-2.59],[-1.43,.666,-2.628],[-1.44,.221,-3.756]]){
    box(g,bale,x,y,z,.61,.437,1.085)
    for(const dz of [-.29,.29]) box(g,dark,x,y,z+dz,.614,.441,.014)
  }
  const map=floorTexture()
  map.wrapS=map.wrapT=RepeatWrapping
  map.repeat.set(2,2)
  map.offset.set(.5,.5)
  const floor=solid(g,new PlaneGeometry(11,11),new MeshStandardMaterial({map,roughness:.94}),false)
  floor.rotation.x=-Math.PI/2
  floor.position.y=-.008
  batch(g)
  return g
}

const shots={
  body:{y:1.04,z:.054,width:3.26,height:2.435},
  head:{y:1.747,z:.995,width:1.13,height:.893},
  neck:{y:1.56,z:.661,width:1.87,height:1.254},
  leg:{y:.49,z:-.06,width:2.24,height:1.314},
  back:{y:1.22,z:.05,width:2.18,height:1.226},
}
export type Framing={top:number,bottom:number}
export class Stall {
  readonly scene=new Scene()
  readonly eye=new PerspectiveCamera(38,1,.038,29)
  readonly sun=new DirectionalLight(0xffe6bf,2.19)
  private sign=painted(768,256,()=>{})
  private scenery:Group
  private motion=restMotion()
  private rope=new Group()
  private clip=v()
  private tether=v(0,1.346,2.273)
  private axis=v(0,0,1)
  private span=v()
  private tmp=v()
  private aim=v()
  private footing:Mesh[]
  private angle=.19
  private depth=4
  private elevation=0
  private snap=true
  private previousSide=1
  private lastChange=0
  private response=0
  private key=new DirectionalLight(0xfff0d7,1.735)
  focus=4
  constructor(private team:Team,wood:Texture,sky:Texture) {
    this.scenery=room(wood,sky,this.sign)
    const {scene,sun,key}=this
    scene.background=new Color(0x705038)
    scene.fog=new FogExp2(0xf9d3a6,.036)
    const ambient=new HemisphereLight(0xfffafa,0xecc298,1.71)
    sun.castShadow=true
    sun.shadow.mapSize.set(1024,1024)
    Object.assign(sun.shadow.camera,{left:-2.05,right:2.05,top:2.05,bottom:-2.05,near:.1,far:16})
    sun.shadow.normalBias=.007
    sun.shadow.bias=-.00038
    sun.shadow.radius=3.2
    scene.add(this.scenery,ambient,key,sun,sun.target)
    const mat=material(0x405e4e)
    // Independent world-space endpoints. The clip follows the halter,
    // the tie ring remains fixed to the post as the pony breathes.
    const brass=material(0xbd965b,.35,.4)
    line(this.rope,[v(),v(0,-.214,.38),v(0,-.243,.766),v(0,0,1.35)],.012,mat,32)
    line(this.rope,[v(),v(0,-.036,.058),v(0,-.092,.131)],.014,brass)
    const post=new Group()
    box(post,timber(wood,0x704326),0,.746,2.413,.155,1.51,.157)
    box(post,mat,0,1.521,2.413,.175,.064,.175)
    box(post,mat,0,1.344,2.341,.163,.161,.044)
    const ring=solid(post,new TorusGeometry(.051,.009,9,24),brass,false)
    ring.rotation.y=Math.PI/2
    ring.position.set(0,1.346,2.294)
    line(post,[v(0,1.34,2.288),v(.061,1.297,2.259),v(.026,1.242,2.283),v(0,1.315,2.3),v(.003,1.339,2.272),v(0,1.11,2.248)],.013,mat)
    scene.add(this.rope,post)
    const shade=radial([[0,.87],[.31,.54],[.74,.19],[1,0]])
    this.footing=Array.from({length:5},(_,i)=>{
      const shadow=solid(this.scene,new PlaneGeometry(i===4?1.36:.315,i===4?2.59:.36),
        new MeshBasicMaterial({map:shade,transparent:true,color:0x160d08,opacity:i===4?.72:.85,depthWrite:false}),false)
      shadow.rotation.x=-Math.PI/2
      shadow.position.y=-.002
      return shadow
    })
  }
  enter(c:Care,pad:string) {
    const {team}=this
    this.scene.add(team.root)
    team.mount(c.mount)
    team.tack.pad.color.set(pad)
    team.root.position.set(0,0,0)
    team.root.rotation.set(0,0,0)
    team.person.visible=false
    this.motion=restMotion()
    this.motion.size=horseSize(c.mount)
    this.lastChange=c.revision
    this.response=0
    this.snap=true
    paintSign(this.sign,horses[c.mount].name)
  }
  leave() {
    this.rope.visible=false
    this.team.person.visible=true
    this.team.tack.dress()
  }
  update(c:Care,dt:number,{top,bottom}:Framing) {
    const {team,motion:m,eye,sun,key,aim}=this
    const scale=m.size
    m.time+=dt
    m.raised=damp(m.raised,c.lifted?1:0,11,dt)
    if(c.lifted) m.foot=c.task!.foot!
    if(m.raised<.002) m.foot=-1
    const side=c.side
    const flipped=this.previousSide!==side
    this.previousSide=side
    this.snap ||= flipped
    this.scenery.rotation.y=side===1?0:Math.PI
    sun.position.set(-side*4.85,5.34,-1.83)
    key.position.set(side*3.55,3.4,4.87)
    // A stroke settles the poll and the ears. During bridling, keep the
    // head a little lower. The bit and halter follow the moving face.
    const tool=c.job?.tool
    if(c.revision!==this.lastChange) {
      this.lastChange=c.revision
      if(tool==='brush'||tool==='rub'||tool==='mane'||tool==='sponge'||
        tool==='halter' && c.done===1) this.response=1
    }
    this.response=damp(this.response,0,.92,dt)
    m.relaxation=damp(m.relaxation,tool==='bridle'?.51:this.response,4.4,dt)
    m.flexion=(.24+.17*this.response)*side+.125*Math.sin(m.time*.895)
    team.tack.dress(c.outfit)
    this.rope.visible=c.outfit.tied
    team.update(m)
    team.root.updateMatrixWorld(true)
    this.clip.set(0,1.528,.911).applyMatrix4(team.horse.face.matrix).applyMatrix4(team.root.matrixWorld)
    this.rope.position.copy(this.clip)
    this.span.subVectors(this.tether,this.clip)
    this.rope.scale.z=this.span.length()/1.35
    this.rope.quaternion.setFromUnitVectors(this.axis,this.span.normalize())
    for(let i=0;i<4;i++) {
      const pt=team.horse.legs[i].hoof
      this.footing[i].position.set(pt.x*scale*1.055,0,pt.z*scale*1.085)
      this.footing[i].visible=i!==m.foot || m.raised<.09
    }
    const w=innerWidth,h=innerHeight
    const frame=shots[c.view]
    const space=Math.max(152,h-top-bottom)
    const vertical=Math.max(frame.height*h/space,frame.width*h/w)*scale
    const blend=(a:number,b:number)=>this.snap?b:damp(a,b,10,dt)
    this.depth=blend(this.depth,clamp(vertical*1.27,1.57,6.17))
    this.angle=blend(this.angle,c.view==='head'?.49:c.view==='leg'?.215:.172)
    this.elevation=blend(this.elevation,c.view==='leg'?.415:c.view==='body'?.421:.097)
    aim.set(0,blend(aim.y,frame.y*scale),blend(aim.z,frame.z*scale))
    eye.position.set(side*Math.cos(this.angle)*this.depth,aim.y+this.elevation,aim.z+Math.sin(this.angle)*this.depth)
    eye.lookAt(aim)
    this.focus=eye.position.distanceTo(aim)
    eye.fov=blend(eye.fov,2*Math.atan2(vertical*.5,this.focus)*180/Math.PI)
    eye.setViewOffset(w,h,0,(bottom-top)*.5,w,h)
    eye.updateMatrixWorld()
    this.snap=false
  }
  project(at:Point,side:number,face=false,foot?:number) {
    const point=this.tmp.set(at[0]*side,at[1],at[2])
    if(foot===undefined) point.applyMatrix4(face?this.team.horse.face.matrix:this.team.horse.body.matrix)
    point.applyMatrix4(this.team.root.matrixWorld).project(this.eye)
    return {x:(1+point.x)*innerWidth/2,y:(1-point.y)*innerHeight/2}
  }
}
