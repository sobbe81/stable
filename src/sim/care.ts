import type { Direction } from './stable'

export type CareMode='before'|'after'
export interface Outfit {
  halter:boolean
  tied:boolean
  guards:number
  cloth:boolean
  saddle:boolean
  belt:boolean
  reins:boolean
  bit:boolean
  crown:boolean
  jaw:boolean
  nose:boolean
}
export const bare:Outfit={halter:false,tied:false,guards:0,cloth:false,saddle:false,belt:false,
  reins:false,bit:false,crown:false,jaw:false,nose:false}
export const ready:Outfit={halter:false,tied:false,guards:15,cloth:true,saddle:true,belt:true,
  reins:true,bit:true,crown:true,jaw:true,nose:true}

type Tool='halter'|'brush'|'rub'|'mane'|'pick'|'boots'|'saddle'|'bridle'|'sponge'|'rinse'
type View='body'|'head'|'leg'|'back'|'neck'
export type Gesture='tap'|'back'|'down'|'wipe'|'lift'|'rinse'|'polish'
export type Point=[number,number,number]
type Target={
  label:string
  at:Point
  gesture:Gesture
  side:Direction
  outfit?:Partial<Outfit>
  foot?:number
  face?:boolean
  view?:View
}
type Job={tool:Tool,title:string,hint:string,targets:Target[],view:View,anyOrder?:boolean}
const target=(label:string,at:Point,outfit?:Partial<Outfit>,options:Partial<Target>={}):Target=>
  ({label,at,outfit,gesture:'tap',side:1,...options})
const face=(label:string,at:Point,outfit?:Partial<Outfit>,options:Partial<Target>={})=>
  target(label,at,outfit,{face:true,view:'head',...options})
const both=(items:Target[])=>items.concat(items.map(t=>({...t,side:-1 as const})))
const hoofNames=['Vänster fram','Höger fram','Vänster bak','Höger bak']
const hooves:Job={tool:'pick',title:'Kratsa hovarna',view:'leg',
  hint:'Stallpersonalen hjälper till att lyfta. Följ fårorna på var sida om strålen mot tån.',
  targets:hoofNames.map((name,i)=>target(name,[.16,.19,i<2?.53:-.65],undefined,
    {foot:i,gesture:'lift',side:i%2?-1:1}))}
const boots=(on:boolean):Job=>({tool:'boots',title:on?'Sätt på benskydd':'Ta av benskydd',view:'leg',
  hint:on?'Kolla utrustningslistan. Här använder vi skydd på alla fyra benen.':'Lossa ett skydd i taget och titta efter skav.',
  targets:hoofNames.map((name,i)=>target(name,[.18,.34,i<2?.49:-.67],
    {guards:on?(2<<i)-1:15^((2<<i)-1)},{foot:i,side:i%2?-1:1}))})
const brush=(rub:boolean):Job=>({tool:rub?'rub':'brush',title:rub?'Rykta pälsen':'Borsta med rotborsten',
  view:'body',anyOrder:true,hint:rub?'Dra långa tag med håren. Gör rent borsten på ryktskrapan efter två tag.':
    'Följ pälsens riktning. Dra borsten från halsen mot svansen och ned över bogen.',
  targets:both([
    target('Hals',[.169,1.51,.59],undefined,{gesture:'back'}),
    target('Bog',[.227,1.145,.416],undefined,{gesture:'down'}),
    target('Sadelplats',[.263,1.277,-.046],undefined,{gesture:'back'}),
    target('Kors',[.239,1.242,-.556],undefined,{gesture:'back'}),
  ])})
const wash:Job={tool:'sponge',title:'Svampa av svetten',view:'back',hint:'Använd en fuktig svamp där hästen är svettig. Ta en ren svamp till huvudet.',
  targets:[
    ...both([target('Torka vid sadelgjorden',[.247,.975,.109],undefined,{gesture:'wipe'})]),
    face('Torka bakom öronen',[.098,1.914,.816],undefined,{gesture:'wipe'}),
    face('Torka över nosryggen',[.054,1.68,1.132],undefined,{gesture:'wipe'}),
  ]}
const before:Job[]=[
  {tool:'halter',title:'Hälsa på hästen',view:'head',hint:'Låt hästen se och höra dig. I spelet hjälper stallpersonalen dig med grimman och grimskaftet.',
    targets:[
      target('Klappa försiktigt på halsen',[.157,1.528,.571],undefined,{gesture:'wipe',view:'neck'}),
      face('Sätt på grimman',[.118,1.767,.885],{halter:true}),
      face('Fäst grimskaftet i grimman',[.025,1.538,.901],{tied:true}),
    ]},
  brush(false),brush(true),
  {tool:'mane',title:'Red ut manen',view:'neck',hint:'Använd en mjuk borste. Red ut små partier i taget utan att dra i hårstråna.',anyOrder:true,
    targets:[.778,.576,.375].map((z,i)=>target(['Nacke','Mitt på manen','Manke'][i],[.09,1.84-i*.154,z],undefined,{gesture:'down'}))},
  hooves,boots(true),
  {tool:'saddle',title:'Sadla',view:'back',hint:'Stå på vänster sida. Se till att schabraket ligger slätt och att sadeln ger plats åt manken.',
    targets:[
      target('Lägg på schabraket',[.105,1.427,-.055],{cloth:true}),
      target('För sadeln bakåt till sadelläget',[.145,1.483,.056],{saddle:true},{gesture:'back'}),
      target('Kontrollera att manken är fri',[.113,1.533,.205]),
      target('Fäst gjorden försiktigt',[.253,1.049,.101],{belt:true}),
    ]},
  {tool:'bridle',title:'Tränsa',view:'head',hint:'Ta hjälp av en ridlärare. Håll i hästen hela tiden. Bind aldrig en häst i tränset.',
    targets:[
      face('Lossa grimskaftet',[.026,1.538,.91],{tied:false}),
      target('Lägg tyglarna över halsen',[.122,1.624,.481],{reins:true},{view:'neck'}),
      face('Ta av grimman',[.109,1.782,.878],{halter:false}),
      face('Erbjud det rena bettet',[.078,1.59,1.078],{bit:true}),
      face('För nackstycket bakom öronen',[.09,1.96,.821],{crown:true}),
      face('Lägg pannluggen fri',[.04,1.91,.983]),
      face('Fäst käkremmen löst',[.117,1.675,.812],{jaw:true}),
      face('Kontrollera plats under nosgrimman',[.075,1.662,1.112],{nose:true}),
    ]},
  {tool:'saddle',title:'Sista kontrollen',view:'body',hint:'Be ridläraren kontrollera utrustningen och sadelgjorden före uppsittning. Vänta in gruppen.',
    targets:[target('Kontrollera sadelgjorden',[.247,.979,.107])]},
]
const after:Job[]=[
  {tool:'bridle',title:'Tränsa av',view:'head',hint:'Stallpersonalen håller hästen. Ta det lugnt över öronen och låt hästen själv släppa bettet.',
    targets:[
      face('Öppna nosgrimman',[.072,1.651,1.098],{nose:false}),
      face('Lossa käkremmen',[.12,1.665,.812],{jaw:false}),
      face('Lyft nackstycket försiktigt',[.079,1.948,.84],{crown:false}),
      face('Låt hästen släppa bettet',[.079,1.59,1.071],{reins:false,bit:false}),
      face('Sätt på grimman',[.115,1.759,.891],{halter:true}),
      face('Fäst grimskaftet i grimman',[.026,1.538,.91],{tied:true}),
    ]},
  {tool:'saddle',title:'Sadla av',view:'back',hint:'Lossa gjorden först och lyft av sadeln lugnt. Häng upp utrustningen.',
    targets:[
      target('Lossa sadelgjorden',[.256,1.021,.096],{belt:false}),
      target('Lyft av sadeln',[.123,1.463,-.12],{saddle:false}),
      target('Ta av schabraket',[.252,1.21,-.076],{cloth:false}),
    ]},
  boots(false),brush(false),hooves,wash,
  {tool:'rinse',title:'Gör rent utrustningen',view:'body',hint:'Skölj bettet och torka av lädret. När hästen är tryggt i sin box hjälper stallpersonalen dig att ta av grimman och hänga upp den.',
    targets:[
      target('Skölj bettet i vattnet',[0,0,0],undefined,{gesture:'rinse'}),
      target('Putsa lädret med svampen',[0,0,0],undefined,{gesture:'polish'}),
      face('Lossa grimskaftet i boxen',[.026,1.538,.91],{tied:false}),
      face('Ta av och häng upp grimman',[.109,1.782,.878],{halter:false}),
    ]},
]
export const routines={before,after}
const barebackJobs:Record<CareMode,Job[]>={
  before:[...before.filter(j=>j.tool!=='saddle'),
    {tool:'bridle',title:'Sista kontrollen',view:'body',
      hint:'Du ska rida barbacka. Känn igenom ryggen och be ridläraren kontrollera tränset före uppsittning.',
      targets:[target('Känn över ryggen',[.12,1.411,-.04],undefined,{gesture:'wipe'}),
        face('Kontrollera tränset',[.084,1.68,1.092])]}],
  after:after.filter(j=>j.tool!=='saddle').map(j=>j===wash?{...j,targets:[
    ...both([target('Torka vid bogen',[.23,1.15,.42],undefined,{gesture:'wipe'})]),...j.targets.slice(2)]}:j),
}
export const careJobs=(mode:CareMode,bareback=false)=>(bareback?barebackJobs:routines)[mode]
export type CareSave={stage:number,marks:number,dust:number}
export const fullHoof=63

/** Active tasks are derived from finished targets. Reloading a saved job can
 * never leave a hoof suspended or a pony tied to the bridle. */
export class Care {
  readonly jobs:Job[]
  stage=0
  marks=0
  dust=0
  lifted=false
  grooves=0
  private gear:Outfit
  private _changed=0
  constructor(readonly mount:number,readonly mode:CareMode,resume?:CareSave,readonly practice?:number,readonly bareback=false) {
    this.gear={...(mode==='before'?bare:ready)}
    if(bareback) this.gear.cloth=this.gear.belt=this.gear.saddle=false
    const all=careJobs(mode,bareback)
    if(practice!==undefined) {
      // The handler sets up the pony exactly as in the full routine.
      // Keep isolated practice separate from saved visits to the stall.
      if(!all[practice]) throw new RangeError('Ogiltigt stallmoment')
      for(const job of all.slice(0,practice)) for(const t of job.targets) Object.assign(this.gear,t.outfit)
      this.jobs=[all[practice]]
      return
    }
    this.jobs=all
    if(resume && validCare(mode,resume,bareback)){
      this.stage=resume.stage
      this.dust=resume.dust
      this.marks=resume.marks
      for(let j=0;j<=this.stage;j++) this.jobs[j].targets.forEach((t,i)=>{
        if(j<this.stage || this.hit(i)) Object.assign(this.gear,t.outfit)
      })
    }
  }
  get revision() {return this._changed}
  get outfit() {return this.gear}
  get complete() {return this.stage>=this.jobs.length}
  get job():Job|undefined {return this.jobs[this.stage]}
  get needsComb() {return this.dust>=2 || this.dust===1 && this.current===-1}
  get clean() {return this.grooves===fullHoof}
  get current() {return this.job?.targets.findIndex((_,i)=>!this.hit(i))??-1}
  get task() {return this.job?.targets[this.current]}
  get view() {return this.task?.view??this.job?.view??'body'}
  get side() {return this.task?.side??this.job?.targets.at(-1)?.side??1}
  get done() {return this.job?.targets.filter((_,i)=>this.hit(i)).length??0}
  get progress() {return Math.min(1,(this.stage+this.done/(this.job?.targets.length||1))/this.jobs.length)}
  save():CareSave {return {stage:this.stage,marks:this.marks,dust:this.dust}}
  hit(i:number) {return !!(this.marks&(1<<i))}
  available(i:number) {
    const t=this.job?.targets[i]
    return !!t && !this.hit(i) && !this.needsComb && !this.lifted &&
      (i===this.current || !!this.job?.anyOrder && t.side===this.side)
  }
  private mark(i:number) {
    const job=this.job!
    Object.assign(this.gear,job.targets[i].outfit)
    this.marks|=1<<i
    if(job.tool==='rub') this.dust++
    if(this.current===-1 && !this.needsComb) this.next()
    this._changed++
  }
  private next() {
    this.marks=this.dust=0
    this.stage++
  }
  cleanBrush() {
    if(!this.dust) return false
    this.dust=0
    if(this.current===-1) this.next()
    this._changed++
    return true
  }
  act(i:number,gesture:Gesture) {
    if(!this.available(i) || gesture!==this.job!.targets[i].gesture) return false
    if(gesture==='lift') {
      this.lifted=true
      this._changed++
    } else this.mark(i)
    return true
  }
  scrape(index:number) {
    if(!this.lifted || !Number.isInteger(index) || index<0 || index>5 || this.grooves&(1<<index)) return false
    this.grooves|=1<<index
    this._changed++
    return true
  }
  lower() {
    if(!this.lifted || !this.clean) return false
    this.lifted=false
    this.grooves=0
    this.mark(this.current)
    return true
  }
}

export function validCare(mode:CareMode,s:CareSave,bareback=false) {
  if(!s || ![s.stage,s.marks,s.dust].every(x=>Number.isSafeInteger(x)&&x>=0)) return false
  const job=careJobs(mode,bareback)[s.stage]
  if(!job || s.dust>(job.tool==='rub'?2:0)) return false
  const full=(1<<job.targets.length)-1
  if(s.marks>full || (s.marks===full && !s.dust)) return false
  return job.anyOrder || (s.marks&(s.marks+1))===0
}
