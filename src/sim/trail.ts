import type { Course, PlanPoint, Track, TrackPoint } from './course'
import { clamp, hypot, mix, randomSeed, smooth, TAU } from './math'

type Stop = 'birch'|'pine'|'lake'|'bridge'|'meadow'|'lookout'|'home'
type Node = [x:number,z:number,stop?:Stop]
export interface Landmark extends TrackPoint {kind:Stop, name:string}
export interface Tree extends PlanPoint {
  kind:'spruce'|'pine'|'birch'|'stone'
  height:number
  angle:number
  radius:number
}
interface Route {
  name:string
  description:string
  seed:number
  colour:string
  lake:[number,number,number,number]
  nodes:Node[]
}

const names:Record<Stop,string>={
  birch:'Björkdungen', pine:'Tallskogen', lake:'Sjöbryggan',bridge:'Träbron',
  meadow:'Blomsterängen',lookout:'Utsikten',home:'Stallet',
}

// These are fictional loops. Coordinates, distances and elevations are in metres.
// The four points either side of a crossing give the bridge a straight approach.
const routes:Route[]=[
  {
    name:'Skogsstigen',description:'En kort tur bland granar och björkar',seed:25,colour:'#f4b745',
    lake:[-34,51,22,25],
    nodes:[[0,0],[0,14],[5,30,'birch'],[2,49],[-3,68],[-17,80],[-33,81,'lake'],
      [-51,83],[-66,72],[-70,54],[-70,38,'bridge'],[-70,21],[-64,2],
      [-51,-13,'meadow'],[-31,-24],[-12,-27],[-1,-17]],
  },
  {
    name:'Sjöslingan',description:'Över bäcken och längs sjöstranden',seed:168,colour:'#53bbe3',
    lake:[-50,74,40,52],
    nodes:[[0,0],[0,15],[0,33,'bridge'],[0,50],[-4,70,'lake'],[-1,95],
      [-11,116],[-34,136],[-59,146,'pine'],[-87,143],[-105,128],
      [-115,101],[-101,81,'birch'],[-101,59],[-115,36],[-107,9],
      [-87,-6],[-60,-12,'meadow'],[-43,-31],[-21,-38],[-5,-28],[0,-14]],
  },
  {
    name:'Långritten',description:'Upp på höjden och hem över ängen',seed:651,colour:'#ef785c',
    lake:[61,104,50,41],
    nodes:[[0,0],[0,16],[-13,39],[-37,54,'pine'],[-42,85],[-17,102],[5,110,'lake'],
      [4,138],[-8,164],[9,187],[35,197,'lookout'],[61,186],[88,174],[116,179],
      [141,170],[152,150,'birch'],[143,126],[143,104,'bridge'],[143,86],[158,60],
      [147,31],[118,24],[95,44],[69,32,'meadow'],[50,10],[55,-14],
      [42,-38],[16,-44],[0,-24]],
  },
]
const key=(x:number,z:number)=>x*4096+z
const cell=(x:number)=>Math.floor(x/8)
interface Line extends PlanPoint {dx:number,dz:number,inv:number}

export class Trail {
  readonly lake
  readonly bridge
  readonly meadow
  readonly birch
  readonly lookout
  readonly bounds
  readonly signs:{point:TrackPoint,label:string}[]=[]
  readonly trees:Tree[]=[]
  private obstacles=new Map<number,Tree[]>()
  private path=new Map<number,Line[]>()
  private ready=false
  constructor(readonly route:Route,readonly track:Track,readonly marks:Landmark[]) {
    const [x,z,rx,rz]=route.lake
    this.lake={x,z,rx,rz}
    this.bridge=marks.find(m=>m.kind==='bridge')!
    this.meadow=marks.find(m=>m.kind==='meadow')!
    this.birch=marks.find(m=>m.kind==='birch')!
    this.lookout=marks.find(m=>m.kind==='lookout')
    for(const mark of marks) {
      const p=track.at(mark.s-(mark.kind==='bridge'?8.1:mark.kind==='home'?9:1))
      this.signs.push({point:{...p,x:p.x-2.27*Math.cos(p.heading),z:p.z+2.27*Math.sin(p.heading)},label:mark.name})
    }
    const xs=track.points.map(p=>p.x),zs=track.points.map(p=>p.z)
    this.bounds={left:Math.min(...xs),right:Math.max(...xs),bottom:Math.min(...zs),top:Math.max(...zs)}
  }
  /** Lazily index short segments for terrain splatting and vegetation placement. */
  private index() {
    let a=this.track.points[0]
    for(let i=5;i<this.track.points.length+5;i+=5) {
      const b=this.track.points[Math.min(i,this.track.points.length-1)]
      const dx=b.x-a.x,dz=b.z-a.z
      if(dx===0 && dz===0) break
      const segment={x:a.x,z:a.z,dx,dz,inv:1/(dx*dx+dz*dz)}
      for(let x=cell(a.x-9);x<=cell(a.x+9);x++) for(let z=cell(a.z-9);z<=cell(a.z+9);z++) {
        const k=key(x,z),list=this.path.get(k)
        if(list) list.push(segment)
        else this.path.set(k,[segment])
      }
      a=b
    }
  }
  distance(x:number,z:number) {
    if(!this.path.size) this.index()
    let sq=64
    const list=this.path.get(key(cell(x),cell(z)))
    if(list) for(const a of list) {
      const u=x-a.x,v=z-a.z,t=clamp((u*a.dx+v*a.dz)*a.inv)
      sq=Math.min(sq,(u-t*a.dx)**2+(v-t*a.dz)**2)
    }
    return Math.sqrt(sq)
  }
  glade(x:number,z:number) {
    const m=this.meadow
    return smooth(31,15,hypot(x-m.x,z-m.z))
  }
  vista(x:number,z:number) {
    const h=this.lookout
    return h?smooth(34,8,hypot(x-h.x,z-h.z)):0
  }
  shore(x:number,z:number) {
    const l=this.lake
    return (hypot((x-l.x)/l.rx,(z-l.z)/l.rz)-1)*Math.min(l.rx,l.rz)
  }
  stream(x:number) {
    const dx=x-this.bridge.x
    return this.bridge.z+smooth(4,22,Math.abs(dx))*(Math.sin(dx*.16)*3+Math.sin(dx*.29))
  }
  bank(x:number,z:number) {
    const side=Math.sign(this.bridge.x-this.lake.x)
    const end=Math.max(0,side*(this.lake.x-x))
    return hypot(end,z-this.stream(x))-2.3
  }
  deck(x:number,z:number) {
    return Math.abs(x-this.bridge.x)<1.76 && Math.abs(z-this.bridge.z)<5.4
  }
  /** Shared by the mesh, horse, camera, contact shadows and collisions. */
  ground(x:number,z:number) {
    const dx=Math.abs(x-this.bridge.x), dz=Math.abs(z-this.bridge.z)
    const bank=this.bank(x,z),shore=this.shore(x,z)
    const d=Math.min(shore,bank)
    const h=this.lookout
    const hill=h?8.2*smooth(74,8,hypot(x-h.x,z-h.z)):0
    const undulation=.89*Math.cos(x*.072-z*.026)+.87*Math.sin(z*.068)
      +.44*Math.sin(x*.116+z*.088)+.13*Math.cos(x*.21-z*.19)
    const level=1.6+(hill+undulation*(1-.66*smooth(0,3,hill)))*smooth(9,34,hypot(x,z))
    // Ease low-lying meadows into dry ground. Only a lake or stream bank
    // should cut below the common water plane.
    const dry=level<.68?.22+.46*Math.exp((level-.68)/.46):level
    const grass=mix(.14,dry,smooth(-1,22,shore))
    const approach=mix(.56,grass,smooth(0,1,Math.max((dx-2.2)/14,(dz-6)/26)))
    return mix(-.95,approach,smooth(-2.2,1.3,d))
  }
  height(x:number,z:number) {
    return this.deck(x,z)?.6:this.ground(x,z)
  }
  slope(x:number,z:number) {
    const y=this.height(x,z)
    return {y,gx:(this.height(x+.55,z)-this.height(x-.55,z))/1.1,
      gz:(this.height(x,z+.55)-this.height(x,z-.55))/1.1}
  }
  yard(x:number,z:number) {return x>3 && x<18 && z>-12 && z<9}
  /** The deterministic layout makes collisions and replays match at every graphics setting. */
  populate() {
    if(this.ready) return
    this.ready=true
    const {left,right,top,bottom}=this.bounds
    const rng=randomSeed(this.route.seed)
    const add=(tree:Tree)=>{
      this.trees.push(tree)
      const k=key(cell(tree.x),cell(tree.z))
      const list=this.obstacles.get(k)
      if(list) list.push(tree)
      else this.obstacles.set(k,[tree])
    }
    for(let i=left-78;i<right+78;i+=3.15) for(let j=bottom-78;j<top+78;j+=3.15) {
      const x=i+.22+rng()*2.75,z=j+.22+rng()*2.75
      const edge=Math.min(this.bank(x,z),this.shore(x,z))
      if(edge<.9 || this.yard(x,z) || hypot(x,z)<6 || this.distance(x,z)<2.95) continue
      const angle=rng()*TAU
      const dz=this.lookout?this.lookout.z-z:0
      const valley=this.lookout?smooth(-5,12,dz)*smooth(103,64,dz)
        *smooth(47,32,Math.abs(x-this.lookout.x-.56*dz)):0
      const clearing=Math.max(this.glade(x,z),smooth(7,1,edge),this.vista(x,z),valley)
      if(rng()<.105) {
        const radius=.34+rng()**2*1.14
        if(this.distance(x,z)>radius+2.25 && clearing<.85)
          add({kind:'stone',x,z,radius,height:radius*(.54+rng()*.56),angle})
        continue
      }
      if(rng()<.13+.87*clearing) continue
      const birches=smooth(39,12,hypot(x-this.birch.x,z-this.birch.z))
      const kind=rng()<.12+.62*birches?'birch':rng()<.28+.17*Math.sin(x*.09+z*.12)?'pine':'spruce'
      const height=(kind==='spruce'?7.5:kind==='birch'?9:14)+rng()*8
      const size=rng()<.15?.28+rng()*.35:1
      const radius=height*(kind==='birch'?.011:.014)*size
      add({kind,x,z,radius,height:height*size,angle})
    }
  }
  /** Darken the forest floor close to boles and rocks, even on phones where
   * only the closest trees cast a detailed moving shadow. */
  shade(x:number,z:number) {
    let light=1
    for(let i=cell(x-3);i<=cell(x+3);i++) for(let j=cell(z-3);j<=cell(z+3);j++) {
      const list=this.obstacles.get(key(i,j))
      if(list) for(const tree of list) {
        const d=(tree.x-x)**2+(tree.z-z)**2
        if(d>10) continue
        const reach=tree.radius+(tree.kind==='stone'?1.1:tree.kind==='spruce'?2.42:1.75)
        light-=.48*smooth(reach,tree.radius*.56,Math.sqrt(d))
      }
    }
    return Math.max(.39,light)
  }
  blocked(x:number,z:number) {
    if(this.yard(x,z)) return 'Stallplanen'
    for(const {point:p} of this.signs) if((p.x-x)**2+(p.z-z)**2<.87**2) return 'Vägskylten'
    const dx=Math.abs(x-this.bridge.x),dz=Math.abs(z-this.bridge.z)
    if(dz<5.68 && dx<2.1) return dx>1.18?'Broräcket':''
    if(Math.min(this.bank(x,z),this.shore(x,z))<1.12) return 'Vattenbrynet'
    if(this.distance(x,z)>=8 && this.track.nearest(x,z,0,this.track.length).distance>26) return 'Skogens utkant'
    for(let i=cell(x-2);i<=cell(x+2);i++) for(let j=cell(z-2);j<=cell(z+2);j++) {
      const list=this.obstacles.get(key(i,j))
      if(list) for(const t of list) if((t.x-x)**2+(t.z-z)**2<(t.radius+.48)**2)
        return t.kind==='stone'?'En sten':'Ett träd'
    }
    return ''
  }
}

export function forestRoutes(TrackClass:typeof Track):Course[] {
  return routes.map((route,i)=>{
    const points=route.nodes,n=points.length
    const track=new TrackClass(0,0)
    const marks:Landmark[]=[]
    for(let j=0;j<n;j++) {
      const [ax,az]=points[(j+n-1)%n],[bx,bz]=points[j],[cx,cz,stop]=points[(j+1)%n]
      const [dx,dz]=points[(j+2)%n]
      track.curve(bx+(cx-ax)/6,bz+(cz-az)/6,cx-(dx-bx)/6,cz-(dz-bz)/6,cx,cz)
      const kind=stop??(j===n-1?'home':undefined)
      if(kind) marks.push({...track.last,kind,name:names[kind]})
    }
    const trail=new Trail(route,track,marks)
    return {mode:'trail',id:'trail-'+i,name:route.name,track,trail,
      detail:`${Math.round(track.length)} m · ${marks.length} platser`,figures:[],fences:[]}
  })
}
