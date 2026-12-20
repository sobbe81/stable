import type { Course, Fence, Figure, TrackPoint } from './course'
import { Training } from './aids'
import { RidingAids, type Response } from './riding'
import { halls, horseSize } from './stable'
import { School } from './school'
import { angleDiff, approach, clamp, damp, hypot, mix, smooth, wrap } from './math'
import { cadence, contact, gaitAt, gaits, jumpPose, landing, restMotion, speeds, strideSpeed, strideTime, type Gait, type Motion } from './motion'

export type Cue = 'good' | 'note' | 'fault'
export interface Frame extends Motion {
  x: number
  z: number
  heading: number
  distance: number
  elapsed: number
  stage: number
  progress: number
  faults: number
  reset: number
  signals:number
  signalStep:number
  response:Response
}
export interface Evaluation {
  name: string
  result: string
  score: number
  faults: number
  at: number
}
export interface Sound {
  type: 'step' | 'lift' | 'land' | 'refuse' | 'rail' | 'score' | 'stop' | 'school'
  leg?: number
  intensity?: number
  pan?: number
}
export interface JumpInfo {
  fence: Fence
  distance: number
  offset: number
  alignment: number
  axis: number
  ideal: number
  earliest: number
  latest: number
  ready: boolean
  aligned: boolean
}
export { strideTime } from './motion'
// The final push brings even a trot approach into a short canter bound.
export const takeoffSpeed = (speed:number) => speed<4.2 ? Math.max(speed,3.82) : Math.max(speed,5.08)
export function jumpInfo(state: Frame, fence: Fence, reverse=false): JumpInfo {
  const h=fence.heading + (reverse ? Math.PI : 0)
  const dx=fence.x-state.x, dz=fence.z-state.z
  const forward=Math.sin(h), ahead=Math.cos(h)
  const distance=dx*forward+dz*ahead
  const offset=dz*forward-dx*ahead
  const delta=angleDiff(state.heading,h)
  const alignment=Math.cos(delta)
  const speed=takeoffSpeed(state.speed)
  // Measure the trajectory to the centre of an oxer, not its near rail.
  const ideal=strideTime(fence.height)*speed*0.492-(fence.oxer?0.261:0)
  // Ask for the jump during the last stride. An early request is held until
  // take-off, leaving a continuous approach rather than jumping on the spot.
  const earliest=ideal+Math.max(1.5,speed*0.384)
  const latest=ideal-clamp(0.21*(speed-3.41),0.065,fence.oxer ? 0.28 : 0.42)
  const aligned = alignment>0.79 && Math.abs(offset+Math.tan(delta)*distance)<fence.width/2-0.265
  return {fence,distance,offset,alignment,axis:h,ideal,earliest,latest,aligned,
    ready: aligned && distance<=earliest && distance>=latest && state.speed>=2.55}
}
function smoothTurn(speed: number) {
  return mix(0.9,mix(1.68,1.35,smooth(1.8,5.55,speed)),smooth(0,1.55,speed))
}
export function elapsedText(sec: number, precision=true) {
  const n=Math.floor(sec*10+0.00001)
  return `${Math.floor(n/600)}:${String(Math.floor(n/10)%60).padStart(2,'0')}${precision?','+n%10:''}`
}
const tickLength = 1/120

/** A fixed-step simulation. Rendering, input devices and score persistence are
 * intentionally kept outside, so every ride can also be played back. */
export class Ride {
  readonly state: Frame
  readonly school?: School
  readonly training?:Training
  readonly hands=new RidingAids(this)
  extraTime=false
  useReins=true
  readonly arena:typeof halls[keyof typeof halls]
  readonly results: Evaluation[]=[]
  readonly refusals: Evaluation[]=[]
  readonly fallen = new Map<number,number>()
  readonly sounds: Sound[]=[]
  readonly recording: Frame[]=[]
  target: Gait=0
  steering=0
  extend=false
  assist: boolean
  completed=false
  bestJump=0
  jumpCount=0
  hold=0
  faultCount=0
  clean=0
  feedback={text:'',tone:'note' as Cue,until:0}
  deviated=0
  private accumulator=0
  private speedLimit=Infinity
  private started=false
  private turn=0
  private wait=0
  private timeSinceTurn=100
  private jumpTime=0
  private flightPhase=0
  private pending: JumpInfo | null=null
  private timing=0
  private processed=false
  private manualStop=false
  private missed=false
  private settle=0
  private figureDistance=0
  private lineQuality=0
  private paceQuality=0
  private wrongLead=0
  private stepCount=0
  private haltWait=0
  private leadTarget=1
  private thud=0
  private liftSound=false
  private schoolLimit=Infinity

  constructor(readonly course: Course, assist=true, readonly mount=0, readonly bareback=false) {
    course.trail?.populate()
    this.arena=halls[course.hall??'club']
    this.assist=assist
    if(course.lesson) this.school=new School(mount)
    const {x,z,heading}=course.track.points[0]
    this.state={...restMotion(),x,z,heading,distance:0,elapsed:0,stage:0,progress:0,faults:0,reset:0,signals:0,signalStep:0,response:'',size:horseSize(mount)}
    if(course.drill) this.training=new Training(this)
  }

  get aidInput() {return this.training??this.hands}
  get guided() {return !this.training && this.assist && this.course.mode!=='free'}
  get gait() {return gaitAt(this.state.speed)}
  get landmark() {return this.course.trail?.marks[this.state.stage]}
  get figure():Figure|undefined {return this.course.figures[this.state.stage]}
  get fence():Fence|undefined {return this.course.fences[this.state.stage]}
  get preparing() {return !!this.pending}
  get recovering() {return this.wait>0}
  get finishing() {return this.settle>0 || this.completed}
  get score() {
    return Math.round(this.results.reduce((n,r)=>n+r.score,0)*10 / Math.max(1,this.results.length))/10
  }
  get time() {return this.state.elapsed}
  get overJump() {return this.state.jump>=0}
  get stopAtX() {return this.figure?.gait===0}
  get atHaltCue() {
    const f=this.figure,s=this.state
    return this.stopAtX || !!f && this.course.figures[s.stage+1]?.gait===0 &&
      f.to-s.progress<Math.max(1.02,s.speed*s.speed/11.9+.69)
  }
  get approach() {
    if(this.course.mode==='jump' && this.fence) return jumpInfo(this.state,this.fence)
    if(this.course.mode==='free') {
      let best: JumpInfo | undefined
      for(const fence of this.course.fences){
        const info=jumpInfo(this.state,fence,Math.cos(this.state.heading-fence.heading)<0)
        if (info.distance>0 && info.distance<11 && Math.abs(info.offset)<2.5 &&
          (!best || info.distance<best.distance)) best=info
      }
      return best
    }
    return undefined
  }

  cue(text:string,tone:Cue='note',duration=1.65) {
    this.feedback={text,tone,until:this.state.time+duration}
  }
  request(gait:Gait,quick=false) {
    if (this.training || this.completed || this.settle>0 || this.wait>0) return
    this.manualStop=quick && gait===0
    this.target=gait
    if(gait!==3) this.hands.lead=0
    if(gait===0) this.pending=null
    if (gait>0) this.started=true
  }
  change(delta: number) {
    this.request(clamp(this.target+delta,0,3) as Gait)
  }
  followGroup() {
    const school=this.school
    if(!school || this.overJump || this.recovering) return
    if(!school.following) {
      const next=school.ahead(this.state,2)
      if(!next || Math.cos(next.heading-this.state.heading)<0.48) this.onPath({...school.behind(),s:0})
      school.following=true
      this.request(school.target)
      this.cue('Följ spåret · Styr för att lämna gruppen','note',2.45)
    } else {
      school.following=false
      this.cue('Du styr själv')
    }
  }
  jump() {
    if(this.course.trail || this.training || this.overJump || this.pending || this.recovering || this.finishing) return
    if(this.course.mode==='dressage') {
      this.cue('Följ dressyrprogrammet')
      return
    }
    const a=this.approach
    if(this.state.speed<2.55) {
      this.cue('Kom fram i trav eller galopp')
      return
    }
    const height=a && a.distance<6 ? a.fence.height : 0.55
    const travel=takeoffSpeed(this.state.speed) * strideTime(height)
    if(this.school && !this.school.landingClear(this.state,travel)) {
      this.cue('Lämna plats för de andra hästarna')
      return
    }
    if(this.school) this.school.following=false
    const endX=this.state.x+Math.sin(this.state.heading)*travel
    const endZ=this.state.z+Math.cos(this.state.heading)*travel
    if(Math.abs(endX)>this.arena.width/2-1.3 || Math.abs(endZ)>this.arena.length/2-1.25) {
      this.cue('För nära sargen för att hoppa')
      return
    }
    if(a && a.distance>1.05 && a.distance<a.earliest+0.7 && a.aligned) {
      this.pending=a
      this.timing=clamp(1-Math.abs(a.distance-a.ideal-0.62)/2.62)
      if(!a.ready) this.timing=Math.min(0.23,this.timing)
      if(a.distance<=a.ideal) this.launch(height)
      return
    }
    if(a && a.distance>0 && a.distance<1.14) {
      this.cue('För sent avstamp','fault')
      return
    }
    this.timing=0
    this.launch(height)
  }
  private launch(height:number) {
    this.state.speed=takeoffSpeed(this.state.speed)
    if(this.useReins) this.hands.takeoff()
    this.state.jump=0
    this.state.landingLead=this.guided && this.target===3 && this.gait===3 ? this.hands.recommendedLead:undefined
    this.state.height=height
    this.pending=null
    this.processed=false
    this.jumpTime=strideTime(height)
    // Synchronize the trailing forefoot with the first landing beat.
    // Spread the shortest adjustment through the suspended part of the jump.
    const first=this.state.speed<4.2 ? 0 : .2
    this.flightPhase=wrap(first-this.state.phase-landing*this.jumpTime*cadence(this.state.speed)/this.state.size+.5)-.5
    this.jumpCount++
    this.liftSound=true
  }

  private onPath(point: TrackPoint) {
    this.hands.cancel(true)
    const s = this.state
    s.x=point.x
    s.z=point.z
    s.heading=point.heading
    s.progress=point.s
    s.speed=0
    s.bend=0
    s.turnRate=0
    s.phase=0
    s.jump=-1
    s.reset++
    this.turn=0
    this.timeSinceTurn=100
    this.wait=0
    this.deviated=0
    this.hold=0
    this.pending=null
    this.steering=0
    this.target=0
    this.manualStop=false
  }
  returnToLine() {
    if(this.training || this.finishing || this.overJump || this.recovering) return
    if(this.course.trail) {
      this.onPath(this.course.track.at(this.state.progress))
      this.cue('Tillbaka på stigen')
      return
    }
    if(this.course.mode==='jump' && this.fence) {
      // Rejoin where we left the line. Back up for a fresh approach if
      // necessary, but don't skip straight to the far side of the arena.
      this.onPath(this.course.track.at(Math.min(this.state.progress,this.fence.s-9.16)))
    } else if(this.figure) {
      this.onPath(this.course.track.at(this.figure.gait===0 ? this.figure.to : this.state.progress))
    } else if(this.school) {
      this.onPath({...this.school.behind(),s:0})
    } else {
      this.onPath(this.course.track.points[0])
    }
    this.cue('Redo för en ny start')
  }
  private refuse(reason:string, wrong=false) {
    const s=this.state
    if(this.recovering || this.finishing) return
    this.pending=null
    this.hands.cancel(true)
    this.missed=true
    this.manualStop=true
    this.target=0
    this.wait=1.69
    this.turn=s.turnRate=s.bend=0
    s.speed=Math.min(1.15,s.speed)
    s.jump=-1
    this.sounds.push({type:'refuse'})
    if(this.course.mode==='jump') {
      s.faults+=4
      this.faultCount++
      this.refusals.push({name:`Hinder ${s.stage+1}`,result:wrong?'Fel väg':'Vägran',score:0,faults:4,at:s.elapsed})
      this.cue(`${wrong?'Fel väg':'Vägran'} · +4 fel  ·  ${reason}`,'fault',1.72)
    } else this.cue(reason,'fault',1.56)
  }
  private fencePass(a:JumpInfo) {
    const s=this.state
    if(this.processed) return
    this.processed=true
    const offset=Math.abs(a.offset)
    const quality = this.timing*0.56 + (1-clamp(offset/1.4))*0.22 +
      0.12*clamp((a.alignment-0.8)*5) + 0.1*clamp((s.speed-2.6)/2.5)
    const low=s.speed<4.2 && a.fence.height>0.71
    const displaced = offset>1.325 || a.alignment<0.855
    const late = s.jump<0.328
    const early = s.jump>0.653
    const knock=late || early || low || displaced || this.timing<0.28
    let result = quality>0.87?'Perfekt avsprång':'Fint språng'
    if(knock) {
      result = low?'Öka till galopp':displaced?'Sikta mot mitten':late?'Avstampet kom sent':'Avstampet kom tidigt'
      this.fallen.set(a.fence.number,s.time)
      this.sounds.push({type:'rail'})
      if(this.course.mode==='jump') {
        s.faults+=4
        this.faultCount++
        this.cue(`Rivning · +4 fel  ·  ${result}`,'fault')
      } else this.cue(`Rivning · ${result}`,'fault')
    } else {
      this.clean++
      this.bestJump=Math.max(this.bestJump,a.fence.height)
      this.cue(result,'good',1.24)
      this.sounds.push({type:'score'})
    }
    if(this.course.mode==='jump') {
      this.results.push({name:`Hinder ${a.fence.number}`,result,score:knock?4.5:Math.round((6.4+3.6*quality)*10)/10,faults:knock?4:0,at:s.elapsed})
      s.stage++
      if(!this.fence) this.settle=1.72
    }
  }

  private crossings(prevX:number,prevZ:number) {
    const s=this.state
    for(const f of this.course.fences) {
      const reverse = Math.cos(s.heading-f.heading)<0
      const angle=f.heading+(reverse?Math.PI:0)
      const dx=f.x-s.x,dz=f.z-s.z
      if(Math.abs(dx)>3.4 || Math.abs(dz)>3.4) continue
      const forward=Math.sin(angle),ahead=Math.cos(angle)
      const dist=dx*forward+dz*ahead
      const side=dz*forward-dx*ahead
      const prev=(f.x-prevX)*forward+(f.z-prevZ)*ahead
      if(prev<=dist || prev<0 || Math.abs(side)>f.width*0.5+0.41) continue
      const wrong=this.course.mode==='jump' && (reverse || this.fence!==f)
      const post=Math.abs(side)>f.width*0.5-0.243
      if(dist<1.14 && (post || wrong || !this.overJump)) {
        this.refuse(wrong?'Följ hindernumren':post?'Sikta mitt på hindret':s.speed<2.55?'Öka tempot':'Ge hopptecknet tidigare',wrong)
        return
      }
      if(prev>=0 && dist<0) this.fencePass(jumpInfo(s,f,reverse))
    }
    if(this.course.mode==='jump' && this.fence && !this.recovering &&
       s.progress>this.fence.s+0.48 && !this.overJump) this.refuse('Rid genom hindret',true)
  }

  private judge(figure: Figure,dt:number,delta:number) {
    const s=this.state
    const end=this.course.track.at(figure.to)
    const dist=hypot(end.x-s.x,end.z-s.z)
    if(figure.gait===0) {
      this.haltWait+=dt
      this.hold=dist<1.64 && s.speed<0.24 && this.target===0 ? this.hold+dt : 0
      if(this.hold+1e-6<figure.seconds) return
      this.mark(figure,clamp(1-dist*0.2-0.07*Math.max(0,this.haltWait-figure.seconds-2)),1)
      this.hold=0
      this.haltWait=0
      return
    }
    if(delta>0 && s.progress>figure.from+1.85) {
      const at = this.course.track.at(s.progress)
      const facing = 0.5 + 0.5*Math.cos(at.heading-s.heading)
      const onTrack=clamp(1 - Math.pow(this.deviated/2.3,1.33))
      const gaitError=Math.abs(speeds[figure.gait]-s.speed)
      const pace = this.gait===figure.gait ? 1-clamp(gaitError*0.315,0,0.44) : 0.17 * clamp(1-gaitError/3.3)
      this.lineQuality+=delta*onTrack*facing
      const wrong=this.gait===3 && figure.lead && s.lead!==figure.lead
      if(wrong) this.wrongLead+=delta
      this.paceQuality+=delta*pace*(wrong?.46:1)
      this.figureDistance+=delta
    }
    const next=this.course.figures[s.stage+1]
    const beforeHalt=next?.gait===0 && this.target===0 && dist<1.58
    if((s.progress>=figure.to-0.18 && dist<2.34) || beforeHalt) {
      const weight=Math.max(1,this.figureDistance)
      this.mark(figure,this.lineQuality/weight,this.paceQuality/weight)
    }
  }
  private mark(figure:Figure,line:number,pace:number) {
    const score=Math.round((figure.gait===0 ? line : line*0.42+pace*0.58)*100)/10
    const result=figure.gait===0 ? 'Halt i tre sekunder' : this.wrongLead>Math.max(1,this.figureDistance*.11)?
      'Öva på '+(figure.lead===1?'vänster':'höger')+' galopp': pace<0.68 ? `Öva på ${gaits[figure.gait].toLowerCase()}en` :
      line<0.76 ? 'Håll dig närmare ridvägen' : score>=9?'Utmärkt rytm':'Fin ridväg'
    this.results.push({name:`${figure.letter} · ${gaits[figure.gait]}`,result,score,faults:0,at:this.time})
    this.cue(`${figure.letter}  ·  ${score.toFixed(1).replace('.',',')} / 10`,score>=7?'good':'note',1.48)
    this.sounds.push({type:'score'})
    this.figureDistance=this.lineQuality=this.paceQuality=this.wrongLead=0
    this.state.stage++
    if(!this.figure) this.settle=1.3
  }
  private followTrail(dt:number,dx:number,dz:number) {
    const s=this.state,trail=this.course.trail!,track=trail.track
    const {gx,gz}=trail.slope(s.x,s.z)
    const dy=gx*dx+gz*dz, scale=dt*s.speed/(hypot(dx,dy,dz)||1)
    const x=s.x+dx*scale,z=s.z+dz*scale
    const front=.86*s.size
    const block=trail.blocked(x,z)||trail.blocked(x+Math.sin(s.heading)*front,z+Math.cos(s.heading)*front)
    if(block && s.speed>0) {
      this.hands.cancel(true)
      s.speed=0
      this.target=0
      if(this.thud<=0) {
        this.cue(block+' · Sväng och rid vidare','note',2.4)
        this.sounds.push({type:'stop'})
        this.thud=1.5
      }
      return
    }
    s.x=x
    s.z=z
    s.distance+=s.speed*dt
    const mark=this.landmark
    if(!mark || this.finishing) return
    const last=trail.marks[s.stage-1]?.s??0
    // Rejoin a little further along after a detour, without skipping any sights
    // or mistaking the start for the finish of a closed circuit.
    const rejoining=this.deviated>2.6
    const match=track.nearest(x,z,Math.max(last,s.progress-(rejoining?32:2.5)),Math.min(mark.s,s.progress+(rejoining?65:3.9)))
    const p=track.at(match.s)
    this.deviated=hypot(p.x-x,p.z-z)
    if(this.deviated<3.6) s.progress=match.s
    const home=mark.kind==='home'
    if(hypot(mark.x-x,mark.z-z)<(home?1.15:3.5) && mark.s-s.progress<(home?.5:.23)) {
      s.stage++
      s.progress=mark.s
      this.results.push({name:mark.name,result:Math.round(s.distance)+' m',at:this.time,score:0,faults:0})
      this.cue(home?'Hemma vid stallet':mark.name,'good',2)
      if(home) {
        this.hands.cancel(true)
        this.target=0
        this.manualStop=true
        this.settle=1.55
      }
    }
  }

  private updateLine() {
    if(this.course.mode==='free') return 0
    const s=this.state
    const track=this.course.track
    const before=s.progress
    const cap=this.figure?.to ?? (this.fence ? this.fence.s+0.62 : track.length)
    const point=track.nearest(s.x,s.z,Math.max(0,before-2.5),Math.min(track.length,cap,before+3.9))
    this.deviated=point.distance
    // Direction errors can be corrected without losing a completed exercise.
    const min=this.figure?.from ?? Math.max(0,(this.course.fences[s.stage-1]?.s ?? 0))
    if(point.distance<3.82) s.progress=clamp(point.s,min,cap)
    return Math.max(0,s.progress-before)
  }

  private aids(dt:number) {
    const s=this.state
    const limit=smoothTurn(s.speed)
    const manual=this.steering||this.hands.steering
    const override=Math.abs(manual)>.02 || this.hands.yielding
    let steering=manual*limit
    this.speedLimit=this.schoolLimit
    this.timeSinceTurn=override ? 0 : this.timeSinceTurn+dt
    if(this.school?.following && override) {
      this.school.following=false
      this.cue('Du styr själv')
    }
    const schoolGoal=this.school?.following?this.school.ahead(s,1.12+0.342*s.speed):undefined
    if ((this.guided||schoolGoal) && this.timeSinceTurn>0.31 && !this.recovering) {
      const look=1.12+0.342*s.speed
      const stop=this.stopAtX
      const to=schoolGoal??this.course.track.at(stop ? this.figure!.to : s.progress+look)
      const dx=to.x-s.x,dz=to.z-s.z
      const d=hypot(dx,dz)
      const delta=angleDiff(Math.atan2(dx,dz),s.heading)
      const pursuit=2*s.speed*Math.sin(delta)/Math.max(0.77,d)
      const corrective=clamp(delta*2.7,-limit,limit)
      const angle= Math.abs(delta)
      steering=mix(pursuit,corrective,smooth(0.39,1.02,angle))
      if (s.speed<0.18 || (stop && d<0.9)) steering=0
      steering=clamp(steering,-limit,limit) * smooth(0.31,0.62,this.timeSinceTurn)
      if(angle>0.8 && !stop) this.speedLimit=2.48
      const next = this.figure && this.course.figures[s.stage+1]
      if(stop || next?.gait===0) {
        const end=this.course.track.at(this.figure!.to)
        const left=hypot(end.x-s.x,end.z-s.z)
        this.speedLimit=Math.min(this.speedLimit,Math.sqrt(Math.max(0,left-0.16)*6.52))
        if (stop && left<0.22) this.speedLimit=0
      }
    }
    if(this.landmark?.kind==='home' && this.deviated<2 && !override) {
      this.speedLimit=Math.min(this.speedLimit,Math.max(1.05,Math.sqrt((this.landmark.s-s.progress)*5.7)))
    }
    if(this.overJump || this.recovering) steering=0
    this.turn=damp(this.turn,steering,Math.abs(manual)>0.01 ? 7.72:13.9,dt)
    // A deliberate lead is retained through the bend. The assisted
    // controls can choose a lead when the player hasn't asked for one.
    if(this.hands.lead && this.target===3) this.leadTarget=this.hands.lead
    else if(this.target===3 && this.figure?.lead) this.leadTarget=this.figure.lead
    else if(Math.abs(this.turn)>0.14) this.leadTarget=Math.sign(this.turn)
    if(s.speed<4.2 || s.phase>0.81 && s.phase<0.84) s.lead=this.leadTarget
    s.turnRate=this.turn
    s.heading+=s.turnRate*dt
    s.bend=damp(s.bend,this.turn/limit*mix(0.46,1,smooth(0,1.55,s.speed)),7,dt)
    const balance=this.hands.balancing
    const desired=Math.min(speeds[this.target]*(this.extend||this.hands.prolong?1.129:1)*(1-.18*balance),this.speedLimit)
    const braking=this.manualStop || this.schoolLimit<s.speed ? 6.42 : 3.65
    if(!this.overJump) s.speed=approach(s.speed,desired,(s.speed>desired ? braking:2.86)*dt)
    const pace=this.course.mode==='dressage'?.62:.065
    s.collection=damp(s.collection,Math.min(1,pace+.55*balance+.15*Math.abs(this.hands.shift)),4.8,dt)
    const shift=this.hands.shift*Math.min(.445*s.speed,.96)
    s.lateral=this.overJump?0:clamp(damp(s.lateral,shift,8,dt),-.52*s.speed,.52*s.speed)
  }
  private movement(dt:number) {
    const s=this.state
    const old=s.phase
    const activeSpeed=strideSpeed(s)
    const pace=cadence(activeSpeed)/s.size
    if(activeSpeed>0.015) s.phase=wrap(s.phase+dt*pace)
    if(this.overJump) {
      const last=s.jump
      s.jump+=dt/this.jumpTime
      s.phase=wrap(s.phase+this.flightPhase*(smooth(.17,.8,s.jump)-smooth(.17,.8,last)))
      if(s.landingLead && s.jump>=.66 && last<.66) {
        this.hands.lead=this.leadTarget=s.lead=s.landingLead
      }
      if(s.jump>=1) {
        s.jump=-1
        s.landingLead=undefined
        this.processed=false
      } else if(s.jump>=landing && last<landing) {
        this.sounds.push({type:'land',leg:s.speed<4.2 || s.lead<0 ? 0:1})
      }
    } else if(this.pending) {
      const a=this.approach
      if(!a || !a.aligned || s.speed<2.45) this.pending=null
      else if(a.distance<=a.ideal) this.launch(a.fence.height)
    }
    const beat=gaitAt(activeSpeed)
    if(beat>0 && !this.overJump) {
      for(let leg=0;leg<4;leg++) {
        const at=contact(beat,leg,s.lead)
        if(wrap(old-at)>wrap(s.phase-at)) this.sounds.push({type:'step',leg})
      }
    }
    const forward=Math.sqrt(Math.max(0,s.speed*s.speed-s.lateral*s.lateral))
    const prevX=s.x,prevZ=s.z
    const dx=Math.sin(s.heading)*forward+Math.cos(s.heading)*s.lateral
    const dz=Math.cos(s.heading)*forward-Math.sin(s.heading)*s.lateral
    if(this.course.trail) return this.followTrail(dt,dx,dz)
    const x=s.x+dx*dt
    const z=s.z+dz*dt
    const limitX=this.arena.width/2-.59-Math.abs(Math.sin(s.heading))*0.92
    const limitZ=this.arena.length/2-.6-Math.abs(Math.cos(s.heading))*0.92
    s.x=clamp(x,-limitX,limitX)
    s.z=clamp(z,-limitZ,limitZ)
    const intoWall=(Math.abs(x)>limitX+0.0001 && x*dx>0)
      || (Math.abs(z)>limitZ+0.0001 && z*dz>0)
    if(intoWall && s.speed>0) {
      s.x=clamp(prevX,-limitX,limitX)
      s.z=clamp(prevZ,-limitZ,limitZ)
      s.speed=0
      this.target=0
      this.hands.cancel(true)
      this.pending=null
      if (this.thud<=0) {
        this.cue('Vid sargen · Sväng och rid fram igen','note',2.2)
        this.sounds.push({type:'stop'})
        this.thud=1.45
      }
    }
    s.distance+=hypot(s.x-prevX,s.z-prevZ)
    const delta=this.updateLine()
    if(this.finishing) return
    if(this.course.fences.length) this.crossings(prevX,prevZ)
    if(this.figure) this.judge(this.figure,dt,delta)
  }

  private tick(dt:number) {
    if(this.training) return this.training.tick(dt)
    const s=this.state
    s.time+=dt
    this.hands.update(dt)
    if(this.school) this.schoolLimit=this.school.update(s,dt,this.started)
    if(!this.started && this.steering===0 && !this.hands.turning && Math.abs(this.turn)<1e-4 && Math.abs(s.bend)<0.001) return
    if(this.started && !this.finishing) s.elapsed+=dt
    this.thud-=dt
    if(this.wait>0) {
      s.speed=approach(s.speed,0,6*dt)
      this.wait-=dt
      if(this.wait<=0) {
        if(this.course.mode==='jump') this.returnToLine()
        else if(this.missed) {
          s.x=clamp(s.x-Math.sin(s.heading)*0.67,1.4-this.arena.width/2,this.arena.width/2-1.4)
          s.z=clamp(s.z-Math.cos(s.heading)*0.67,1.5-this.arena.length/2,this.arena.length/2-1.5)
        }
        this.missed=false
      }
    } else {
      if(this.settle>0) {
        this.target=0
        this.steering=0
        this.manualStop=true
        this.settle-=dt
        if(this.settle<=0) {
          this.completed=true
          this.recording.push({...s})
          return
        }
      }
      this.aids(dt)
      this.movement(dt)
    }
    if(this.started && this.course.mode!=='free' && this.stepCount++%4===0 && this.recording.length < 54000) {
      this.recording.push({...s})
    }
  }

  advance(seconds:number) {
    this.sounds.length=0
    if(this.school) this.school.beats.length=0
    this.accumulator+=clamp(seconds,0,0.2)
    while(this.accumulator>=tickLength && !this.completed) {
      this.tick(tickLength)
      this.accumulator-=tickLength
    }
    if(this.liftSound) {
      this.sounds.push({type:'lift'})
      this.liftSound=false
    }
    if(this.school) for(const beat of this.school.beats) this.sounds.push({type:'school',...beat})
    if(this.course.mode==='free' && this.fallen.size) {
      for(const [number,at] of this.fallen) {
        const f=this.course.fences[number-1]
        if(this.state.time-at>4 && hypot(f.x-this.state.x,f.z-this.state.z)>7) this.fallen.delete(number)
      }
    }
    return this.state
  }
  get lift() {
    return jumpPose(this.state.jump,this.state.height).up
  }
}

export function replayAt(recording:Frame[],seconds:number):Frame {
  const k=clamp(seconds*30,0,recording.length-1)
  const a=recording[Math.floor(k)],b=recording[Math.ceil(k)]
  if(a===b || a.reset!==b.reset) return {...a}
  const t=k-Math.floor(k)
  const frame={...a}
  for(const key of ['x','z','heading','speed','bend','turnRate','time','elapsed','distance','height','progress',
    'flexion','lateral','handL','handR','legL','legR','backL','backR','collection'] as const) frame[key]=mix(a[key],b[key],t)
  frame.phase=wrap(a.phase+wrap(b.phase-a.phase)*t)
  if (a.jump>=0 && b.jump>=0) frame.jump=mix(a.jump,b.jump,t)
  return frame
}
