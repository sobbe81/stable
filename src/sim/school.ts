import { horseSize } from './stable'
import { Track, type PlanPoint } from './course'
import { angleDiff, approach, clamp, damp, mix, smooth, wrap } from './math'
import { cadence, contact, gaitAt, restMotion, speeds, type Motion } from './motion'

const q=Math.PI/2
const oval=new Track(8.75,-12.3).line(8.75,12.3).arc(6,-q).line(-2.75,18.3)
  .arc(6,-q).line(-8.75,-12.3).arc(6,-q).line(2.75,-18.3).arc(6,-q)
type Position=PlanPoint&{heading:number}
type Animal=Position&Motion&{u:number,size:number}
export function classmates(mount:number) {
  const ponies=[1,4,2,7,3,5,6]
  const start=(ponies.indexOf(mount)+1)%ponies.length
  return [0,1,2].map(i=>ponies[(start+i)%ponies.length])
}

function position(u:number) {
  const x=oval.at(u)
  const before=oval.at((u+oval.length-.47)%oval.length)
  const after=oval.at((u+.47)%oval.length)
  return {x:x.x,z:x.z,heading:Math.atan2(after.x-before.x,after.z-before.z)}
}
// Clearance accounts for both horses' orientations, so it remains possible
// to go past a halted horse on an inside track or turn away from it.
function clearance(a:Position,b:Position) {
  const x=b.x-a.x,z=b.z-a.z
  const d=Math.hypot(x,z)
  if(d>8.3) return Infinity
  const f=Math.sin(a.heading),r=Math.cos(a.heading)
  const forward=x*f+z*r
  const lateral=Math.abs(z*f-x*r)
  if(forward<0.24 || lateral>2.65) return Infinity
  const longitudinal=Math.abs(Math.sin(b.heading)*x+Math.cos(b.heading)*z)
  const radius=1.28+0.94*(forward+longitudinal)/Math.max(0.01,d)
  const space=d-radius
  if(space<=0.05) return 0
  return Math.sqrt(6.7*space)+smooth(1.59,2.65,lateral)*space*2.35
}

export class School {
  readonly ponies:number[]
  readonly group:Animal[]
  constructor(mount=0) {
    this.ponies=classmates(mount)
    this.group=this.ponies.map((id,i)=>{
      const u=6.9+i*7.9
      return {...restMotion(),...position(u),u,phase:0.11+i*0.23,time:2.33*i,size:horseSize(id),lead:-1}
    })
  }
  readonly beats:{intensity:number,leg:number,pan:number}[]=[]
  close=false
  following=false
  private cycle=0
  private started=false
  get target(){return this.cycle>=8 && this.cycle<24 ? 2:1}
  behind() {
    let tail=this.group[0], largest=0
    for(let i=0;i<this.group.length;i++) {
      const current=this.group[i]
      const before=this.group[(i+this.group.length-1)%this.group.length]
      const gap=(current.u-before.u+oval.length)%oval.length
      if(gap>largest) {largest=gap;tail=current}
    }
    return position((tail.u+oval.length-6.9)%oval.length)
  }
  ahead(player:Position,look:number) {
    const nearest=oval.nearest(player.x,player.z,0,oval.length)
    if(nearest.distance>2.2) return
    return oval.at((nearest.s+look)%oval.length)
  }
  update(player:Position,dt:number,running:boolean) {
    this.started=this.started||running
    if(this.started) this.cycle=(this.cycle+dt)%41
    let limit=Infinity
    for(let i=0;i<this.group.length;i++) {
      const other=this.group[i]
      const leader=this.group[(i+1)%this.group.length]
      const space=(leader.u-other.u+oval.length)%oval.length
      const laneLimit=Math.max(0,(space-3.68)*1.12)
      const playerLimit=clearance(other,player)
      const catchup=i===this.group.length-1 ? 1 : mix(1,1.13,smooth(8.4,15,space))
      const aim=this.started ? Math.min(playerLimit,laneLimit,speeds[this.target]*catchup) : 0
      other.speed=approach(other.speed,aim,(aim<other.speed?4.7:2.08)*dt)
      other.u=(other.u+other.speed*dt)%oval.length
      const next=position(other.u)
      // Small variations in the track and rhythm keep the school horses
      // independent, while their order on the rail remains stable.
      const offset=.143*Math.sin(other.u*.37+i*1.7)
      other.x=next.x+offset*Math.cos(next.heading)
      other.z=next.z-offset*Math.sin(next.heading)
      other.turnRate=damp(other.turnRate,clamp(angleDiff(next.heading,other.heading)/dt,-1,1),7,dt)
      other.heading=next.heading
      other.bend=damp(other.bend,other.turnRate*.84,6,dt)
      const speed=other.speed
      const previous=other.phase
      if(speed>.04) other.phase=wrap(other.phase+dt*cadence(speed)/other.size)
      other.time+=dt
      const gait=gaitAt(speed)
      const dx=other.x-player.x,dz=other.z-player.z
      const range=Math.hypot(dx,dz)
      if(gait && range<15) {
        const pan=clamp((dz*Math.sin(player.heading)-dx*Math.cos(player.heading))/Math.max(.01,range),-1,1)
        for(let leg=0;leg<4;leg++) {
          const footfall=contact(gait,leg,-1)
          if(wrap(previous-footfall)>wrap(other.phase-footfall)) {
            this.beats.push({leg,pan,intensity:.36*(1-smooth(1.9,15,range))})
          }
        }
      }
      limit=Math.min(limit,clearance(player,other))
    }
    this.close=limit<1.6
    return limit
  }
  landingClear(player:Position,travel:number) {
    return this.group.every(a=>{
      const dx=a.x-player.x,dz=a.z-player.z
      const forward=Math.sin(player.heading)*dx+Math.cos(player.heading)*dz
      const lateral=Math.cos(player.heading)*dx-Math.sin(player.heading)*dz
      return forward<=0 || forward>travel+3.4 || Math.abs(lateral)>2.6
    })
  }
}
