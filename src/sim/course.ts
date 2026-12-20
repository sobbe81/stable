import { forestRoutes, type Trail } from './trail'
import { clamp, hypot, mix } from './math'
import type { Gait } from './motion'
import { exerciseInfo, firstVisit, halls, movements, type Direction, type Exercise, type Hall, type Visit } from './stable'

export type Discipline = 'jump' | 'dressage' | 'aids' | 'free' | 'trail'
export const modeName: Record<Discipline,string> = {jump:'Hoppning',dressage:'Dressyr',aids:'Ridhjälper',trail:'Uteritt',free:'Fri ridning'}
export const modes = Object.keys(modeName) as Discipline[]
export const letters = [
  ['A',0,20],['K',-10,14],['E',-10,0],['H',-10,-14],['C',0,-20],['M',10,-14],['B',10,0],['F',10,14],
] as const
export const longLetters = [
  ['A',0,30],['K',-10,24],['V',-10,12],['E',-10,0],['S',-10,-12],['H',-10,-24],
  ['C',0,-30],['M',10,-24],['R',10,-12],['B',10,0],['P',10,12],['F',10,24],
] as const
export const markers=(hall:Hall='club')=>hall==='large'?longLetters:letters

export interface PlanPoint {
  x: number
  z: number
}
export interface TrackPoint extends PlanPoint {
  s: number
  heading: number
}
export interface Fence extends TrackPoint {
  height: number
  width: number
  oxer: boolean
  number: number
}
export interface Figure {
  name: string
  letter: string
  gait: Gait
  from: number
  to: number
  seconds: number
  lead?: Direction
}

/** Distances are in metres. In the 3D space +Z is towards A, +X towards B.
 * Positions on the route are measured by arc length, including on circles. */
export class Track {
  readonly points: TrackPoint[]
  constructor(x:number, z:number, heading=0) {
    this.points=[{x,z,heading,s:0}]
  }
  get last() {return this.points[this.points.length-1]}
  get length() {return this.last.s}

  private add(x: number,z: number, heading: number) {
    const last=this.last
    const dist=hypot(last.x-x,last.z-z)
    if(dist>1e-5) this.points.push({x,z,s:last.s+dist,heading})
  }
  line(x: number,z: number) {
    const start=this.last
    const n=Math.ceil(hypot(start.x-x,start.z-z)/0.28)
    const heading=Math.atan2(x-start.x,z-start.z)
    for (let i=1;i<=n;i++) this.add(mix(start.x,x,i/n),mix(start.z,z,i/n),heading)
    return this
  }
  arc(radius:number, angle: number) {
    const start=this.last
    const sign=Math.sign(angle)
    const h=start.heading
    const u=start.x+sign*radius*Math.cos(h)
    const w=start.z-sign*radius*Math.sin(h)
    const n=Math.ceil(Math.abs(radius*angle)/0.2)
    for (let i=1;i<=n;i++) {
      const t=h+angle*i/n
      this.add(u-sign*radius*Math.cos(t), w+sign*radius*Math.sin(t),t)
    }
    return this
  }
  curve(x1:number,z1:number,x2:number,z2:number,x:number,z:number) {
    const start=this.last
    const n=Math.ceil((hypot(start.x-x1,start.z-z1)+hypot(x1-x2,z1-z2)+hypot(x2-x,z2-z))/0.21)
    for(let i=1;i<=n;i++) {
      const t=i/n, a=1-t
      const u=a**3*start.x + 3*a*a*t*x1 + 3*a*t*t*x2 + t**3*x
      const w=a**3*start.z + 3*a*a*t*z1 + 3*a*t*t*z2 + t**3*z
      const dx=a*a*(x1-start.x)+2*a*t*(x2-x1)+t*t*(x-x2)
      const dz=a*a*(z1-start.z)+2*a*t*(z2-z1)+t*t*(z-z2)
      this.add(u,w,Math.atan2(dx,dz))
    }
    return this
  }
  private index(s: number) {
    let a=0, b=this.points.length-1
    while (b>a+1) {
      const k=(a+b)>>1
      if (this.points[k].s<=s) a=k
      else b=k
    }
    return a
  }
  at(s:number): TrackPoint {
    const i=this.index(s)
    const a=this.points[i], b=this.points[i+1]
    if(!b) return a
    const t=clamp((s-a.s)/(b.s-a.s))
    return {x:mix(a.x,b.x,t),z:mix(a.z,b.z,t),heading: b.heading,s:mix(a.s,b.s,t)}
  }
  /** Search the route locally so crossing X never skips to a later figure. */
  nearest(x:number,z:number,from:number,to:number) {
    let best=Infinity, s=from
    for (let i=this.index(from);i<this.points.length-1;i++) {
      const a=this.points[i], b=this.points[i+1]
      if(a.s>=to) break
      const dx=b.x-a.x, dz=b.z-a.z
      const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz))
      const sq=(a.x+t*dx-x)**2+(a.z+t*dz-z)**2
      if(sq<best) {
        best=sq
        s=mix(a.s,b.s,t)
      }
    }
    return {s:clamp(s,from,to), distance:Math.sqrt(best)}
  }
}

export interface Course {
  id: string
  mode: Discipline
  name: string
  detail: string
  track: Track
  fences: Fence[]
  figures: Figure[]
  trail?: Trail
  lesson?: boolean
  hall?: Hall
  drill?: Visit & {exercise:Exercise, entry:number, exit:number}
}

function jumpCourse(level:number):Course {
  const x = [5.15,5.9,6.45][level]
  const height = [0.6,0.8,1][level]
  const track = new Track(x,-16.8)
  const fences: Fence[]=[]
  function jump(oxer=false) {
    fences.push({...track.last, number:fences.length+1, height, width:3.6,oxer})
  }
  track.line(x,-5.7)
  jump()
  track.line(x,5.7)
  jump(level>0)
  track.line(x,11.1)
  if (level===2) {
    track.arc(4.7,-Math.PI)
    track.curve(-2.95,9.24,-1.89,7,-1.35,5)
    jump()
    track.line(1.35,-5)
    jump()
    track.curve(1.89,-7,2.95,-9.24,2.95,-11.1)
    track.arc(4.7,Math.PI).line(-x,-5.7)
    jump(true)
    track.line(-x,5.7)
    jump()
    track.line(-x,15.2)
  } else {
    track.arc(x,-Math.PI).line(-x,5.7)
    jump()
    track.line(-x,-5.7)
    jump()
    if (level===0) track.line(-x,-15.6)
    else {
      track.line(-x,-11.1).arc((x+3.9)/2,-Math.PI)
      track.curve(3.9,-7.2,1.82,-3.75,0,0)
      jump(true)
      track.line(-4.37,9)
    }
  }
  return {
    id:'jump-'+level,mode:'jump',name:['Ridskolan','Klubbbanan','Mästarbanan'][level],
    detail:`${height*100} cm · ${fences.length} hinder`,track,fences,figures:[],
  }
}

function dressageCourse(level:number):Course {
  const track=new Track(0,17.1,Math.PI)
  const figures: Figure[]=[]
  function mark(gait:Gait,letter:string,name:string,seconds=0) {
    figures.push({name,letter,gait,from:figures.at(-1)?.to ?? 0,to:track.length,seconds,
      lead:gait===3?(level===2?1:-1):undefined})
  }
  const q=Math.PI/2
  track.line(0,0)
  mark(level===0?1:2,'A–X','Rid på medellinjen')
  mark(0,'X','Gör halt och stå stilla',3)
  track.line(0,-14.5).arc(5,-q).arc(4.5,-q).line(9.5,-14)
  mark(level===0?2:1,'X–C–M','Följ spåret åt höger')
  if (level===2) {
    track.curve(9.5,-11.2,7.15,-9.44,5.4,-7.15).line(-5.4,7.15)
    track.curve(-7.15,9.44,-9.5,11.2,-9.5,14)
    mark(2,'M–X–K','Vänd snett igenom')
    track.line(-9.5,15).arc(4.5,q).line(5,19.5).arc(4.5,q).line(9.5,14)
    mark(1,'K–A–F','Runda kortsidan')
    track.line(9.5,0)
    mark(3,'F–B','Fatta vänster galopp')
    track.arc(9.5,Math.PI*2)
    mark(3,'B–E–B','Rid en stor volt till vänster')
    track.line(9.5,-14)
    mark(2,'B–M','Bryt av till trav')
    track.line(9.5,-15).arc(4.5,q).line(-5,-19.5).arc(4.5,q).line(-9.5,-14)
    mark(1,'M–C–H','Skritta genom hörnen')
    track.line(-9.5,0)
    mark(2,'H–E','Trava på långsidan')
    track.arc(4.75,Math.PI)
  } else {
    track.line(9.5,0)
    mark(level===0?1:2,'M–B','Följ långsidan')
    if (level===1) {
      track.arc(9.5,-Math.PI*2)
      mark(2,'B–E–B','Rid en stor volt till höger')
      track.line(9.5,14)
      mark(3,'B–F','Fatta höger galopp')
    } else {
      track.line(9.5,14)
      mark(2,'B–F','Kom fram i trav')
    }
    track.line(9.5,15).arc(4.5,-q).line(-5,19.5).arc(4.5,-q).line(-9.5,14)
    mark(level===0?1:2,'F–A–K','Runda kortsidan')
    track.line(-9.5,0)
    mark(level===0?2:3,'K–E',level===0?'Trava på långsidan':'Fatta höger galopp')
    track.arc(4.75,-Math.PI)
  }
  mark(level===0?1:2,'E–X','Rid en halv volt till X')
  mark(0,'X','Avsluta med halt',3)
  return {id:'dressage-'+level,mode:'dressage',name:['Ridvägar','Voltprogrammet','Diagonalen'][level],
    detail:`${figures.length} moment · ${level===0?'Skritt och trav':'Alla gångarter'}`,track,figures,fences:[]}
}

// Short introductory line based on the club's junior lessons. The two
// forward fences prepare a straight approach to the return fence.
function ponyJump():Course {
  const x=5.1
  const track=new Track(x,-15.65)
  const fences:Fence[]=[]
  for(const z of [-5,5.6,0]) {
    if(z===0) track.line(x,10.6).arc(x,-Math.PI)
    track.line(z===0?-x:x,z)
    fences.push({...track.last,number:fences.length+1,height:.4,width:3.47,oxer:false})
  }
  track.line(-x,-14)
  return {id:'jump-osterang',mode:'jump',name:'Ponnyhoppning',hall:'small',
    detail:'Österäng · 40 cm · 3 hinder',track,fences,figures:[]}
}
function longTest():Course {
  const track=new Track(0,26,Math.PI)
  const figures:Figure[]=[]
  const q=Math.PI/2
  function mark(gait:Gait,letter:string,name:string) {
    figures.push({name,letter,gait,from:figures.at(-1)?.to??0,to:track.length,seconds:gait?0:3,lead:gait===3?1:undefined})
  }
  track.line(0,0)
  mark(2,'A–X','Trava på medellinjen')
  mark(0,'X','Stå stilla och hälsa')
  track.line(0,-23.25).arc(5,-q).arc(4.5,-q)
  mark(2,'X–C–M','Vänd till höger vid C')
  track.line(9.5,-12)
  mark(1,'M–R','Fri skritt till R')
  track.curve(9.5,-9.6,6.52,-8.07,5.32,-6.58).line(-5.32,6.58).curve(-6.52,8.07,-9.5,9.6,-9.5,12)
  mark(2,'R–X–V','Byt varv på diagonalen')
  track.line(-9.5,24)
  mark(2,'V–K','Behåll takten i trav')
  track.arc(4.5,q).line(5,28.5).arc(4.5,q)
  mark(1,'K–A–F','Runda hörnen i skritt')
  track.line(9.5,12)
  mark(2,'F–P','Förbered galopp i trav')
  track.line(9.5,-12)
  mark(3,'P–B–R','Fatta vänster galopp')
  track.line(9.5,-24)
  mark(2,'R–M','Bryt av till trav vid R')
  track.arc(4.5,q).line(-5,-28.5).arc(4.5,q)
  mark(2,'M–C–H','Håll samma takt genom hörnen')
  track.line(-9.5,-12)
  mark(1,'H–S','Skritta till S')
  track.line(-9.5,0).arc(4.75,Math.PI)
  mark(2,'S–E–X','Trava och gör en halv volt')
  mark(0,'X','Avsluta med halt')
  return {id:'dressage-osterang',mode:'dressage',hall:'large',name:'Långa banan',
    detail:'Österäng · '+figures.length+' moment',track,figures,fences:[]}
}

function freeCourse(level:number):Course {
  if(level===2) {
    // Low school rails inside the track leave room for the rest of the lesson.
    const rails = [[0,-6.2,-0.32,0.3],[4.72,2.1,0,0.4],[-4.72,2.1,Math.PI,0.5]]
    return {
      id:'free-2',mode:'free',name:'Grupplektion',detail:'Österäng · Tre låga hinder',lesson:true,hall:'small',
      track:new Track(8.75,-12.3),figures:[],
      fences:rails.map(([x,z,heading,height],i)=>({x,z,heading,height,s:0,width:3.5,number:i+1,oxer:false})),
    }
  }
  const practice = level===1
  const heights=[0.45,0.65,0.8,0.6]
  return {
    id:'free-'+level, mode:'free',name:practice?'Hinderträning':'Öppen bana',
    detail:practice?'Fyra hinder · Valfri ordning':'Utan hinder · Ingen tidtagning',
    track:new Track(5.15,-14.8),figures:[],
    fences:practice ? [[5.15,-5.7],[5.15,5.7],[-5.15,5.7],[-5.15,-5.7]].map(([x,z],i)=>({
      x,z,heading:i<2 ? 0 : Math.PI,s:0,number:i+1,height:heights[i],width:3.6,oxer:false,
    })) : [],
  }
}
export function aidCourse(exercise:Exercise,visit:Visit=firstVisit):Course {
  const {side,hall}=visit
  const {width,length}=halls[hall]
  const end=length/2-1.6
  const [name,detail]=exerciseInfo[exercise]
  let track:Track,entry=0,exit=0
  if(exercise==='corner') {
    const radius=5.1
    const x=-side*(width/2-1.65)
    track=new Track(x,0).line(x,end-radius)
    entry=track.length
    track.arc(radius,side*Math.PI/2)
    exit=track.length
    track.line(side*4.8,end)
  } else if(exercise==='yield') {
    const start=hall==='small'?-15:-21
    track=new Track(0,start).line(0,-6)
    entry=track.length
    track.line(6.6*side,7.2)
    exit=track.length
    track.line(6.6*side,end-1.8)
  } else {
    const x=exercise==='canter'?-side*(width/2-2.2):0
    track=new Track(x,-end+1.4).line(x,end-1)
  }
  return {mode:'aids',id:'aids-'+exercise,name,detail,hall,track,figures:[],fences:[],
    drill:{...visit,exercise,entry,exit}}
}
export const courses: Record<Discipline,Course[]> = {
  jump:[...[0,1,2].map(jumpCourse),ponyJump()],
  dressage:[...[0,1,2].map(dressageCourse),longTest()],
  aids:movements.map(x=>aidCourse(x)),
  trail:forestRoutes(Track),
  free:[...[0,1,2].map(freeCourse),...(['small','large'] as const).map(hall=>({
    id:'free-'+hall,mode:'free' as const,hall,name:halls[hall].name,
    detail:'Österäng · '+halls[hall].width+' × '+halls[hall].length+' m',
    track:new Track(0,4-halls[hall].length/2),figures:[],fences:[],
  }))],
}
