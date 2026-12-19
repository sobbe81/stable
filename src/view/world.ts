import { Group, PCFShadowMap, Scene, WebGLRenderer } from 'three'
import { Team } from '../art/team'
import type { Course } from '../sim/course'
import type { Frame, Ride } from '../sim/ride'
import { sizes } from '../sim/school'
import { touchScreen } from '../ui/controls'
import { Arena } from './arena'
import { CameraRig } from './camera'
import { Guide } from './guide'
import { Lens } from './lens'
import { decorate, CourseScene } from './scenery'
import { Traces } from './traces'

export type Quality='auto'|'high'|'medium'|'low'
const limit=[910000,1750000,3520000]
const density=[1.06,1.58,2]

export class World {
  readonly camera=new CameraRig()
  readonly guide: Guide
  readonly canvas: HTMLCanvasElement
  private lens?: Lens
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
    decorate(scene)
    return new World(renderer,scene,team,arena)
  }
  use(course:Course,pad:string,view:number,replay=false) {
    this.team.tack.pad.color.set(pad)
    this.scenery.use(course)
    this.traces.clear()
    this.school.visible=!!course.lesson
    if(course.lesson) {
      if(!this.companions.length) this.companions=sizes.map((size,i)=>{
        const team=this.team.companion(i,size)
        const root=new Group()
        root.add(team.root)
        this.school.add(root)
        const traces=new Traces(root,false)
        return {team,root,traces}
      })
      for(const other of this.companions) other.traces.clear()
    }
    this.camera.select(view,!replay && !course.lesson)
    this.resetRate()
    this.resize()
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
    team.root.position.set(frame.x,0,frame.z)
    team.root.rotation.y=frame.heading
    team.update(frame)
    team.root.updateMatrixWorld(true)
    arena.update(frame.x,frame.z)
    camera.update(frame,dt)
    scenery.update(frame,ride.fallen)
    this.traces.update(frame,team,camera.eye)
    if(ride.school) {
      const eye=camera.eye.position
      ride.school.group.forEach((f,i)=>{
        const other=this.companions[i]
        other.root.visible=Math.hypot(f.x-eye.x,f.z-eye.z)>1.11||eye.y>2.65
        other.team.root.position.set(f.x,0,f.z)
        other.team.root.rotation.y=f.heading
        const motion={...f,speed:f.speed/f.size}
        other.team.update(motion)
        other.team.root.updateMatrixWorld(true)
        other.traces.update({...frame,...motion,reset:0},other.team,camera.eye)
      })
    }
    this.guide.update(ride.course,frame,camera.eye,guide)
    if(this.lens) this.lens.draw(scene,camera.eye,camera.focus,camera.blur,arena.evening)
    else this.renderer.render(scene,camera.eye)
  }
}
