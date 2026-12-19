import type { Course } from './course'
import type { Ride } from './ride'
import { opposite,sideName,type Direction } from './stable'
import { approach, clamp, damp, mix, wrap } from './math'
import { cadence, contact, gaitAt, speeds, type Gait } from './motion'

// Left is always the rider's left. A brief overlap window makes two aids
// together possible both with two thumbs and with a single pointer.
export const aidPads=[
  {bit:1,key:'Q',code:'KeyQ',name:'Vänster tygel',label:'Tygel',side:1},
  {bit:2,key:'E',code:'KeyE',name:'Höger tygel',label:'Tygel',side:-1},
  {bit:4,key:'A',code:'KeyA',name:'Vänster skänkel vid gjorden',label:'Vid gjorden',side:1},
  {bit:8,key:'D',code:'KeyD',name:'Höger skänkel vid gjorden',label:'Vid gjorden',side:-1},
  {bit:16,key:'Z',code:'KeyZ',name:'Vänster skänkel lite bak',label:'Lite bak',side:1},
  {bit:32,key:'X',code:'KeyX',name:'Höger skänkel lite bak',label:'Lite bak',side:-1},
] as const
const reins=3,legs=12
const rein=(s:number)=>s===1?1:2
const leg=(s:number)=>s===1?4:8
const back=(s:number)=>s===1?16:32
type Action='start'|'trot'|'flex'|'balance'|'guard'|'corner'|'shift'|'straight'|'canter'|'down'|'halt'
type Task={at:number,action:Action,mask:number,title:string,how:string,why:string}
type Plan=NonNullable<Course['drill']>

export function trainingSteps(course:Course) {
  const {exercise,side,entry,exit}=course.drill!
  const steps:Task[]=[]
  const add=(at:number,action:Action,mask:number,title:string,how:string,why:string)=>
    steps.push({at,action,mask,title,how,why})
  const inside=exercise==='yield'?opposite(side):side
  const outside=opposite(inside)
  const inner=sideName(inside),outer=sideName(outside)
  const upper=(s:string)=>s[0].toUpperCase()+s.slice(1)
  const flex=(at:number,dir:Direction)=>{
    const side=sideName(dir)
    add(at,'flex',rein(dir),'Ställ lätt åt '+side,upper(side)+' tygel, mjukna sedan',
        'Be om en liten ställning i nacken. Se en aning av ögat på '+side+' sida. Behåll mjuk kontakt med den andra tygeln.')
  }
  const balance=(at:number)=>add(at,'balance',reins,'Gör en halvhalt','Slut båda händerna kort och mjukna',
    'Sitt stadigt, behåll framåtbjudningen och slut fingrarna en kort stund. Lätta så snart hästen svarar. Spelet hjälper till med sits och drivning.')
  const guard=(at:number)=>add(at,'guard',back(outside),'Vakta bakdelen',upper(outer)+' skänkel lite bak',
    'Låt '+outer+' skänkel vila strax bakom gjorden. Den hindrar bakdelen från att svänga ut. I spelet ligger skänkeln kvar tills du rätar ut.')
  const straight=(at:number)=>add(at,'straight',legs,'Rikta rakt fram','Båda skänklarna vid gjorden',
    'Räta ut halsen och släpp den sidförande hjälpen. Rid fram mellan två jämna tyglar och skänklar.')
  const trot=(at:number)=>add(at,'trot',legs,'Kom fram i trav','Driv kort med båda skänklarna',
    'Be om mer aktivitet vid gjorden. Följ mjukt med händerna och låt skänklarna vila när traven kommer.')
  const down=(at:number,trotting:boolean)=>add(at,'down',reins,trotting?'Bryt av till trav':'Sakta av till skritt','Båda tyglarna, ge sedan efter',
    'Räta på dig och följ med lite mindre med sätet. Slut båda händerna och mjukna när hästen går över i '+(trotting?'trav.':'skritt.'))
  const halt=(at:number)=>add(at,'halt',reins,'Gör halt','Slut båda händerna, mjukna vid halt',
    'Sitt djupt och tänk stilla. Håll hästen rak med skänklarna. Lätta i handen när hästen står stilla.')
  add(0,'start',legs,'Börja skritta','Båda skänklarna vid gjorden',
    'Se framåt, sitt mitt över hästen och be om skritt. Lägg an båda vaderna lätt, släpp trycket och följ sedan rörelsen.')
  if(exercise==='basic') {
    flex(3.2,side)
    flex(6.6,opposite(side))
    balance(10)
    trot(13.3)
    down(21.3,false)
    halt(26.5)
  } else if(exercise==='corner') {
    balance(entry-8.6)
    flex(entry-5.5,inside)
    guard(entry-2.65)
    const pair=leg(inside)|rein(outside)
    add(entry,'corner',pair,'Rid in i hörnet',upper(inner)+' skänkel + '+outer+' tygel',
      'Se genom hörnet. Forma hästen runt '+inner+' skänkel vid gjorden och reglera bågen med stöd på '+outer+' tygel. Följ med i handen.')
    add(mix(entry,exit,.49),'corner',pair,'Följ bågen',upper(inner)+' skänkel + '+outer+' tygel',
      'Behåll takten. Stöd med '+inner+' skänkel och fånga upp ytterbogen med en stadig, följsam '+outer+' tygel. Rid en jämn kvartscirkel.')
    straight(exit)
    halt(exit+4.8)
  } else if(exercise==='yield') {
    balance(entry-6.8)
    flex(entry-4.4,inside)
    guard(entry-2.25)
    for(let i=0;i<5;i++) {
      add(mix(entry,exit,i/5),'shift',leg(inside)|(i===0?rein(outside):0),
        (i===0?'Flytta åt ':'Fortsätt åt ')+outer,
        upper(inner)+' skänkel'+(i===0?' + '+outer+' tygel':' vid gjorden'),
        'Ställ lätt åt '+inner+' och flytta undan för '+inner+' skänkel i takt med bakbenet. Stödet på '+outer+' tygel håller bogen på plats. Håll bålen nästan rak och låt framdelen leda lite.')
    }
    straight(exit)
    halt(exit+4.3)
  } else {
    const marker=course.track.length*.47
    trot(2.9)
    balance(marker-7.7)
    flex(marker-3.85,inside)
    add(marker,'canter',leg(inside)|back(outside),'Fatta '+inner+' galopp',
      upper(outer)+' lite bak + '+inner+' vid gjorden',
      'I jämn trav, håll lätt ställning åt '+inner+'. För '+outer+' skänkel en aning bakåt och be om galopp med '+inner+' skänkel vid gjorden. Följ språnget framåt utan att luta dig.')
    down(marker+(course.hall==='large'?14.8:8.4),true)
    down(marker+(course.hall==='large'?20.7:12.4),false)
    halt(course.track.length-1.6)
  }
  return steps
}

export class Training {
  readonly steps:Task[]
  readonly plan:Plan
  held=0
  gathered=0
  offered=0
  open=true
  releasing=false
  waiting=false
  left=0
  errors=0
  long=false
  private attemptAt?:number
  coach:boolean
  private penalty=0
  private advice=''
  private grace=0
  private pressTime=0
  private sinceOpen=0
  private earliest=0
  private queued=false
  private pulse=Array(6).fill(0) as number[]
  private neck=0
  private check=0
  private move=0
  private arc=0
  private push=0
  private guarded=0
  private lead=1
  private lastWrong=-1
  private wobble=0
  private recordingTick=0
  private done=0
  private started=false
  constructor(readonly ride:Ride) {
    this.plan=ride.course.drill!
    this.steps=trainingSteps(ride.course)
    this.coach=this.plan.coach
  }
  get current():Task|undefined {return this.steps[this.ride.state.stage]}
  get required() {return this.open && !this.queued && !this.releasing ? (this.current?.mask??0)&~this.gathered:0}
  get active() {return this.held|this.gathered|this.offered}
  get accepted() {return this.queued}
  get complete() {return this.done>0}
  private warn(msg:string,amount=1.5) {
    const t=this.ride.state.time
    if(t-this.lastWrong<.38) return
    this.penalty+=amount
    this.advice=msg
    this.errors++
    this.ride.cue(msg,'fault',1.45)
    this.lastWrong=t
  }
  press(bit:number) {
    const task=this.current
    if(!task || this.held&bit || this.ride.completed) return
    const index=aidPads.findIndex(p=>p.bit===bit)
    if(index<0) return
    this.attemptAt??=this.ride.state.elapsed
    this.ride.state.signalStep=this.ride.state.stage
    if(!this.held && !this.gathered) this.pulse.fill(0)
    this.pulse[index]=.34
    this.held|=bit
    if(!this.open || this.queued) {
      this.warn('Vänta in nästa markering',.6)
      return
    }
    // Conflicting aids cancel this attempt. Releasing every control
    // after pressing the whole pad must never solve the exercise.
    if(this.held&~task.mask) {
      this.releasing=false
      this.gathered=0
      if(bit&task.mask) return
      const wrongSide=(bit&21)!==0 ? 1:-1
      this.wobble=wrongSide*(bit&3?.84:-.53)
      if(bit&3 && !(task.mask&3)) this.warn('Mjukna i handen. Använd skänkeln.')
      else if(bit&12 && task.mask===reins) this.warn('Låt skänkeln vila. Slut händerna.')
      else if(bit&48 && task.mask&12) this.warn('Flytta fram skänkeln till gjorden')
      else if(bit&12 && task.mask&48) this.warn('Ytterskänkeln ska lite längre bak')
      else if(task.action==='shift') this.warn('Flytta undan för motsatt skänkel')
      else this.warn(bit&3?'Prova den andra tygeln':'Prova andra skänkeln')
      return
    }
    if(!this.gathered) this.pressTime=0
    this.gathered|=bit
    this.grace=.95
    if(this.gathered===task.mask) this.releasing=true
  }
  release(bit:number) {this.held&=~bit}
  cancel() {
    this.held=this.gathered=this.offered=this.ride.state.signals=0
    this.releasing=false
    this.long=false
    this.pulse.fill(0)
  }
  private readAids(dt:number) {
    const task=this.current
    this.offered=0
    const s=this.ride.state
    for(let i=0;i<6;i++) {
      this.pulse[i]=Math.max(0,this.pulse[i]-dt)
      if(this.pulse[i]>0) this.offered|=aidPads[i].bit
    }
    const contact=s.signals=this.held|this.offered
    const intensity=(bit:number)=>Number((bit&contact)!==0)
    s.handL=damp(s.handL,intensity(1),15,dt)
    s.handR=damp(s.handR,intensity(2),15,dt)
    s.legL=damp(s.legL,intensity(4),14,dt)
    s.legR=damp(s.legR,intensity(8),14,dt)
    s.backL=damp(s.backL,Math.max(intensity(16),this.guarded===1?.71:0),12,dt)
    s.backR=damp(s.backR,Math.max(intensity(32),this.guarded===-1?.71:0),12,dt)
    if(!task || this.queued) return
    if(this.open) this.sinceOpen+=dt
    if(!this.gathered) return
    this.pressTime+=dt
    this.grace-=dt
    if(this.pressTime>1.16 && !this.long && this.held) {
      this.long=true
      this.warn(this.held&3?'Ge efter nu. Mjukna i handen.':'Lätta på skänkeltrycket nu',1.2)
    }
    if(this.releasing && !this.held) {
      this.queued=true
      this.releasing=false
      this.gathered=0
      this.earliest=Math.abs(task.at-s.progress)/Math.max(1,s.speed)
      return
    }
    if(!this.releasing && this.grace<0 && !this.held) {
      this.gathered=0
      this.warn('Ge de två hjälperna närmare varandra',.65)
    }
  }
  private respond(task:Task) {
    const r=this.ride,s=r.state
    const {side,exercise}=this.plan
    const inside=exercise==='yield'?opposite(side):side
    let answer='Mjuk eftergift'
    switch(task.action) {
      case 'start': r.target=1; this.started=true;answer='Fin igångsättning';break
      case 'trot': r.target=2;answer='Fram i trav';break
      case 'down': r.target=r.target===3?2:1;this.guarded=this.neck=0;answer='Mjuk avsaktning';break
      case 'halt': r.target=0;this.guarded=this.neck=0;answer='Rak halt';break
      case 'flex':
        this.neck=task.mask===1?1:-1
        answer='Lätt ställning åt '+sideName(this.neck as Direction)
        break
      case 'balance':
        this.neck=0
        this.check=1
        answer='Fin halvhalt'
        break
      case 'guard':this.guarded=opposite(inside);answer='Bakdelen på plats';break
      case 'corner':this.arc=side;this.push=1;answer='Fin böjning';break
      case 'shift':this.move=side;this.push=1;answer='Framåt och åt sidan';break
      case 'straight':
        this.move=this.arc=this.neck=this.guarded=0
        answer='Rakt fram igen'
        break
      case 'canter':
        this.guarded=opposite(side)
        this.lead=side
        r.target=3
        this.neck*=.7
        answer=side===1?'Vänster galopp':'Höger galopp'
        break
    }
    const late=this.coach || !task.at ? 0:clamp((this.sinceOpen-1.58)*.84,0,3.8)
    const early=task.at?Math.max(0,this.earliest-.42)*1.2:0
    const score=Math.round(clamp(10-this.penalty-late-early,0,10)*10)/10
    const result=this.long?'Ge efter tidigare':this.penalty>0?this.advice:late>.5?'Förbered tidigare':early>.6?'Vänta in markeringen':answer
    // The replay should include the correction, even on the first step.
    r.results.push({name:task.title,result,score,faults:0,at:this.attemptAt??s.elapsed})
    this.attemptAt=undefined
    s.stage++
    if(!this.current) this.done=.001
    r.cue(score>=8.5?answer:result,score>=8.5?'good':'note',1.22)
    r.sounds.push({type:'score'})
    this.open=this.queued=this.long=this.waiting=false
    this.penalty=this.sinceOpen=0
    this.advice=''
  }
  private capture() {
    const {recording,state}=this.ride
    if(this.recordingTick++%4===0 && recording.length<54000) recording.push({...state})
  }
  tick(dt:number) {
    const r=this.ride,s=r.state
    const task=this.current
    this.readAids(dt)
    this.left=task?Math.max(0,task.at-s.progress):0
    if(task && this.left<Math.max(1.18,s.speed*1.03)) this.open=true
    // The rider chooses each aid. At a teaching point, slow the passage
    // of arena time until they can coordinate the two sides, then resume.
    let rate=1
    if(task && this.open && !this.queued && task.at>0) {
      rate=clamp(this.left/(this.coach?.53:.15)/Math.max(.7,s.speed),0,1)
      if(this.left<.022) rate=0
    }
    this.waiting=rate===0
    if(task && this.queued && this.left<.04) this.respond(task)
    s.time+=dt
    if(!this.started) {
      s.flexion=damp(s.flexion,this.wobble,10,dt)
      this.wobble=damp(this.wobble,0,4,dt)
      if(this.attemptAt!==undefined) {
        s.elapsed+=dt
        this.capture()
      }
      return
    }
    s.elapsed+=dt
    const h=dt*rate
    const {entry,exit,side,exercise}=this.plan
    this.push=damp(this.push,0,1.8,h)
    this.check=damp(this.check,0,2.4,h)
    this.wobble=damp(this.wobble,0,3.2,dt)
    const goal=speeds[r.target]*(1-.22*this.check)
    s.speed=approach(s.speed,goal,h*(s.speed>goal?4.1:2.55))
    s.collection=damp(s.collection,.5+.42*this.check,6,h)
    s.flexion=damp(s.flexion,this.neck+this.wobble,7,dt)
    s.lead=this.lead
    if(exercise==='basic') this.neck=damp(this.neck,0,1.55,h)
    const ds=s.speed*h
    const before=s.progress
    s.progress=Math.min(r.course.track.length,s.progress+ds)
    const shift=this.move*(.424+.083*this.push)
    s.lateral=damp(s.lateral,shift*s.speed,6,h)
    const arcAngle=this.arc ? side*clamp((s.progress-entry)/(exit-entry))*Math.PI*.5:s.heading
    s.turnRate=this.arc ? side*s.speed/5.1 : 0
    s.bend=damp(s.bend,this.arc*.72,6,h)
    s.heading=arcAngle
    const forward=Math.sqrt(Math.max(0,s.speed*s.speed-s.lateral*s.lateral))
    const dx=(Math.sin(s.heading)*forward+Math.cos(s.heading)*s.lateral)*h
    const dz=(Math.cos(s.heading)*forward-Math.sin(s.heading)*s.lateral)*h
    s.x+=dx
    s.z+=dz
    s.distance+=Math.hypot(dx,dz)
    if(s.progress!==before) {
      const at=r.course.track.at(s.progress)
      r.deviated=Math.hypot(at.x-s.x,at.z-s.z)
    }
    const old=s.phase
    const gait=gaitAt(s.speed)
    if(s.speed>.015) s.phase=wrap(s.phase+h*cadence(s.speed)/s.size)
    if(gait>0) for(let j=0;j<4;j++) {
      const foot=contact(gait as Gait,j,s.lead)
      if(wrap(old-foot)>wrap(s.phase-foot)) r.sounds.push({type:'step',leg:j})
    }
    this.capture()
    if(this.complete) {
      this.done+=dt
      if(this.done>=1.48 && s.speed===0) r.completed=true
    }
  }
}
