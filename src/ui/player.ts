import type { Course, Discipline } from '../sim/course'
import { aidCourse, courses, modes } from '../sim/course'
import { firstVisit, horses, movements, type Visit } from '../sim/stable'
import { Care, validCare, type CareMode, type CareSave } from '../sim/care'
import { elapsedText, type Ride } from '../sim/ride'
import type { Quality } from '../view/world'

export const pads=[
  {name:'Skogsgrönt',color:'#143e33'},
  {name:'Marinblått',color:'#182c52'},
  {name:'Vinrött',color:'#772633'},
  {name:'Ljung',color:'#94658f'},
  {name:'Pärlgrått',color:'#dbd8cb'},
]
export type BoolOption = 'trailAssist'|'bareback'|'reins'|'extraTime'|'sound'|'assist'|'line'|'map'|'touch'|'hints'|'evening'
export type Options = Record<BoolOption,boolean> & {
  camera:number
  mount:number
  visit:Visit
  pad:number
  quality:Quality
  mode:Discipline
  selected:Record<Discipline,number>
}
export type Result={ time:number, faults:number, score:number, date:number }
type Stats={
  records:Record<string,Result>
  outings:Record<string,number>
  distance:number
  sessions:number
  clean:number
  highest:number
  care:Record<string,{count:number,pending?:CareSave}>
}
export const recordKey=(c:Course)=>c.drill?c.id+(c.drill.side===1?'-l':'-r')+(c.drill.coach?'-coach':'-solo'):c.id
const careKey=(id:number,mode:CareMode,bareback:boolean)=>horses[id].id+'-'+mode+(bareback?'-bareback':'')
const slot='lindangen.ridklubb.v1'
export const decimal=(value:number,digits=1)=> value.toFixed(digits).replace('.',',')
export const distance=(meters:number)=>meters<1000 ? Math.round(meters)+' m' : decimal(meters/1000,2)+' km'
export const percent=(score:number)=>decimal(score*10)+' %'
export const bestText=(item:Course,r:Result)=> item.mode==='jump'
  ? `${r.faults} fel · ${elapsedText(r.time)}` : percent(r.score)
function better(course:Course,record:Result,current:Result) {
  if(course.mode==='jump') return current.faults===record.faults ? current.time<record.time : current.faults<record.faults
  return current.score>record.score
}
const validIndex=(v:number,n:number)=>Number.isInteger(v)&&v>=0&&v<n

export class Player {
  readonly options:Options
  readonly stats:Stats={records:{},outings:{},distance:0,sessions:0,clean:0,highest:0,care:{}}
  storage=true
  constructor(touch:boolean) {
    const opt:Options=this.options={trailAssist:true,bareback:false,reins:true,extraTime:false,sound:true,assist:true,line:true,map:true,hints:true,evening:false,touch,camera:0,
      pad:0,quality:'auto',mode:'jump',mount:0,visit:{...firstVisit},selected:{jump:0,dressage:0,free:0,aids:0,trail:0}}
    try {
      const storage=localStorage.getItem(slot)
      if(!storage) return
      const {options,stats}=JSON.parse(storage)
      if(options) {
        for(const k of ['sound','assist','line','map','touch','hints','evening','reins','extraTime','bareback','trailAssist'] as const) {
          if(typeof options[k]==='boolean') opt[k]=options[k]
        }
        if(['high','medium','low','auto'].includes(options.quality)) opt.quality=options.quality
        if(modes.includes(options.mode)) opt.mode=options.mode
        if(validIndex(options.camera,4)) opt.camera=options.camera
        if(validIndex(options.pad,pads.length)) opt.pad=options.pad
        if(validIndex(options.mount,horses.length)) opt.mount=options.mount
        const visit=options.visit
        if(visit?.side===-1) opt.visit.side=-1
        if(visit?.hall==='large') opt.visit.hall='large'
        if(visit?.coach===false) opt.visit.coach=false
        for(const m of modes) {
          const index=options.selected?.[m]
          if(validIndex(index,courses[m].length)) opt.selected[m]=index
        }
      }
      if(stats) {
        for(const k of ['distance','sessions','clean','highest'] as const) {
          if(Number.isFinite(stats[k])&&stats[k]>=0) this.stats[k]=stats[k]
        }
        for(const item of Object.values(courses).flat()) {
          if(item.trail) {
            const count=stats.outings?.[item.id]
            if(Number.isSafeInteger(count) && count>0) this.stats.outings[item.id]=count
            continue
          }
          const ids=item.drill?['-l-coach','-r-coach','-l-solo','-r-solo'].map(k=>item.id+k):[item.id]
          for(const id of ids) {
            const r=stats.records?.[id]
            if(r && [r.time,r.faults,r.score,r.date].every(n=>Number.isFinite(n)&&n>=0)) this.stats.records[id]=r
          }
        }
        for(const [idx] of horses.entries()) for(const mode of ['before','after'] as const) for(const bareback of [false,true]) {
          const id=careKey(idx,mode,bareback)
          const data=stats.care?.[id]
          if(data && Number.isSafeInteger(data.count) && data.count>=0) {
            this.stats.care[id]={count:data.count,pending:validCare(mode,data.pending,bareback)?data.pending:undefined}
          }
        }
      }
    } catch {this.storage=false}
  }
  get course() {
    const {mode,selected,visit}=this.options
    return mode==='aids'?aidCourse(movements[selected.aids],visit):courses[mode][selected[mode]]
  }
  get assist() {return this.options.mode==='trail'?this.options.trailAssist:this.options.assist}
  get horse(){return horses[this.options.mount]}
  careRecord(mode:CareMode,mount=this.options.mount,bareback=this.options.bareback) {
    return this.stats.care[careKey(mount,mode,bareback)]??{count:0}
  }
  groom(mode:CareMode,restart=false) {
    const data=this.careRecord(mode)
    if(restart && data.pending) {
      delete data.pending
      this.save()
    }
    return new Care(this.options.mount,mode,data.pending,undefined,this.options.bareback)
  }
  keepCare(session:Care) {
    if(session.practice!==undefined) return
    const id=careKey(session.mount,session.mode,session.bareback)
    const data=this.stats.care[id]??={count:0}
    if(session.complete) {
      data.count++
      delete data.pending
    } else data.pending=session.save()
    this.save()
  }
  save() {
    try {
      localStorage.setItem(slot, JSON.stringify({options:this.options,stats:this.stats}))
      this.storage=true
    } catch {this.storage=false}
  }
  finish(ride:Ride) {
    const {stats}=this
    const {course}=ride
    if(ride.state.distance<0.05) return false
    stats.distance+=ride.state.distance
    stats.sessions++
    stats.clean+=ride.clean
    stats.highest=Math.max(stats.highest,ride.bestJump)
    let record=false
    if(course.trail) {
      if(ride.completed && ride.state.stage===course.trail.marks.length)
        stats.outings[course.id]=(stats.outings[course.id]??0)+1
    } else if(course.mode!=='free' && ride.completed) {
      const previous=stats.records[recordKey(course)]
      const current:Result={time:ride.time,faults:ride.state.faults,score:ride.score,date:Date.now()}
      record=!previous || better(course,previous,current)
      if(record) stats.records[recordKey(course)]=current
    }
    this.save()
    return record
  }
}
