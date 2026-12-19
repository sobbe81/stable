import { Group, Matrix4, Mesh, Vector3 } from 'three'
import { clamp, smooth, TAU } from '../sim/math'
import { footStep, gaitWeights, jumpPose, jumpStep, strideSpeed, type Motion } from '../sim/motion'
import { attributes, pivot, segment, skin, twoBones, v } from './rig'

const spine = v(0, 1.17, -0.07)
const poll = v(0, 1.84, 0.857)
const withers = v(0, 1.407, 0.375)
const ears = [v(0.073, 1.965, 0.877), v(-0.073, 1.965, 0.877)]
const tail = [
  v(0,1.408,-0.72), v(0,1.475,-0.82), v(0,1.414,-0.951),
  v(0.02,1.327,-1.047), v(0.043,1.207,-1.091), v(0.047,1.023,-1.079),
  v(0.04,0.71,-1.05), v(0.025,0.49,-1.065), v(0.015,0.31,-1.095),
]

function prepareHorse(mesh: Mesh) {
  const geo = mesh.geometry
  const p = geo.attributes.position
  const joints = geo.attributes.skinIndex
  const weights = geo.attributes.skinWeight
  attributes(geo, (x, y, z, i) => {
    const s = x > 0 ? 1 : -1
    let best = 0
    for (let k = 1; k < 4; k++) if (weights.getComponent(i,k) > weights.getComponent(i,best)) best = k
    const j = joints.getComponent(i,best)
    if (j >= 44 || z < -0.846) {
      // The long strands hang below the dock and move with a delayed wave.
      const k = smooth(-0.74, -0.917, z)
      const arch=0.194*smooth(-.556,-.766,z)*smooth(1.343,1.78,y)
      const length=k*(.059+.596*Math.max(0,1.505-y))
      p.setXYZ(i, x - Math.min(0.135, Math.max(0, 1.61 - y) * 0.24) * k,
        y - arch - length, z - k*0.026)
      const phase = clamp(((-z - 0.742) * 9.5 + Math.max(0, 1.647-y) * 5.55) * k, 0, 7.999)
      const b = 20 + Math.floor(phase)
      return [b, b + 1, phase % 1]
    }
    if (y > 1.28 && z > 0.216) {
      if (y > 1.951 && z > 0.816 && Math.abs(x) > 0.048) {
        return [19, x > 0 ? 29 : 30, smooth(1.957, 2.019, y)]
      }
      const b = smooth(0.695, 0.855, z) * smooth(1.39, 1.54, y + Math.max(0,z-0.8))
      if (b > 0) return [18, 19, b]
      const k = (smooth(1.46, 1.91, y) + 0.4 * smooth(0.28, 0.68, z)) *
        smooth(1.28,1.46,y) * smooth(0.212,0.348,z)
      if (k > 0.5) return [17, 18, smooth(0.5, 1.26, k)]
      if (k > 0) return [0, 17, smooth(0, 0.5, k)]
    }
    const front = z > 0
    const joint = 1 + (front ? 0 : 8) + (s === 1 ? 0 : 4)
    if (y < 1.284 && (front ? z > 0.211 : z < -0.23)) {
      const fx = front ? 0.067 : 0.15
      const fade = smooth(1.07, 0.105, y)
      p.setX(i, x - s * fx * fade)
      if (y < 0.3) return [joint + 3, joint + 2, smooth(0.142,0.244,y)]
      const knee = front ? 0.495 : 0.545
      if (y < 0.667) return [joint + 2, joint + 1, smooth(knee - 0.065, knee + 0.07,y)]
      const a = smooth(front ? 0.279 : 0.308, front ? 0.449 : 0.5, Math.abs(z))
      if (y < 0.775) return [joint + 1, joint, smooth(0.725, 0.943, y)]
      // Keep the ribcage still at the inside of a moving shoulder.
      const influence = (1 - smooth(0.814, 1.266, y)) * a * smooth(0.022, 0.128, Math.abs(x))
      if (y < 0.884 && influence > 0.85) return [joint + 1, joint, smooth(0.725,0.884,y)]
      return [0, joint, influence]
    }
    return [0, 0, 0]
  })
}

class Limb {
  readonly front: boolean
  readonly s: number
  readonly origin: Vector3
  readonly elbow: Vector3
  readonly knee: Vector3
  readonly ankle: Vector3
  private shoulder = v()
  private a = v()
  private e = v()
  private k = v()
  private mount = v()
  private tuck = v()
  readonly hoof = v()
  readonly cannon: Matrix4

  constructor(readonly index: number, private bones: Matrix4[]) {
    const f = this.front = index < 2
    const s = this.s = index % 2 ? -1 : 1
    this.origin = v(s * 0.18, f ? 1.209 : 1.231, f ? 0.55 : -0.63)
    this.elbow = v(s * (f ? 0.17 : 0.206), f ? 0.856 : 0.85, f ? 0.457 : -0.49)
    this.knee = v(s * (f ? 0.144 : 0.151), f ? 0.495 : 0.545, f ? 0.491 : -0.689)
    this.ankle = v(s * (f ? 0.14 : 0.136), 0.199, f ? 0.496 : -0.665)
    this.cannon = bones[2]
  }

  update(m: Motion, body: Matrix4, weights: number[], up: number) {
    const { front: f, bones, index, ankle, s, a, e, k, shoulder, mount } = this
    const step = jumpStep(m, index, footStep(m, index, weights))
    const airborne = m.jump !== -1
    const moving = 1 - weights[0]
    const p = m.jump
    const flight = airborne ? smooth(f ? 0.06 : 0.145, f ? 0.25 : 0.36,p) * (1 - smooth(f ? 0.68 : 0.81, f ? 0.844 : 0.963,p)) : 0
    // Pin the contact patch to the sand even as the ribcage rolls or banks.
    a.copy(ankle)
    a.x += step.lateral + m.bend * (f ? 0.035 : -0.034) + s * (0.018 * step.lift - 0.026 * moving)
    a.z += step.forward
    a.y += step.lift + Math.max(0,up) * flight
    a.y += Math.max(0, Math.sin(step.fold)) * 0.032
    if (airborne) {
      a.y += f ? 0.118 * flight : 0.045 * flight
      if (f && p > 0.66) a.z += 0.09 * flight
    }
    shoulder.copy(this.origin).applyMatrix4(body)
    const advance = a.z - ankle.z
    shoulder.z += clamp(advance * (f ? 0.26 : 0.116), -0.155, 0.155)
    const l1 = f ? 0.366 : 0.407
    const l2 = f ? 0.367 : 0.373
    const l3 = f ? 0.299 : 0.349
    const flex = clamp(step.fold / 1.52)
    let target = f ? 0.662 - 0.321 * flex ** 1.25 : 0.682 - 0.181 * flex
    const dist = Math.hypot(a.y - shoulder.y, a.z - shoulder.z)
    const extension = Math.max(0, dist - (l1 + l2 + l3 - 0.012))
    if (extension > 0) shoulder.lerp(a, Math.min(0.105, extension / dist))
    const length = Math.hypot(a.y - shoulder.y, a.z - shoulder.z)
    target = clamp(Math.max(length - l1 + 0.009, target), Math.abs(length-l1)+0.002, l2+l3-0.001)
    twoBones(shoulder, a, l1, target, f ? -1 : 1, e)
    e.x = this.elbow.x + (a.x - ankle.x) * 0.34 + m.bend * 0.044
    twoBones(e, a, l2, l3, f ? 1 : -1, k)
    k.x = this.knee.x + (a.x - ankle.x) * 0.7 + m.bend * 0.016
    if (f && airborne) {
      const amount = smooth(0.095, 0.295, p) * (1 - smooth(0.532, 0.77, p))
      const stagger = 0.019 * s * m.lead
      e.lerp(this.tuck.set(s*0.165,0.871,0.629).applyMatrix4(body),amount)
      k.lerp(this.tuck.set(s*0.125,0.684+stagger,0.946+stagger).applyMatrix4(body),amount)
      a.lerp(this.tuck.set(s*0.121,0.528+stagger,0.691+stagger).applyMatrix4(body),amount)
    }
    segment(bones[0], this.origin, this.elbow, shoulder, e)
    segment(bones[1], this.elbow, this.knee, e, k)
    segment(bones[2], this.knee, this.ankle, k, a)
    pivot(bones[3], ankle, step.fold, s * 0.065 + step.yaw, 0, a)
    this.hoof.copy(mount.set(ankle.x, 0.02, ankle.z + 0.073).applyMatrix4(bones[3]))
  }
}

export class Horse {
  readonly body = new Group()
  readonly face = new Group()
  readonly legs: Limb[]
  private readonly bones: Matrix4[]
  private readonly dock = new Matrix4()
  private readonly anchor = v()
  private readonly bend = new Matrix4()
  private readonly bob = new Matrix4()

  constructor(root: Group, mesh: Mesh) {
    prepareHorse(mesh)
    this.bones = skin(root, mesh, 31)
    this.legs = [0,1,2,3].map(i => new Limb(i, this.bones.slice(1+i*4,5+i*4)))
    this.body.matrixAutoUpdate = this.face.matrixAutoUpdate = false
    root.add(this.body, this.face)
  }
  pose(m: Motion) {
    const { body, face, bones } = this
    const weights = gaitWeights(strideSpeed(m))
    const [stand, walk, trot, canter] = weights
    const p = m.phase * TAU
    const time = m.time
    const breath = Math.sin(time * 1.89)
    const jump = jumpPose(m.jump, m.height)
    // The fences stay the same height as the mount changes.
    if(m.jump>=0) jump.up+=(1/m.size-1)*m.height*smooth(.12,.34,m.jump)*(1-smooth(.64,.83,m.jump))
    const ground = m.jump < 0 ? 1 : 1 - smooth(0,0.23,m.jump)*(1-smooth(0.79,1,m.jump))
    const down = Math.cos(p * 2 - 2.51)
    const bounce = stand * 0.004 * breath + walk * 0.014 * Math.sin(2*p-0.9) -
      trot * (0.049 * down + 0.007) - canter * 0.064 * Math.cos(p-2.25)
    const pitch = (walk * 0.019 * Math.cos(2*p) + trot * 0.013 * Math.sin(2*p) -
      canter * 0.07 * Math.cos(p-0.47)) * ground + jump.pitch
    const roll = m.bend * (-0.045 - 0.011 * m.speed) + 0.02 * walk * Math.cos(p) + 0.006 * trot * Math.sin(p)
    const side = walk * 0.015 * Math.sin(p) + trot * 0.007 * Math.cos(p)
    const pos = this.anchor.copy(spine)
    pos.x += side + 0.053 * m.bend
    pos.y += jump.up + bounce * ground
    pivot(body.matrix, spine, pitch, walk * 0.016 * Math.sin(p), roll, pos)
    bones[0].copy(body.matrix)
    for (const leg of this.legs) leg.update(m, body.matrix, weights, jump.up)

    // The base of the neck follows the trunk. The poll yields independently.
    const nod = walk * 0.079 * Math.cos(2*p+0.36) + trot * 0.021 * down - canter * 0.06 * Math.sin(p+0.51)
    const relax = 0.11 * stand + 0.1 * walk + 0.036 * trot + .139 * m.relaxation
    const neck = relax + nod * ground + 0.014 * breath + jump.reach * 0.32 - 0.045 * m.collection
    const flex = m.bend * 0.245 + m.flexion * .037 + 0.078 * stand * Math.sin(time * 0.97)
    pivot(this.bend, withers, neck, flex)
    pivot(this.bob, poll, 0.083 + m.collection * 0.12 - 0.74 * neck - 0.178 * jump.reach - 0.016 * breath, flex * 0.2 + m.flexion*.134)
    pivot(bones[17], withers, neck * 0.49, flex * 0.52).premultiply(body.matrix)
    bones[18].multiplyMatrices(body.matrix, this.bend)
    face.matrix.multiplyMatrices(bones[18], this.bob)
    bones[19].copy(face.matrix)
    for (let i=0; i<2; i++) {
      const flick = smooth(0.62,1, Math.cos(time * 2.01 + i * 0.87)) * Math.sin(time * 3.2 + i)
      pivot(bones[29+i], ears[i], 0.235*flick+.13*m.relaxation, 0.21*flick+.12*m.relaxation*(i?1:-1), (i?1:-1)*0.105).premultiply(face.matrix)
    }
    const swish = (0.05 + 0.11 * smooth(0.36, 1, Math.cos(time * 1.56))) * Math.sin(time * 3.2)
    this.dock.copy(body.matrix)
    for (let i = 0; i < tail.length; i++) {
      const a = i / 8
      const wave = Math.sin(p - a * 2.61) * (1-stand) + stand * 0.26 * Math.sin(time*1.63-a*4.1)
      const drift = swish * 0.43 + 0.011 * Math.cos(time*2.7-a*3.1)
      const lift = (0.012 + 0.067 * canter + 0.032 * trot + 0.044 * jump.reach) * (i < 6 ? 1 : -0.19)
      this.dock.multiply(pivot(this.bob,tail[i], lift + 0.027 * wave, drift - m.bend*0.038, 0.036 * wave + drift))
      bones[i+20].copy(this.dock)
    }
    return { jump, weights, pitch, ground }
  }
}

export type HorsePose = ReturnType<Horse['pose']>
