import { Group, PCFShadowMap, Scene, WebGLRenderer } from 'three'
import { Team } from '../art/team'
import type { Course } from '../sim/course'
import type { Frame, Ride } from '../sim/ride'
import { classmates } from '../sim/school'
import { touchScreen } from '../ui/controls'
import { Arena } from './arena'
import { CameraRig } from './camera'
import { Guide } from './guide'
import { Lens } from './lens'
import { decorate, CourseScene } from './scenery'
import type { Care } from '../sim/care'
import { halls, horses, type Hall } from '../sim/stable'
import { Stall, type Framing } from './stall'
import { Traces } from './traces'
import { Woodland } from './woodland'
import { woodlandTextures, type WoodsTextures } from './terrain'

export type Quality='auto'|'high'|'medium'|'low'
const limit=[910000,1750000,3520000]
const density=[1.06,1.58,2]

export class World {
  readonly camera=new CameraRig()
  readonly guide: Guide
  readonly canvas: HTMLCanvasElement
  private lens?: Lens
  private stall?:Stall
  private woods?:Woodland
  private maps?:WoodsTextures
  private halls=new Map<Hall,Group>()
  private traces: Traces
  private scenery: CourseScene
  private school=new Group()
  private companions:{team:Team,traces:Traces,root:Group}[]=[]
  private quality: Quality='auto'
  private level=-1
  private slowFrames=0
  private frames=0
  private seconds=0
  private mobile=touchScreen()
  private constructor(
    private renderer:WebGLRenderer, private scene:Scene, private team:Team, private arena:Arena,
  ) {
    this.canvas=this.renderer.domElement
    this.canvas.id='world'
    this.canvas.setAttribute('aria-label','Ridhuset på Lindängen')
    this.scenery=new CourseScene(scene)
    this.guide=new Guide(scene)
    this.traces=new Traces(scene)
    scene.add(this.school)
  }
  static async create() {
    const renderer=new WebGLRenderer({antialias:false,powerPreference:'high-performance'})
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=PCFShadowMap
    const scene=new Scene()
    const [team,arena]=await Promise.all([Team.create(),Arena.create(scene,1)])
    scene.add(team.root)
    return new World(renderer,scene,team,arena)
  }
  async prepare(course:Course) {
    const trail=course.trail
    if(!trail || this.woods?.trail===trail) return
    this.maps??=await woodlandTextures()
    this.team.root.removeFromParent()
    this.woods?.dispose()
    this.woods=new Woodland(trail,this.maps,this.arena.wood)
  }
  use(course:Course,pad:string,view:number,replay=false,mount=0,reins=false,bareback=false) {
    this.stall?.leave()
    this.team.mount(mount)
    this.team.ride(bareback)
    this.team.tack.pad.color.set(pad)
    this.camera.trail=course.trail
    this.camera.bareback=bareback
    this.camera.controls=replay?'simple':course.drill?'lesson':reins?'live':'simple'
    this.camera.select(view,!replay && !course.lesson)
    this.resetRate()
    this.resize()
    if(course.trail) {
      this.woods!.scene.add(this.team.root)
      this.woods!.clear()
      this.guide.marker.alpha=0
      this.canvas.setAttribute('aria-label',course.name+' med '+horses[mount].name)
      return
    }
    this.scene.add(this.team.root)
    const hall=course.hall??'club'
    if(!this.halls.has(hall)) {
      const group=new Group()
      decorate(group,hall)
      this.halls.set(hall,group)
      this.scene.add(group)
    }
    for(const [id,g] of this.halls) g.visible=id===hall
    this.arena.hall(hall)
    this.camera.hall=hall
    this.canvas.setAttribute('aria-label',halls[hall].name+' med '+horses[mount].name)
    this.scenery.use(course)
    this.traces.clear()
    this.school.visible=!!course.lesson
    if(course.lesson) {
      const others=classmates(mount)
      if(!this.companions.length) this.companions=others.map((_,i)=>{
        const team=this.team.companion(i)
        const root=new Group()
        root.add(team.root)
        this.school.add(root)
        const traces=new Traces(root,false)
        return {team,root,traces}
      })
      this.companions.forEach((v,i)=>{
        v.team.mount(others[i])
        v.traces.clear()
      })
    }
  }
  stable(care:Care,pad:string) {
    this.stall??=new Stall(this.team,this.arena.wood,this.arena.skyMap)
    this.stall.enter(care,pad)
    this.canvas.setAttribute('aria-label','I stallet med '+horses[care.mount].name)
    this.resetRate()
    this.resize()
  }
  groom(care:Care,dt:number,space:Framing) {
    this.adapt(dt)
    const stall=this.stall!
    stall.update(care,dt,space)
    if(this.lens) this.lens.draw(stall.scene,stall.eye,stall.focus,.83,true)
    else this.renderer.render(stall.scene,stall.eye)
    return stall
  }
  lighting(evening:boolean) {
    this.arena.setEvening(evening)
    this.traces.evening(evening)
  }
  graphics(choice:Quality) {
    if(this.quality===choice && this.level>=0) return
    this.quality=choice
    this.setLevel(choice==='auto'?(this.mobile?1:2):choice==='high'?2:choice==='medium'?1:0)
  }
  private setLevel(level:number) {
    if(this.level===level) return
    this.level=level
    this.lens?.dispose()
    this.lens=level>0?new Lens(this.renderer,level):undefined
    const shadow=this.arena.sun.shadow
    const size=level>0?2048:1024
    if(shadow.mapSize.width!==size) {
      shadow.mapSize.set(size,size)
      shadow.map?.dispose()
      shadow.map=null
      shadow.needsUpdate=true
    }
    this.resetRate()
    this.resize()
  }
  private resetRate() {this.seconds=this.frames=this.slowFrames=0}
  resize() {
    const w=innerWidth||1,h=innerHeight||1
    this.camera.resize(w,h)
    if(this.level<0) return
    const dpr=Math.min(density[this.level],devicePixelRatio,Math.sqrt(limit[this.level]/(w*h)))
    const width=Math.max(1,Math.round(w*dpr)), height=Math.max(1,Math.round(h*dpr))
    if(this.canvas.width!==width||this.canvas.height!==height) {
      this.renderer.setSize(width,height,false)
    }
    // A replacement post-processing target starts at 1×1 even when the
    // canvas resolution stays the same across quality levels.
    this.lens?.resize(width,height)
  }
  private adapt(dt:number) {
    if(this.quality!=='auto' || this.level<1 || dt<=0 || dt>=0.21) return
    this.seconds+=dt
    this.frames++
    if(this.seconds>=1.5) {
      const rate=this.frames/this.seconds
      this.slowFrames=rate<(this.level===2?43:29) ? this.slowFrames+1 : 0
      if(this.slowFrames>=2) this.setLevel(this.level-1)
      this.seconds=this.frames=0
    }
  }
  render(ride:Ride,frame:Frame,dt:number,guide:boolean) {
    const {team,arena,camera,scenery,scene}=this
    this.adapt(dt)
    team.rider.saddleView(camera.mode===3)
    if(ride.course.trail) this.woods!.place(team,frame)
    else {
      team.root.position.set(frame.x,0,frame.z)
      team.root.rotation.set(0,frame.heading,0)
    }
    team.update(frame)
    team.root.updateMatrixWorld(true)
    camera.update(frame,dt)
    if(ride.course.trail) {
      const woods=this.woods!
      woods.update(this.renderer,frame,team,camera.eye,this.level,arena.evening,guide)
      if(this.lens) this.lens.draw(woods.scene,camera.eye,camera.focus,camera.blur,true)
      else this.renderer.render(woods.scene,camera.eye)
      return
    }
    arena.update(frame.x,frame.z)
    scenery.update(frame,ride.fallen)
    this.traces.update(frame,team,camera.eye)
    if(ride.school) {
      const eye=camera.eye.position
      ride.school.group.forEach((f,i)=>{
        const other=this.companions[i]
        other.root.visible=Math.hypot(f.x-eye.x,f.z-eye.z)>1.11||eye.y>2.65
        other.team.root.position.set(f.x,0,f.z)
        other.team.root.rotation.y=f.heading
        const motion=f
        other.team.update(motion)
        other.team.root.updateMatrixWorld(true)
        other.traces.update({...frame,...motion,reset:0},other.team,camera.eye)
      })
    }
    this.guide.update(ride.course,frame,camera.eye,guide,ride.training?.current?.at)
    if(this.lens) this.lens.draw(scene,camera.eye,camera.focus,camera.blur,arena.evening,arena.scale)
    else this.renderer.render(scene,camera.eye)
  }
}
