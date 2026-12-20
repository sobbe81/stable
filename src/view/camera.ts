import { PerspectiveCamera } from 'three'
import { v } from '../art/rig'
import { angleDiff, clamp, damp, mix, smooth } from '../sim/math'
import type { Trail } from '../sim/trail'
import type { Frame } from '../sim/ride'
import { jumpPose } from '../sim/motion'

export const cameras = ['Följkamera','Från sidan','Läktaren','I sadeln'] as const
import { halls, type Hall } from '../sim/stable'

export function viewNames(outside:boolean,bareback:boolean) {
  return [cameras[0],cameras[1],outside?'Överblick':cameras[2],bareback?'Ryttarens vy':cameras[3]]
}

export class CameraRig {
  readonly eye=new PerspectiveCamera(50,1,0.055,120)
  private look=v()
  private yaw=0
  private angle=0
  private turn=0
  private drag=0
  private pitch=0
  private orbitLeft=0
  private previousReset=-1
  private hard=true
  private intro=1
  private profile=-1
  private position=v()
  private zoom=1
  trail?:Trail
  bareback=false
  hall:Hall='club'
  controls:'simple'|'lesson'|'live'='simple'
  private compact=0
  mode=0
  focus=4
  blur=0

  resize(w:number,h:number) {
    if(Math.abs(this.eye.aspect-w/h)>.08) this.hard=true
    this.eye.far=this.trail?195:120
    this.eye.aspect=w/h
    this.compact=w<=660 && w<=h ? smooth(667,490,h):0
    if(this.controls!=='simple') {
      // The instructions move above both thumb pads on a narrow phone.
      // Keep all four feet above them without pushing the head into the HUD.
      const phone=w<=660 && w<=h
      const topTip=this.controls==='live' && w>h && h<=550
      const shift=phone?clamp(.104*h+15,78,115)+this.compact*9:topTip?0:h*.029
      this.eye.setViewOffset(w,h,0,shift,w,h)
    } else this.eye.clearViewOffset()
    this.eye.updateProjectionMatrix()
  }
  select(mode:number,opening=false) {
    this.mode=mode
    this.intro=opening?1:0
    this.previousReset=-1
    this.hard=true
    this.orbitLeft=0
    this.drag=this.pitch=0
    this.zoom=1
  }
  orbit(dx:number,dy:number) {
    if(this.mode===2 && !this.trail) return
    this.orbitLeft=3.1
    const limit=this.mode===3 ? 1.21 : Math.PI
    this.drag=clamp(this.drag+dx*0.0065,-limit,limit)
    this.pitch=clamp(this.pitch-dy*0.005,-0.43,0.85)
  }
  scale(delta:number) {
    this.zoom=clamp(this.zoom*Math.exp(delta*0.001),0.61,1.46)
  }
  snap() {this.hard=true}
  update(s:Frame,dt:number) {
    const {eye,look,position,trail}=this
    const {width,length}=halls[this.hall]
    const right=trail?Infinity:width*.5-.46,end=trail?Infinity:length*.5-.74
    const distanceAt=(heading:number, s:Frame, radius:number)=>
      Math.hypot(clamp(s.x-Math.sin(heading)*radius,-right,right)-s.x,
        clamp(s.z-Math.cos(heading)*radius,-end,end)-s.z)
    if(this.previousReset!==s.reset) this.hard=true
    this.previousReset=s.reset
    const ratio=eye.aspect
    const phone=1-smooth(0.55,1.31,ratio)
    const snap=this.hard
    const take=(a:number,b:number,k:number)=>snap?b:damp(a,b,k,dt)
    this.yaw+=angleDiff(s.heading,this.yaw)*(snap?1:1-Math.exp(-dt*7.7))
    this.turn=take(this.turn,s.bend,5)
    this.orbitLeft-=dt
    if(this.orbitLeft<=0) {
      this.drag=take(this.drag,0,2.77)
      this.pitch=take(this.pitch,0,3.01)
    }
    const jump=jumpPose(s.jump,s.height)
    const up=jump.up
    const sin=Math.sin(this.yaw),cos=Math.cos(this.yaw)
    let fov=50
    let amount=0
    let targetY=1.19
    let angle=s.heading
    if(trail && this.mode===2) {
      this.angle=this.yaw+this.drag
      const radius=7.6+phone*2
      position.set(s.x-radius*Math.sin(this.angle),11.5+this.pitch*7,s.z-radius*Math.cos(this.angle))
      amount=3.71
      targetY=.32
      fov=56+phone*12
      this.blur=.06
    } else if(this.mode===0) {
      if(s.speed>0.15 || s.distance>0 || Math.abs(s.bend)>0.1) this.intro*=Math.exp(-dt*2.35)
      const intro=this.intro
      const angleOffset=mix(trail?.104:.192,1.085,intro)*(1-0.64*phone)
      // Let the lake enter the edge of the follow shot over the ridge.
      const panorama=trail?.vista(s.x,s.z)??0
      const preferred=angleOffset+panorama*(1.112-.035*phone)
      angle=this.yaw+preferred+this.drag
      const radius=(mix(5.02,5.63,intro)+phone*(0.83+0.93*intro)+panorama*1.41)*s.size
      // In tight corners move the camera towards the centre of the arena.
      // Widen the shot gently instead of passing through the kickboards.
      if(distanceAt(angle,s,radius)<3.54 && this.orbitLeft<=0 && intro<0.7) {
        const a=distanceAt(angle-0.898,s,radius)
        const b=distanceAt(angle+0.898,s,radius)
        angle+=(a>b?-1:1)*0.822*smooth(3.54,1.28,distanceAt(angle,s,radius))
      }
      this.angle+=angleDiff(angle,this.angle)*(snap?1:1-Math.exp(-dt*11.85))
      const x=clamp(s.x-radius*Math.sin(this.angle),-right,right)
      const z=clamp(s.z-radius*Math.cos(this.angle),-end,end)
      const distance=Math.hypot(x-s.x,z-s.z)
      const tight=smooth(4.75,1.61,distance)
      position.set(x,mix(3.32,1.85,intro)+up*0.46+this.pitch*2.66+1.6*tight,z)
      amount=mix(1.75,0.88,intro)*(1-phone*(0.43+0.52*intro))+0.26*this.turn*this.turn
      // Leave space below the hooves for the portrait touch controls.
      const narrow=1-smooth(.59,.94,ratio)
      targetY=mix(0.995,1.204,intro)+up*0.517-narrow*(.125+.275*intro)
      fov=mix(51.5,43.2,intro)+tight*11.3+phone*(6.4+intro*12.3)+s.speed*0.32
      fov+=narrow*intro*2.7
      this.blur=mix(0.085,0.37,intro)
      if(trail) {
        position.y+=panorama*.65
        amount-=panorama*.65
        targetY+=panorama*(.63-.43*phone)
        targetY-=(this.controls==='live' && ratio>=1?.53:.15)*(1-intro)
        position.y-=.15*(1-intro)
        amount-=.33*(1-intro)
      }
    } else if(this.mode===1) {
      const roomA=distanceAt(this.yaw+1.535,s,6.82)
      const roomB=distanceAt(this.yaw-1.535,s,6.82)
      if(snap) this.profile=roomA>=roomB?1:-1
      if(this.profile>0 && roomA<3.64) this.profile=-1
      else if(this.profile<0 && roomB<3.64) this.profile=1
      angle=this.yaw + this.profile*1.436+this.drag
      this.angle+=angleDiff(angle,this.angle)*(snap?1:1-Math.exp(-dt*5.45))
      const d=(6.01+1.31*phone)*s.size
      position.set(clamp(s.x-d*Math.sin(this.angle),-right,right),
        1.61+up*0.59+this.pitch*2.13,clamp(s.z-d*Math.cos(this.angle),-end,end))
      // Lift the side camera over the bridge rails as the horse crosses.
      const rail=trail?smooth(15,5.6,Math.hypot(s.x-trail.bridge.x,s.z-trail.bridge.z)):0
      position.y+=3.11*rail
      amount=0.25
      targetY=1.31+up*0.62+rail*.14
      fov=35.5+phone*23.4+smooth(6.1,2.9,Math.hypot(position.x-s.x,position.z-s.z))*27
      this.blur=0.705
    } else if(this.mode===2) {
      position.set(0,2.89,-end)
      const dist=Math.hypot(position.x-s.x,position.z-s.z)
      fov=clamp(2*Math.atan2(4.63,dist)*180/Math.PI,21,76)+phone*17.4
      targetY=1.19+up*0.6
      this.blur=0.36
    } else {
      this.angle=s.heading+this.drag
      const forward=.14+.36*jump.fold
      position.set(s.x+forward*Math.sin(s.heading),
        (this.bareback?2.16:2.236)+up+0.019*Math.sin(s.phase*4*Math.PI)*smooth(0,2,s.speed)-jump.fold*.046-jump.pitch*.463,
        s.z+forward*Math.cos(s.heading))
      targetY=position.y-1.44-this.pitch*2.5-jump.fold*.74
      fov=76+phone*6
      this.blur=0
    }
    if(this.mode!==2) position.y*=s.size
    targetY*=s.size
    const ground=trail?.height(s.x,s.z)??0
    if(trail) {
      const under=trail.height(position.x,position.z)
      const rise=trail.height(s.x+3*sin,s.z+3*cos)-ground
      position.y+=ground
      if(this.mode===3) {
        position.y+=rise*.14/3
        targetY+=rise*1.52
      } else {
        position.y+=clamp((under-ground)*.58,this.mode===1?-.22:-.6,.93)
        position.y=Math.max(position.y,under+.87)
        targetY+=rise*amount/3
      }
      targetY+=ground
    } else position.y=clamp(position.y,0.77,4.14)
    const cameraMotion=this.mode===3?55:this.mode===2?16:21
    const follow=(a:number,b:number)=>take(a,b,cameraMotion)
    eye.position.set(follow(eye.position.x,position.x),follow(eye.position.y,position.y),follow(eye.position.z,position.z))
    const dx=this.mode===3?Math.sin(this.angle)*6.82:sin*amount
    const dz=this.mode===3?Math.cos(this.angle)*6.82:cos*amount
    const aimSpeed=this.mode===2?(trail?16:6.62):cameraMotion
    look.set(take(look.x,s.x+dx,aimSpeed),take(look.y,targetY,aimSpeed),take(look.z,s.z+dz,aimSpeed))
    eye.lookAt(look)
    if(this.controls!=='simple' && this.mode!==3) {
      // Short portrait viewports lose more space to the fixed-height buttons.
      if(ratio<1) fov+=smooth(.47,.67,ratio)*4+2+this.compact*16
      else if(this.controls==='live') fov+=3.8
    }
    eye.fov=take(eye.fov,clamp(fov*this.zoom,14,this.mode===3?84:95),9.2)
    eye.updateProjectionMatrix()
    eye.updateMatrixWorld()
    this.hard=false
    this.focus=eye.position.distanceTo(position.set(s.x,ground+(1.25+up)*s.size,s.z))
  }
}
