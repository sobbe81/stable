import {
  AdditiveBlending, BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Mesh, MeshBasicMaterial,
  Object3D, PlaneGeometry, Points, Quaternion, Scene, ShaderMaterial,
} from 'three'
import { clamp, randomSeed, smooth, TAU } from '../sim/math'
import { jumpPose } from '../sim/motion'
import type { Trail } from '../sim/trail'
import type { Frame } from '../sim/ride'
import type { Team } from '../art/team'
import { v } from '../art/rig'
import { painted, radial } from './arena'

const flat=-Math.PI/2
const dummy=new Object3D()
const count=136
function dustInLight() {
  const geo=new BufferGeometry()
  const rnd=randomSeed(3887)
  const verts=[]
  for(let i=0;i<1890;i++) verts.push(rnd()*16-10.95,rnd()*4.6,rnd()*42-21)
  geo.setAttribute('position',new Float32BufferAttribute(verts,3))
  const mat=new ShaderMaterial({
    uniforms:{uTime:{value:0}},transparent:true,depthWrite:false,blending:AdditiveBlending,
    vertexShader:`
      uniform float uTime;
      varying float vAlpha;
      void main(){
        vec3 p=position;
        p.y+=0.12*sin(p.x*3.1+p.z+uTime*0.68);
        p.x+=0.22*sin(p.y+p.z*2.7+uTime*0.55);
        p.z+=0.17*cos(p.x*4.1+uTime*0.41);
        float y=p.y+0.328*(11.2+p.x);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(6.7/max(0.1,-mv.z),1.,3.7);
        float shaft=1.-smoothstep(0.31,1.02,abs(y-3.5));
        vAlpha=(0.026+shaft*0.53)*(1.-smoothstep(2.,16.,-mv.z));
      }`,
    fragmentShader:`
      varying float vAlpha;
      void main(){
        float d=distance(gl_PointCoord,vec2(.5));
        gl_FragColor=vec4(1.,.823,.568,vAlpha*(1.-smoothstep(.2,.52,d)));
        #include <colorspace_fragment>
      }`
  })
  return new Points(geo,mat)
}

function imprint() {
  const rnd=randomSeed(86)
  const tex=painted(128,156,ctx=>{
    ctx.strokeStyle='#fff'
    ctx.lineWidth=12
    ctx.lineCap='round'
    ctx.filter='blur(3px)'
    ctx.beginPath()
    ctx.ellipse(64,78,40,47,0,Math.PI*0.24,Math.PI*0.76,true)
    ctx.stroke()
    ctx.filter='none'
    for(let i=0;i<1600;i++) {
      const t=rnd()*TAU
      const r=rnd()
      ctx.fillStyle=`rgba(255,255,255,${rnd()*0.72})`
      ctx.fillRect(64+Math.sin(t)*62*r,77+Math.cos(t)*75*r,1.31,1.9)
    }
  })
  const imprints=new InstancedMesh(new PlaneGeometry(0.218,0.294),
    new MeshBasicMaterial({map:tex,color:0x442d17,transparent:true,depthWrite:false,opacity:0.369}),count)
  imprints.count=0
  imprints.frustumCulled=false
  return imprints
}
const flatten=new Quaternion().setFromAxisAngle(v(1,0,0),flat)
const makeContact=(tex:ReturnType<typeof radial>)=>{
  const mesh=new Mesh(new PlaneGeometry(1,1),new MeshBasicMaterial({map:tex,color:0x261506,transparent:true,depthWrite:false}))
  mesh.rotation.x=flat
  mesh.renderOrder=1
  return mesh
}
function kick(tex:ReturnType<typeof radial>) {
  const mesh=new Mesh(new PlaneGeometry(1,1),new MeshBasicMaterial({map:tex,transparent:true,color:0xd9ba86,depthWrite:false}))
  mesh.visible=false
  mesh.renderOrder=4
  return {mesh,age:1,velocity:v(),density:0}
}

export class Traces {
  private floor=radial([[0,1],[0.2,0.78],[0.5,0.3],[1,0]])
  private spray=radial([[0,0.91],[0.22,0.79],[0.58,0.3],[1,0]])
  private dust=dustInLight()
  private print=imprint()
  private body=makeContact(this.floor)
  private feet=Array.from({length:4},()=>makeContact(this.floor))
  private puffs=Array.from({length:18},()=>kick(this.spray))
  private track=0
  private puff=0
  private prevY=[0,0,0,0]
  private world=v()
  private previous=-1
  private oldTime=0
  private rnd=randomSeed(413)
  constructor(scene:Scene|Group,primary=true) {
    const group=new Group()
    if(primary) group.add(this.dust)
    group.add(this.print,this.body,...this.feet,...this.puffs.map(p=>p.mesh))
    scene.add(group)
  }
  clear() {
    this.print.count=0
    this.track=0
    this.previous=-1
    this.puffs.forEach(p=>{p.mesh.visible=false;p.age=1})
    this.prevY.fill(0)
  }
  evening(on:boolean) {
    this.dust.visible=!on
  }
  update(s:Frame,team:Team,camera:Object3D,trail?:Trail) {
    const {feet,print}=this
    const dt=s.time-this.oldTime
    this.oldTime=s.time
    if (s.reset!==this.previous || dt<0 || dt>0.34) {
      this.clear()
      this.previous=s.reset
    }
    const jump=jumpPose(s.jump,s.height)
    this.dust.material.uniforms.uTime.value=s.time
    this.body.scale.set(1.81,3.54,1)
    this.body.rotation.set(flat,s.heading,0,'YXZ')
    this.body.position.set(s.x,team.root.position.y+(trail?.025:.006),s.z)
    if(trail) this.body.quaternion.copy(team.root.quaternion).multiply(flatten)
    this.body.material.opacity=0.379-0.276*jump.up
    const sx=Math.sin(s.heading), cz=Math.cos(s.heading)
    for(let i=0;i<4;i++) {
      const foot=feet[i]
      const pos=this.world.copy(team.horse.legs[i].hoof).applyMatrix4(team.root.matrixWorld)
      const surface=trail?.height(pos.x,pos.z)??0
      pos.y-=surface
      const close=1-smooth(0.03,0.257,pos.y)
      foot.position.set(pos.x,surface+(trail?.016:.009),pos.z)
      foot.scale.set(0.41,0.536,1)
      foot.rotation.set(flat,s.heading,0,'YXZ')
      if(trail) foot.quaternion.copy(this.body.quaternion)
      foot.material.opacity=close*0.719
      if(pos.y<0.043 && this.prevY[i]>=0.043 && s.speed>0.4) {
        if(trail?.deck(pos.x,pos.z)) {this.prevY[i]=pos.y;continue}
        dummy.position.set(pos.x,surface+(trail?.01:.0036),pos.z)
        dummy.rotation.set(flat,s.heading+this.rnd()*0.17-0.085,0,'YXZ')
        if(trail) dummy.quaternion.copy(foot.quaternion)
        dummy.updateMatrix()
        print.setMatrixAt(this.track++%count,dummy.matrix)
        print.instanceMatrix.needsUpdate=true
        print.count=Math.min(count,print.count+1)
        for(let j=0;j<(s.speed>4.33 ? 3:2);j++) {
          const p=this.puffs[this.puff++%this.puffs.length]
          p.mesh.position.set(pos.x,surface+.033,pos.z)
          p.age=0
          p.mesh.visible=true
          const force=(this.rnd()*0.626+0.317)*s.speed*0.135
          p.velocity.set(-sx*force+(this.rnd()-0.5)*0.43,0.115+this.rnd()*0.23+force*0.15,-cz*force+(this.rnd()-0.5)*0.43)
          p.density=(0.093+this.rnd()*0.21)*clamp(s.speed/5.34)
        }
      }
      this.prevY[i]=pos.y
    }
    for(const p of this.puffs) {
      if(!p.mesh.visible) continue
      p.age+=dt*1.14
      if(p.age>=1) {p.mesh.visible=false; continue}
      p.mesh.position.addScaledVector(p.velocity,dt)
      p.mesh.quaternion.copy(camera.quaternion)
      p.mesh.scale.set(0.22+p.age*0.695,0.193+p.age*0.594,1)
      p.mesh.material.opacity=(1-p.age)**2*p.density
    }
  }
}
