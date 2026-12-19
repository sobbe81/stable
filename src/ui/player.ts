import type { Course, Discipline } from '../sim/course'
import { courses, modes } from '../sim/course'
import { elapsedText, type Ride } from '../sim/ride'
import type { Quality } from '../view/world'

export const pads=[
  {name:'Skogsgrönt',color:'#143e33'},
  {name:'Marinblått',color:'#182c52'},
  {name:'Vinrött',color:'#772633'},
  {name:'Ljung',color:'#94658f'},
  {name:'Pärlgrått',color:'#dbd8cb'},
]
export type BoolOption = 'sound'|'assist'|'line'|'map'|'touch'|'hints'|'evening'
export type Options = Record<BoolOption,boolean> & {
  camera:number
  pad:number
  quality:Quality
  mode:Discipline
  selected:Record<Discipline,number>
}
export type Result={ time:number, faults:number, score:number, date:number }
type Stats={
  records:Record<string,Result>
  distance:number
  sessions:number
  clean:number
  highest:number
}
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
  readonly stats:Stats={records:{},distance:0,sessions:0,clean:0,highest:0}
  storage=true
  constructor(touch:boolean) {
    const opt:Options=this.options={sound:true,assist:true,line:true,map:true,hints:true,evening:false,touch,camera:0,
      pad:0,quality:'auto',mode:'jump',selected:{jump:0,dressage:0,free:0}}
    try {
      const storage=localStorage.getItem(slot)
      if(!storage) return
      const {options,stats}=JSON.parse(storage)
      if(options) {
        for(const k of ['sound','assist','line','map','touch','hints','evening'] as const) {
          if(typeof options[k]==='boolean') opt[k]=options[k]
        }
        if(['high','medium','low','auto'].includes(options.quality)) opt.quality=options.quality
        if(modes.includes(options.mode)) opt.mode=options.mode
        if(validIndex(options.camera,4)) opt.camera=options.camera
        if(validIndex(options.pad,pads.length)) opt.pad=options.pad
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
          const r=stats.records?.[item.id]
          if(r && [r.time,r.faults,r.score,r.date].every(n=>Number.isFinite(n)&&n>=0)) this.stats.records[item.id]=r
        }
      }
    } catch {this.storage=false}
  }
  get course() {
    const {mode,selected}=this.options
    return courses[mode][selected[mode]]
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
    if(course.mode!=='free' && ride.completed) {
      const previous=stats.records[course.id]
      const current:Result={time:ride.time,faults:ride.state.faults,score:ride.score,date:Date.now()}
      record=!previous || better(course,previous,current)
      if(record) stats.records[course.id]=current
    }
    this.save()
    return record
  }
}
