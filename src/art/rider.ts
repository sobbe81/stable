import { CatmullRomCurve3, DoubleSide, Group, Matrix4, Mesh, MeshStandardMaterial, TubeGeometry } from 'three'
import { clamp, smooth, TAU, randomSeed } from '../sim/math'
import type { Motion } from '../sim/motion'
import type { HorsePose } from './horse'
import { attributes, pivot, segment, skin, twoBones, v } from './rig'
import { batch, material, oval, solid } from './details'

const seat = v(0,0.031,-0.01)
const neck = v(0,0.623,-0.032)
const scale = 0.92
const sides = [1,-1]
const shoulder = sides.map(s => v(s * 0.178,0.527,-0.044))
const elbow = sides.map(s => v(s * 0.211,0.247,-0.037))
const hand = sides.map(s => v(s * 0.234,-0.08,0.015))
const hip = sides.map(s => v(s * 0.094,0.023,0))
const knee = sides.map(s => v(s * 0.095,-0.374,-0.003))
const heel = sides.map(s => v(s * 0.097,-0.837,-0.046))

function rigRider(mesh: Mesh) {
  const suit = mesh.material as MeshStandardMaterial
  suit.side = DoubleSide
  const geo = mesh.geometry
  const p = geo.attributes.position
  const arm = new Uint8Array(p.count)
  const crop = new Uint8Array(p.count)
  attributes(geo, (x, y, z, i) => {
    const s = x > 0 ? 1 : -1
    const start = x > 0 ? 2 : 7
    const a = Math.abs(x)
    // At the hip the glove and the light breeches are millimetres apart.
    const threshold = (y<0 && Math.abs(z)<0.031 ? 0.2 : 0.198)
      - 0.049 * smooth(0.06,0.29,y) + 0.008 * smooth(0.3,0.53,y)
    if (y < -0.197 && a > 0.2) crop[i] = 1
    if (y > 0.579 && (a < 0.113 || y > 0.642)) return [0,1,smooth(0.587,0.674,y)]
    if (a > threshold && y < 0.63) {
      arm[i] = 1
      if (y > 0.314) return [start,0,smooth(0.365,0.604,y)]
      if (y < -0.032) {
        // Close the fingers of the open hand around the rein.
        p.setXYZ(i, x, -0.032+(y+0.032)*0.55, z - (y+0.032)*0.096)
      }
      return [start+1, start,smooth(0.167,0.317,y)]
    }
    const legStart = start + 2
    if (y < -0.57) return [legStart+2,legStart+1,smooth(-0.88,-0.762,y)]
    if (y < -0.17) return [legStart+1,legStart,smooth(-0.447,-0.294,y)]
    if (y < 0.089) {
      const t = smooth(0.077,-0.105,y) * smooth(0,0.048,a+Math.max(0,-y-0.058)*0.77)
      p.setX(i,x + s*0.026*t)
      return [0,legStart,t]
    }
    return [0,0,0]
  })
  // Release the sleeve from the jacket and remove the crop of the standing scan.
  const source = geo.index!
  const indices: number[] = [], arms:number[]=[]
  for (let i=0; i<source.count; i+=3) {
    const a = source.getX(i)
    const b = source.getX(i+1)
    const c = source.getX(i+2)
    if (crop[a] || crop[b] || crop[c]) continue
    if ((arm[a] !== arm[b] || arm[b] !== arm[c]) && Math.min(p.getY(a),p.getY(b),p.getY(c)) < 0.508) continue
    if ((p.getX(a)>0 !== p.getX(b)>0 || p.getX(b)>0 !== p.getX(c)>0)
        && Math.max(p.getY(a),p.getY(b),p.getY(c)) < -0.068) continue
    if(arm[a] && arm[b] && arm[c]) arms.push(a,b,c)
    else indices.push(a,b,c)
  }
  // Keep the rider's own hands in view from the saddle. The same skinning
  // transforms drive both views, including the release over a fence.
  geo.setIndex(arms.concat(indices))
  return arms.length
}

function makeHair() {
  const hair = new Group()
  const rnd = randomSeed(79)
  const colors = [material(0x513124),material(0x3c251a),material(0x664029),material(0x714832)]
  for (let i=0;i<85;i++) {
    const x = (rnd()-0.5)*0.069
    const y = rnd()*0.047
    const z = rnd()*0.042
    const curve = new CatmullRomCurve3([v(x*0.27,0.019,0.023),v(x*0.43,y*0.38-0.01,-0.021),
      v(x*0.86,y-0.044,-0.047-z),v(x*1.13+0.006,y-0.13,-0.072-z*1.34),
      v(x*1.49+0.017,y-0.19-rnd()*0.094,-0.096-z*1.53)])
    const tuft = new TubeGeometry(curve,12,i<60?0.009:0.002,4)
    const p = tuft.attributes.position
    const center = v()
    const vert = v()
    for (let j=0; j<p.count; j++) {
      const t = Math.floor(j/5)/12
      curve.getPointAt(t, center)
      vert.fromBufferAttribute(p,j).lerp(center, smooth(0.52,1,t)*0.97)
      p.setXYZ(j,vert.x,vert.y,vert.z)
    }
    solid(hair,tuft,colors[i%4])
  }
  oval(hair, v(0,0,-0.012),0.025,0.022,0.024,material(0x211c1a))
  batch(hair)
  hair.matrixAutoUpdate = false
  return hair
}

// Lining beneath the jacket and inner sleeves where the arms articulate.
function makeLining(body: Group) {
  const parts: { group: Group, index: number }[] = []
  function part(index: number) {
    const group = new Group()
    group.matrixAutoUpdate = false
    body.add(group)
    parts.push({ group, index })
    return group
  }
  const coat = material(0x181821)
  const white = material(0xdfdcd8)
  const torso = part(0)
  oval(torso,v(0,0.405,-0.023),0.163,0.21,0.113,coat)
  oval(torso,v(0,0.112,-0.009),0.171,0.188,0.121,coat)
  oval(torso,v(0,0.002,-0.003),0.19,0.051,0.122,coat)
  oval(torso,v(0,-0.034,-0.012),0.165,0.084,0.117,white)
  for (let i=0;i<2;i++) {
    const b = 2+5*i
    const s = sides[i]
    oval(part(b),v(s*0.19,0.403,-0.037),0.051,0.178,0.059,coat).rotation.z = s*0.095
    oval(part(b+1),v(s*0.221,0.107,-0.01),0.049,0.165,0.052,coat).rotation.x = -0.16
    oval(part(b+2),v(s*0.118,-0.147,0.001),0.065,0.134,0.063,white)
  }
  batch(torso)
  return parts
}
export class Rider {
  private bones: Matrix4[]
  private hair = makeHair()
  private lining: ReturnType<typeof makeLining>
  private seatCenter = v()
  private anchor = v()
  private work = new Matrix4()
  private hip = v()
  private joint = v()
  private arm = v()
  private armJoint = v()
  readonly hands = [v(),v()]
  private ankle = v()
  readonly soles = [v(),v()]
  readonly eyes = v()
  readonly body: Group
  private readonly armCount:number
  bareback=false
  private fromSaddle=false

  constructor(body: Group, private mesh: Mesh) {
    this.body = body
    this.armCount=rigRider(mesh)
    this.bones = skin(body,mesh,12)
    this.lining = makeLining(body)
    body.add(this.hair)
  }
  saddleView(on:boolean) {
    if(this.fromSaddle===on) return
    this.fromSaddle=on
    this.mesh.geometry.setDrawRange(0,on?this.armCount:Infinity)
    this.hair.visible=!on
    for(const {group,index} of this.lining) group.visible=!on || [2,3,7,8].includes(index)
  }

  update(m: Motion, pose: HorsePose) {
    const { jump, weights, pitch, ground } = pose
    const [stand,walk,trot,canter] = weights
    const { bones } = this
    const phase = m.phase*TAU
    // Without stirrups the pelvis follows both beats of the trot in contact
    // with the back. The lower leg hangs down instead of bracing on an iron.
    const bare=this.bareback
    const sitting=bare?Math.sin(phase*2-.45)*trot*ground:0
    const rise = bare?0:(0.5 - 0.5 * Math.cos(phase-1.11)) * trot * (1-m.collection*0.8) * ground
    const canterSeat = Math.sin(phase-1.61)*canter*ground
    const rocking = walk*Math.cos(phase*2+0.8)*0.016
    const fold = jump.fold
    const lift = rise*.073 + (bare?.007:.014)*canterSeat + fold*(bare?.041:.108) + .006*sitting
    const lean = 0.033 + .029*sitting + 0.115*rise + 0.09*canter + 0.054*canterSeat + rocking +
      fold*0.829 - pitch*0.56 + 0.009 * Math.sin(m.time*1.91) - 0.033 * m.collection
    this.seatCenter.set(0,(bare?1.464:1.543)+lift,(bare?-.071:-.104)+.01*sitting+0.043*rise+0.059*fold+rocking*0.47+0.018*canterSeat)
    pivot(bones[0],seat,lean,m.bend*0.087,0.023*m.bend,this.seatCenter,scale)
    pivot(this.work,neck, -lean*0.65+0.036 - pitch*0.22, m.bend*0.258 + stand*0.07*Math.sin(m.time*0.9),0)
    bones[1].multiplyMatrices(bones[0],this.work)
    this.eyes.set(0,0.78,0.125).applyMatrix4(bones[1])
    const swing = 0.11*Math.sin(phase*2+0.67)*trot + 0.12*Math.sin(phase+0.61)*canter + 0.024*Math.sin(m.time*3)
    this.anchor.set(0,0.705,-0.09).applyMatrix4(bones[1])
    pivot(this.hair.matrix, v(), 0.56*canter + 0.31*trot + fold*0.38 + swing,
      -0.32*m.bend + 0.085*Math.cos(phase), 0.053*Math.sin(phase), this.anchor)
    for (let i=0;i<2;i++) {
      const s = sides[i]
      const b = 2+5*i
      const { hip: h, joint: k, arm: a, armJoint: e } = this
      const foot = this.ankle
      const grip = this.hands[i]
      h.copy(hip[i]).applyMatrix4(bones[0])
      h.x = s*0.13
      const calf=i===0?m.legL:m.legR
      const back=i===0?m.backL:m.backR
      const handAid=i===0?m.handL:m.handR
      foot.set(s*(.318-.024*calf-.012*back),0.883 + 0.033*fold + 0.012*canter - 0.015*m.collection,
        -0.071 - 0.014*fold - 0.025*m.collection + 0.008*canterSeat + 0.01*rise + .047*calf - .153*back)
      if(bare) {
        foot.y-=.107-.009*sitting
        foot.x-=s*.021
        foot.z-=.026+.014*canterSeat
      }
      foot.y+=.023*back
      twoBones(h,foot,0.355,0.411,1,k)
      k.x = s*(bare?.279:.297)
      segment(bones[b+2],hip[i],knee[i],h,k,scale)
      segment(bones[b+3],knee[i],heel[i],k,foot,scale)
      // The heel sinks below the toe while the ankle absorbs saddle pitch.
      // Read the stirrup contact from the transformed ball of the foot.
      pivot(bones[b+4],heel[i],(bare?-.065:-.18)-pitch*0.68,s*0.115,0,foot,scale)
      this.soles[i].set(s*.107,-.95,.069).applyMatrix4(bones[b+4])
      a.copy(shoulder[i]).applyMatrix4(bones[0])
      grip.set(s*(0.152 + 0.024*fold)+0.04*m.bend,1.727+0.046*fold+lift*0.35 - rocking + 0.016*canterSeat,
        0.278+0.388*fold + 0.021*rise + 0.023*canterSeat + rocking - 0.055*s*m.bend)
      grip.x+=s*.019*handAid
      grip.z-=.043*handAid
      grip.y+=.016*handAid-(bare?.042:0)
      twoBones(a,grip,0.256,0.3,-1,e)
      e.x = a.x*0.56+grip.x*0.44 + s*0.028
      e.z = clamp(e.z,a.z-0.2,a.z+0.22)
      segment(bones[b],shoulder[i],elbow[i],a,e,scale)
      segment(bones[b+1],elbow[i],hand[i],e,grip,scale)
    }
    for (const {group,index} of this.lining) group.matrix.copy(bones[index])
  }
}
