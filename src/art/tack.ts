import type { Outfit } from '../sim/care'
import type { Motion } from '../sim/motion'
import {
  BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, DoubleSide,
  Float32BufferAttribute, Group, RepeatWrapping, SRGBColorSpace, TorusGeometry, Vector3
} from 'three'
import { clamp, mix, smooth, TAU } from '../sim/math'
import { batch, line, material, oval, solid } from './details'
import { v } from './rig'
import type { Horse } from './horse'
import type { Rider } from './rider'

export function surface(nx: number, ny: number, sample: (u: number, v: number) => Vector3) {
  const geo = new BufferGeometry()
  const positions: number[] = []
  const uvs: number[] = []
  const idx: number[] = []
  for (let j = 0;j<=ny;j++) for (let i=0;i<=nx;i++) {
    const point = sample(i/nx,j/ny)
    positions.push(point.x,point.y,point.z)
    uvs.push(i/nx, j/ny)
    if (i<nx && j<ny) {
      const n = j*(nx+1)+i
      idx.push(n,n+1,n+nx+1,n+1,n+nx+2,n+nx+1)
    }
  }
  geo.setAttribute('position',new Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new Float32BufferAttribute(uvs,2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

function quilting() {
  const image = document.createElement('canvas')
  image.width = image.height = 128
  const ctx = image.getContext('2d')!
  ctx.fillStyle = '#eeeeee'
  ctx.fillRect(0,0,128,128)
  for (let i=-1;i<2;i++) for (const dir of [-1,1]) {
    const y = dir===1 ? 0 : 128
    for (const [width, color, shift] of [[15,'#cbcbcb',0],[7,'#909090',0],[3,'#666666',0],[2,'#ffffff',4]] as const) {
      ctx.strokeStyle=color
      ctx.lineWidth=width
      ctx.beginPath()
      ctx.moveTo(0,y+i*128+shift)
      ctx.lineTo(128,y+128*(i+dir)+shift)
      ctx.stroke()
    }
  }
  const tex = new CanvasTexture(image)
  tex.colorSpace = SRGBColorSpace
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(6,5)
  tex.anisotropy = 4
  return tex
}

const leather = material(0x331e14,0.56)
const trim = material(0x1d1513,0.57)
const piping = material(0xdfb775,0.58,0.13)
const brass = material(0xe2bb77,0.29,0.59)
const steel = material(0xd0c8b9,0.27,0.61)
const leatherLight = material(0x553321,0.47)
const rubber = material(0x171719)
leather.side = DoubleSide

function saddle(horse: Horse) {
  const saddle = new Group(), cloth=new Group(), belt=new Group()
  horse.body.add(saddle,cloth,belt)
  const pad = material(0x143e33)
  pad.side = DoubleSide
  pad.bumpMap = pad.map = quilting()
  pad.bumpScale = 0.003
  const profile = new CatmullRomCurve3([v(0,1.435),v(0.081,1.425),v(0.163,1.386),v(0.222,1.332),
    v(0.26,1.267),v(0.277,1.185),v(0.281,1.099)])
  for (const s of [1,-1]) {
    const cover = (u: number,t: number) => {
      const round = 1 - Math.sqrt(1 - smooth(0.81,1,t) ** 2)
      const z = mix(-0.385 + round * 0.084,0.211 - round*0.044,u)
      const a = profile.getPoint(t)
      const hump = 0.046*smooth(-0.06,-0.38,z) + 0.152*smooth(0.033,0.234,z)
      a.y += hump * (1 - smooth(0,0.836,t))
      a.x *= s*(1-0.088*smooth(-0.16,-0.396,z)*smooth(0.68,1,t))
      a.z = z
      return a
    }
    solid(cloth,surface(22,18,cover),pad)
    const border = (offset: number) => {
      const points: Vector3[] = []
      for(let j=0;j<=20;j++) points.push(cover(offset,j/20*(1-offset)))
      for(let j=1;j<=23;j++) points.push(cover(mix(offset,1-offset,j/23),1-offset))
      for(let j=19;j>=0;j--) points.push(cover(1-offset,j/20*(1-offset)))
      return points
    }
    line(cloth,border(0),0.009,trim,64)
    line(cloth,border(0.015),0.0058,piping,64)
    line(cloth,border(0.032),0.003,leatherLight,64)

    const flap = (u: number,t: number) => {
      const a = cover(mix(0.21+0.137*t*t,0.91 - 0.099*t**4,u),0.15+t*(0.596+0.102*Math.sin(Math.PI*u)))
      a.x += s*(0.016 + 0.01*Math.sin(u*Math.PI))
      a.y += 0.012 * (1-t)
      return a
    }
    solid(saddle,surface(15,14,flap),leather)
    line(saddle,Array.from({length:22},(_,i) => flap(i/21,1)),0.005,trim,24)
    line(saddle,Array.from({length:12},(_,i) => flap(0,i/11)),0.005,trim,12)
    oval(saddle,v(0.246*s,1.27,0.091),0.026,0.122,0.046,leatherLight).rotation.x=-0.26
    oval(saddle,v(0.198*s,1.412,-0.088),0.077,0.073,0.179,trim).rotation.x=-0.035
    oval(saddle,v(0.231*s,1.408,0.048),0.012,0.014,0.014,brass)
    const girth = new CatmullRomCurve3([v(0,0.821,0.098),v(s*0.119,0.841,0.101),v(s*0.21,0.897,0.103),
      v(s*0.249,0.98,0.112),v(s*0.26,1.058,0.116),v(s*0.255,1.186,0.116)])
    solid(belt,surface(5,22,(u,t)=>{
      const p = girth.getPointAt(t)
      p.z += (u-0.5)*0.084
      return p
    }),leather)
    for (const dz of [-0.04,0.04]) line(belt,Array.from({length:18},(_,i) => {
      const p = girth.getPointAt(i/17)
      p.z += dz
      return p
    }),0.0055,trim)
    for(let i=0;i<2;i++){
      const buckle = solid(belt,new BoxGeometry(0.011,0.021,0.031),brass)
      buckle.position.set(s*0.262,1.061,0.093+i*0.045)
    }
  }
  oval(saddle,v(0,1.453,-0.097),0.207,0.049,0.27,trim)
  oval(saddle,v(0,1.493,-0.265),0.172,0.047,0.086,leather).rotation.x=0.25
  oval(saddle,v(0,1.478,0.079),0.184,0.064,0.075,leather)
  for(const g of [saddle,cloth,belt]) batch(g)
  return {saddle,cloth,belt,pad}
}

const bit = (s: number) => v(0.081*s,1.596,1.056)
function bridle(horse: Horse) {
  const head=new Group(), rings=new Group(), jaw=new Group(), band=new Group(), halter=new Group()
  const browEyes=new Group()
  const rope=material(0x35615a)
  horse.face.add(head,rings,band,jaw,browEyes,halter)
  for (const s of [1,-1]) {
    const nose = [v(0,1.68,1.152),v(s*0.041,1.674,1.148),v(s*0.067,1.656,1.124),
      v(s*0.077,1.635,1.078),v(s*0.068,1.601,1.024),v(s*0.04,1.566,1.006),v(0,1.556,1)]
    line(band,nose,0.013,leather,24,8)
    line(band,nose.map(p=>v(p.x*1.04,p.y+0.006,p.z+0.007)),0.0036,leatherLight,20)
    const brow = [v(0,1.898,1.005),v(s*0.059,1.898,0.986),v(s*0.096,1.903,0.94),v(s*0.112,1.907,0.878),v(s*0.1,1.91,0.833)]
    line(head,brow,0.0105,leather)
    line(head,brow.map(p=>v(p.x*1.025,p.y+0.003,p.z+0.007)),0.003,piping)
    const ring = solid(rings,new TorusGeometry(0.028,0.0048,8,24),steel)
    ring.rotation.y=Math.PI/2
    ring.position.copy(bit(s))
    line(head,[bit(s),v(s*0.095,1.671,1.003),v(s*0.118,1.743,0.942),v(s*0.121,1.826,0.875),
      v(s*0.111,1.914,0.824),v(0.07*s,1.966,0.814),v(0,1.981,0.805)],0.0092,leather,27)
    line(band,[v(s*0.075,1.632,1.065),v(s*0.107,1.689,0.976),v(s*0.123,1.753,0.921),
      v(s*0.119,1.826,0.855),v(s*0.109,1.907,0.817)],0.0055,trim)
    line(jaw,[v(s*0.097,1.925,0.814),v(0.128*s,1.812,0.796),v(s*0.13,1.711,0.78),
      v(s*0.097,1.61,0.79),v(0,1.561,0.824)],0.007,leather,22)
    for(const p of [v(s*0.12,1.89,0.837),v(s*0.128,1.766,0.925),v(s*0.092,1.627,1.035)]) {
      oval(head,p,0.005,0.01,0.008,brass)
    }
    line(halter,nose.map(p=>v(p.x*1.04,p.y+.018,p.z-.003)),.016,rope)
    line(halter,[v(.084*s,1.661,1.065),v(.123*s,1.734,.935),v(.128*s,1.811,.847),
      v(.11*s,1.889,.809),v(.068*s,1.948,.788),v(0,1.966,.793)],.014,rope)
    line(halter,[v(.125*s,1.785,.863),v(.126*s,1.672,.826),v(.087*s,1.589,.834),
      v(0,1.532,.91)],.012,rope)
    line(halter,[v(0,1.532,.91),v(0,1.545,.972),v(0,1.571,1.007)],.012,rope)
    for(const p of [v(s*.083,1.658,1.064),v(s*.13,1.785,.863),v(s*.007,1.53,.909)]) {
      const hook=solid(halter,new TorusGeometry(.019,.0039,6,16),brass)
      hook.rotation.y=Math.PI/2
      hook.position.copy(p)
    }
    const eye=oval(browEyes,v(s*.1128,1.822,.974),.0108,.0163,.0258,material(0x2a1810,.23))
    eye.rotation.y=-.584*s
    eye.rotation.x=.274
    const iris=oval(browEyes,v(s*.1192,1.822,.976),.007,.0129,.017,material(0x160e0a,.147))
    iris.rotation.y=-.48*s
    oval(browEyes,v(s*.1245,1.827,.977),.0021,.0026,.0032,material(0xfffcdd,.35))
  }
  for(const g of [head,rings,jaw,band,halter,browEyes]) batch(g)
  return {head,rings,jaw,band,halter}
}

function wrapLegs(horse: Horse) {
  return horse.legs.map(leg=>{
    const support = new Group()
    const {ankle,knee} = leg
    const radius = leg.front ? 0.058 : 0.067
    function band(t: number, len: number, r: number, mat: typeof trim) {
      const mesh = solid(support,new CylinderGeometry(r*0.97,r,len,17),mat)
      mesh.position.lerpVectors(ankle,knee,t)
      mesh.quaternion.setFromUnitVectors(v(0,1,0),knee.clone().sub(ankle).normalize())
    }
    band(0.402,0.171,radius,trim)
    for (const t of [0.226,0.55]) {
      band(t,0.028,radius+0.004,leatherLight)
      const stud = solid(support,new BoxGeometry(0.012,0.018,0.023),brass)
      stud.position.lerpVectors(ankle,knee,t)
      stud.position.x+=leg.s*(radius+0.002)
    }
    batch(support)
    support.matrixAutoUpdate=false
    return support
  })
}

/** Live, flexible straps. Their end points stay on the bit, hands and leathers. */
class Strap {
  private geo = new BufferGeometry()
  private held = [v(),v(),v(),v()]
  private loop = [v(),v(),v(),v(),v(),v(),v()]
  private curve = new CatmullRomCurve3(this.held)
  private a = v()
  private b = v()
  private up = v()
  private across = v()
  private point = v()
  private normals = v()
  constructor(parent: Group, private breadth: number, private vertical = false) {
    const indices = []
    for (let i=0;i<16;i++) for(let j=0;j<4;j++) {
      const a = 4*i+j
      const b = 4*i+(j+1)%4
      indices.push(a,b,a+4,b,b+4,a+4)
    }
    for (const name of ['position','normal']) this.geo.setAttribute(name,new Float32BufferAttribute(new Float32Array(17*4*3),3))
    this.geo.setIndex(indices)
    solid(parent,this.geo,leather,false).frustumCulled=false
  }

  update(a: Vector3,b: Vector3,s: number,slack: number,draped=false) {
    const p = this.held
    p[0].copy(a)
    p[1].lerpVectors(a,b,0.31)
    p[2].lerpVectors(a,b,0.72)
    p[3].copy(b)
    if(this.vertical) {
      p[1].x+=s*0.027
      p[2].x+=s*0.022
    } else {
      p[1].x+=s*0.051
      p[2].x+=s*0.058
      p[1].y-=slack
      p[2].y-=slack*0.86
    }
    // In the stall the reins hang in a loop over the crest instead of
    // ending in the rider's hand. Follow the shoulder around to the mane.
    if(draped) {
      const q=this.loop
      q[0].copy(a)
      q[1].lerpVectors(a,b,.30).setX(s*.12+.46*a.x)
      q[1].y-=.174
      q[2].set(s*.218,1.365,.603)
      q[3].set(s*.23,1.431,.439)
      q[4].set(s*.184,1.608,.352)
      q[5].set(s*.12,1.735,.325)
      q[6].copy(b)
    }
    this.curve.points=draped?this.loop:p
    const {position,normal} = this.geo.attributes
    for(let i=0;i<=16;i++) {
      this.curve.getPoint(i/16,this.a)
      this.curve.getTangent(i/16,this.b)
      this.across.set(1,0,0).cross(this.b).normalize()
      this.up.crossVectors(this.b,this.across).normalize()
      for(let j=0;j<4;j++) {
        const c = Math.cos(TAU/4*j), d=Math.sin(TAU/4*j)
        this.point.copy(this.a).addScaledVector(this.across,this.breadth*d).addScaledVector(this.up,0.0041*c)
        this.normals.copy(this.across).multiplyScalar(d).addScaledVector(this.up,c)
        position.setXYZ(i*4+j,this.point.x,this.point.y,this.point.z)
        normal.setXYZ(i*4+j,this.normals.x,this.normals.y,this.normals.z)
      }
    }
    normal.needsUpdate=position.needsUpdate=true
  }
}

function stirrup(parent: Group) {
  const frame = new Group()
  line(frame,[v(-0.062,0,0),v(-0.067,0.053,0),v(-0.038,0.109,0),v(0,0.126,0),v(0.038,0.109,0),v(0.067,0.053,0),v(0.062,0,0)],0.0062,steel,28,8)
  solid(frame,new BoxGeometry(0.135,0.014,0.041),steel)
  solid(frame,new BoxGeometry(0.128,0.007,0.039),rubber).position.y=0.009
  parent.add(frame)
  return frame
}
export class Tack {
  readonly pad: ReturnType<typeof saddle>['pad']
  private back:ReturnType<typeof saddle>
  private face:ReturnType<typeof bridle>
  private reinsGroup=new Group()
  private ironsGroup=new Group()
  private ridden=true
  private guards: Group[]
  private reins: Strap[]
  private irons: Group[]
  private straps: Strap[]
  private a=v()
  private b=v()
  constructor(root: Group, horse: Horse) {
    this.back=saddle(horse)
    this.pad=this.back.pad
    this.guards = wrapLegs(horse)
    root.add(...this.guards)
    this.face=bridle(horse)
    this.face.halter.visible=false
    root.add(this.reinsGroup)
    horse.body.add(this.ironsGroup)
    this.reins = [new Strap(this.reinsGroup,0.009),new Strap(this.reinsGroup,0.009)]
    this.irons = [stirrup(this.ironsGroup),stirrup(this.ironsGroup)]
    this.straps = [new Strap(this.ironsGroup,0.013,true),new Strap(this.ironsGroup,0.013,true)]
  }
  dress(o?:Outfit,bareback=false) {
    this.ridden=!o
    this.back.cloth.visible=o?.cloth??!bareback
    this.back.belt.visible=o?.belt??!bareback
    this.back.saddle.visible=this.ironsGroup.visible=o?.saddle??!bareback
    this.face.halter.visible=!!o?.halter
    this.reinsGroup.visible=o?.reins??true
    this.face.rings.visible=o?.bit??true
    this.face.head.visible=o?.crown??true
    this.face.jaw.visible=o?.jaw??true
    this.face.band.visible=o?.nose??true
    for(let i=0;i<4;i++) this.guards[i].visible=!o || !!(o.guards & (1<<i))
  }
  update(horse: Horse, rider: Rider, m: Motion) {
    for(let i=0;i<4;i++) this.guards[i].matrix.copy(horse.legs[i].cannon)
    for (let i=0;i<2;i++) {
      const s = i===0 ? 1 : -1
      const {a,b} = this
      a.copy(bit(s)).applyMatrix4(horse.face.matrix)
      if(this.ridden) b.copy(rider.hands[i]).applyMatrix4(horse.body.matrix)
      else b.set(0,1.767,.319).applyMatrix4(horse.body.matrix)
      const pressure=i===0?m.handL:m.handR
      this.reins[i].update(a,b,s,this.ridden?(.022+.068*clamp(1-m.speed/3.3))*(1-.82*pressure):0,!this.ridden)
      if(!this.ironsGroup.visible) continue
      const iron = this.irons[i]
      if(this.ridden) iron.position.copy(rider.soles[i])
      else iron.position.set(s*.31,1.11,-.021)
      iron.position.y-=.011
      iron.rotation.y = s*0.11
      b.copy(iron.position)
      b.y+=0.122
      this.straps[i].update(a.set(s*0.256,1.404,-0.024),b,s,0)
    }
  }
}
