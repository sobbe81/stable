import {
  Color, DirectionalLight, FogExp2, HemisphereLight, InstancedMesh, Matrix4, Mesh, Points, Scene,
  Vector3, type Group, type PerspectiveCamera, type Texture, type WebGLRenderer,
} from 'three'
import { smooth } from '../sim/math'
import type { Frame } from '../sim/ride'
import type { Trail } from '../sim/trail'
import type { Team } from '../art/team'
import { Grove } from './grove'
import { landmarks } from './landmarks'
import { skyAndWater,terrain,type WoodsTextures } from './terrain'
import { Traces } from './traces'

export class Woodland {
  readonly scene=new Scene()
  private sun=new DirectionalLight()
  private fill=new DirectionalLight()
  private ambient=new HemisphereLight()
  private traces:Traces
  private forest:Grove
  private nature
  private blazes:Group
  private up=new Vector3()
  private right=new Vector3()
  private forward=new Vector3()
  private basis=new Matrix4()
  private level=-1
  private evening?:boolean
  private keep:Texture[]
  constructor(readonly trail:Trail,maps:WoodsTextures,wood:Texture) {
    const {scene,sun}=this
    this.keep=[wood,...Object.values(maps)]
    this.ambient.position.y=30
    this.fill.position.set(6,5,-11)
    sun.castShadow=true
    const cam=sun.shadow.camera
    cam.near=.3
    cam.far=88
    cam.left=cam.bottom=-15
    cam.right=cam.top=15
    cam.updateProjectionMatrix()
    sun.shadow.normalBias=.021
    sun.shadow.bias=-.00022
    sun.shadow.radius=1.48
    scene.add(this.ambient,sun,sun.target,this.fill)
    scene.fog=new FogExp2(0xc9d9d4,.023)
    this.nature=skyAndWater(scene,trail)
    terrain(scene,trail,maps)
    this.blazes=landmarks(scene,trail,wood)
    this.forest=new Grove(scene,trail,maps,this.nature.uniforms.time)
    this.traces=new Traces(scene,false)
  }
  clear() {this.traces.clear()}
  private lighting(evening:boolean,quality:number) {
    if(this.evening===evening && this.level===quality) return
    this.evening=evening
    this.level=quality
    const {sun,fill,ambient,scene}=this
    const {uniforms}=this.nature
    const fog=scene.fog as FogExp2
    const res=quality>0?2048:1024
    if(sun.shadow.mapSize.x!==res) {
      sun.shadow.map?.dispose()
      sun.shadow.map=null
      sun.shadow.mapSize.set(res,res)
    }
    ambient.color.setHex(evening?0xffdece:0xf2f9ff)
    ambient.groundColor.setHex(evening?0xb59a89:0xd9bf9f)
    ambient.intensity=evening?1.12:1.75
    sun.color.setHex(evening?0xffb875:0xffe6bc)
    sun.intensity=evening?3.42:3.61
    fill.color.setHex(evening?0x9ea9e3:0xfff9ea)
    fill.intensity=evening?.7:.67
    uniforms.lightDir.value.set(-.76,evening?.37:1.17,.73).normalize()
    uniforms.dusk.value=Number(evening)
    fog.color.setHex(evening?0xecaa81:0xbfd2d6)
    uniforms.horizon.value.copy(fog.color)
    scene.background=new Color(fog.color)
  }
  place(team:Team,s:Frame) {
    const {up,forward,right}=this
    const {gx,gz,y}=this.trail.slope(s.x,s.z)
    const dx=Math.sin(s.heading),dz=Math.cos(s.heading)
    team.root.position.set(s.x,y,s.z)
    up.set(-gx,1,-gz).normalize()
    forward.set(dx,gx*dx+gz*dz,dz).normalize()
    right.crossVectors(up,forward)
    team.root.quaternion.setFromRotationMatrix(this.basis.makeBasis(right,up,forward))
  }
  update(renderer:WebGLRenderer,s:Frame,team:Team,camera:PerspectiveCamera,quality:number,evening:boolean,guide:boolean) {
    this.lighting(evening,quality)
    const {sun,nature}=this
    const p=team.root.position
    this.blazes.visible=guide
    // Keep the shadow projection local so moving along a long loop never
    // loses detail. A small snap reduces sub-texel noise when at a halt.
    sun.target.position.copy(p).multiplyScalar(32).round().multiplyScalar(1/32)
    sun.position.copy(sun.target.position).addScaledVector(nature.uniforms.lightDir.value,44)
    nature.sky.position.copy(camera.position)
    nature.uniforms.time.value=s.time
    const shore=this.trail.shore(p.x,p.z)
    const vista=this.trail.vista(p.x,p.z)
    const open=Math.max(vista,smooth(32,12,shore))
    const fog=this.scene.fog as FogExp2
    fog.density=[.025,.022,.0195][quality]*(1-.51*open)
    this.forest.update(p,camera.position,quality,open)
    this.traces.update(s,team,camera,this.trail)
    const reflection=Math.max(vista,smooth(20,8,Math.min(shore,this.trail.bank(p.x,p.z))))
    nature.reflection.draw(renderer,this.scene,camera,nature.water,quality,reflection)
  }
  /** Called after the player has been moved out of this scene. The outdoor
   * textures belong to World, the rest belongs to just one route. */
  dispose() {
    this.sun.shadow.dispose()
    this.nature.reflection.dispose()
    this.scene.traverse(o=>{
      if(!(o instanceof Mesh || o instanceof Points)) return
      if(o instanceof InstancedMesh) o.dispose()
      o.geometry.dispose()
      for(const m of Array.isArray(o.material)?o.material:[o.material]) {
        if(m.map && !this.keep.includes(m.map)) m.map.dispose()
        m.dispose()
      }
    })
    this.scene.clear()
  }
}
