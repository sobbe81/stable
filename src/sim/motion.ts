import { clamp, mix, smooth, wrap } from './math'

export const speeds = [0, 1.55, 3.35, 5.45] as const
export const gaits = ['Halt', 'Skritt', 'Trav', 'Galopp'] as const
export const strideTime = (height: number) => 0.83 + height*0.244
export const landing = 0.818
export type Gait = 0 | 1 | 2 | 3
export function gaitAt(speed: number): Gait {
  return speed < 0.35 ? 0 : speed < 2.42 ? 1 : speed < 4.42 ? 2 : 3
}
export interface Motion {
  time: number
  speed: number
  phase: number
  bend: number
  turnRate: number
  lead: number
  landingLead?:1|-1
  jump: number // -1 when grounded, otherwise progress through take-off, flight and landing
  height: number
  collection: number
  size:number
  lateral:number
  flexion:number
  handL:number
  handR:number
  legL:number
  legR:number
  backL:number
  backR:number
  foot:number
  raised:number
  relaxation:number
}

export function restMotion(): Motion {
  return { time: 0, speed: 0, phase: 0, bend: 0, turnRate: 0, lead: 1, jump: -1, height: 0.6, collection: 0,
    size:1,lateral:0,flexion:0,handL:0,handR:0,legL:0,legR:0,backL:0,backR:0,foot:-1,raised:0,relaxation:0 }
}

// Pivoting requires short walk steps even if the withers hardly travel.
export const strideSpeed=(m:Motion)=>Math.max(m.speed,Math.min(1.09,Math.abs(m.turnRate)*1.25))

export function cadence(speed: number) {
  const walk = 0.72 + Math.min(1.95, speed) * 0.158
  const trot = 1.22 + 0.079 * speed
  const canter = 1.08 + 0.058 * speed
  return mix(mix(walk, trot, smooth(1.85, 2.95, speed)), canter, smooth(3.75, 4.94, speed))
}

// Index order is left front, right front, left hind, right hind.
// Each value is the fraction of a stride where the hoof first bears weight.
export const footfalls = [
  [0, 0, 0, 0],
  [0.75, 0.25, 0.5, 0],
  [0, 0.5, 0.5, 0],
  [0.395, 0.2, 0.2, 0],
]
export function contact(gait: Gait, leg: number, lead: number) {
  return footfalls[gait][gait === 3 && lead < 0 ? leg ^ 1 : leg]
}

export function gaitWeights(speed: number) {
  const walk = smooth(0, 0.8, speed)
  const trot = smooth(1.85, 2.95, speed)
  const canter = smooth(3.75, 4.94, speed)
  return [1 - walk, walk - trot, trot - canter, canter]
}

export interface Step {
  forward: number
  lateral: number
  yaw: number
  lift: number
  fold: number
}
const duty = [0, 0.627, 0.4, 0.311]
const lift = [0, 0.118, 0.21, 0.25]

/** The support phase translates at track speed. During the swing the hoof
 * rolls off the toe, passes the supporting limb, reaches and retracts. */
export function footStep(m: Motion, index: number, weights = gaitWeights(strideSpeed(m))): Step {
  const front = index < 2
  const side = index % 2 === 0 ? 1 : -1
  const period = 1 / cadence(strideSpeed(m))
  const result = { forward: (front ? 0.036 : -0.052) * side * weights[0], lateral:0, yaw:0, lift: 0, fold: 0 }
  for (let i = 1; i < 4; i++) {
    const w = weights[i]
    if (w === 0) continue
    const gait = i as Gait
    const a = wrap(m.phase - contact(gait, index, m.lead))
    const stance = duty[i] + (front ? 0.008 : -0.008)
    const t = clamp((a - stance) / (1 - stance))
    const reach = smooth(0, front ? 0.95 : 1, t)
    const time = period * (stance * 0.5 - a + reach)
    let travel = time * Math.sqrt(Math.max(0,m.speed*m.speed-m.lateral*m.lateral))
    // Apply the inverse turn about the same centre as the body. The inside
    // pair cover less ground. Planted feet stay still throughout a circle.
    if(Math.abs(m.turnRate)>0.001) {
      const yaw=time*m.turnRate*m.size
      const sin=Math.sin(yaw), versine=1-Math.cos(yaw)
      const radius=m.speed/(m.turnRate*m.size)-side*0.127
      const offset=front ? 0.507:-0.696
      travel=radius*sin-offset*versine
      result.lateral+=clamp((radius*versine+offset*sin)/1.055,-0.188,0.188)*w
      result.yaw+=yaw*w
    }
    const lead = i === 3 ? (side === m.lead ? 0.066 : -0.066) : 0
    const ground = Math.sin(Math.PI * t)
    // Drift under the body in stance. As the pushing leg swings across
    // it passes in front of its partner, never through the supporting hoof.
    if(m.lateral) {
      const cross=clamp(-side*m.lateral/.7)
      result.lateral+=(time*m.lateral/1.055-side*.056*cross*ground)*w
      travel+=.096*cross*ground
      result.lift+=.041*cross*ground*w
    }
    result.forward += (travel/1.085 + lead + (front ? -0.028 : 0.022)) * w
    result.lift += (lift[i] + m.collection * 0.04) * ground * (1.06 + (front ? 0.31 : 0.15) * Math.cos(Math.PI * t)) * w
    result.fold += (front ? 1 : 0.78) * (i === 1 ? 0.68 : 1.16) * Math.sin(Math.PI * smooth(0, 0.8, t)) * w
  }
  if(index===m.foot && m.raised>0) {
    result.forward+=(front?-.29:.24)*m.raised
    result.lateral+=side*.062*m.raised
    result.lift+=(front?.39:.35)*m.raised
    result.fold+=(front?1.18:.78)*m.raised
  }
  return result
}

export function jumpPose(progress: number, height: number) {
  if (progress < 0) return { up: 0, pitch: 0, fold: 0, reach: 0 }
  const flight = clamp((progress - 0.16) / 0.67)
  const prep = Math.sin(Math.PI * clamp(progress / 0.16))
  const land = Math.sin(Math.PI * clamp((progress - 0.83) / 0.17))
  const up = 4 * flight * (1 - flight) * (0.15 + 0.61 * height) - 0.062 * prep - 0.088 * land
  const pitch = -0.28 * Math.sin(Math.PI * smooth(0.055, 0.535, progress)) +
    0.25 * Math.sin(Math.PI * smooth(0.455, 0.963, progress))
  const fold = smooth(0.06, 0.385, progress) * (1 - smooth(0.555, 0.935, progress))
  const reach = smooth(0.13, 0.42, progress) * (1 - smooth(0.74, 0.98, progress))
  return { up, pitch, fold, reach }
}

// Offsets of the fetlocks relative to the body, measured in metres.
// The forehand lifts first. The hind legs trail and then fold above the rail.
export function jumpStep(m: Motion, index: number, step: Step) {
  const p = m.jump
  if (p < 0) return step
  const front = index < 2
  const start = front ? 0.04 : 0.14
  const end = front ? 0.85 : 0.98
  const t = clamp((p - start) / (end - start))
  const weight = smooth(0, 0.19, t) * (1 - smooth(0.8, 1, t))
  // When the guided line changes direction, prepare the new leading
  // foreleg in suspension without moving the hind feet during push-off.
  const lead=m.landingLead?mix(m.lead,m.landingLead,smooth(.36,.66,p)):m.lead
  const skew = (index % 2 === 0 ? 1 : -1) * lead
  const amount = smooth(0, 0.34, t) * (1 - smooth(0.53, 0.93, t))
  const lift = front
    ? (0.525 + 0.12 * m.height) * amount
    : (0.392 + 0.175 * m.height) * Math.sin(Math.PI * smooth(0.194, 1.035, t))
  const forward = front
    ? mix(-0.02, 0.48, smooth(0.5, 0.9, t)) + 0.04 * amount
    : -0.45 * Math.sin(Math.PI * smooth(0, 0.78, t)) + 0.32 * smooth(0.51, 0.95, t)
  const pose = {
    forward: mix(step.forward, forward + skew * 0.063, weight),
    lateral: step.lateral*(1-weight),
    yaw: step.yaw*(1-weight),
    lift: mix(step.lift, lift + skew * 0.018, weight),
    fold: mix(step.fold, front ? 1.57 * amount : 1.13 * Math.sin(Math.PI * t), weight),
  }
  if(!front && p<.35) {
    // Both hind feet gather under the body, bear weight and push against
    // the same patch of sand regardless of the incoming stride phase.
    const plant=smooth(0,.098+skew*.012,p)
    const hold=plant*(1-smooth(.164+skew*.012,.268,p))
    const back=clamp(.081+skew*.052+(.135-p)*m.speed*strideTime(m.height)/(1.085*m.size),-.49,.43)
    pose.forward=mix(pose.forward,back,plant*(1-smooth(.191,.35,p)))
    pose.lateral*=1-hold
    pose.lift*=1-hold
    pose.fold*=1-hold
  }
  return pose
}
