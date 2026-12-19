import {
  Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Scene,
  type PerspectiveCamera,
} from 'three'
import { v } from '../art/rig'
import type { Course } from '../sim/course'
import { clamp, smooth } from '../sim/math'
import type { Frame } from '../sim/ride'
import { painted } from './arena'

// Discrete markings leave the footing and the judge's letters readable.
function arrows() {
  const arrow=painted(128,96,ctx=>{
    ctx.strokeStyle='#fffbde'
    ctx.lineWidth=13
    ctx.lineJoin='round'
    ctx.lineCap='round'
    ctx.shadowColor='#432705'
    ctx.shadowBlur=6
    ctx.beginPath()
    ctx.moveTo(14,32)
    ctx.lineTo(64,62)
    ctx.lineTo(114,32)
    ctx.stroke()
  })
  const mesh=new InstancedMesh(new PlaneGeometry(0.57,0.42),new MeshBasicMaterial({
    transparent:true,depthWrite:false,opacity:0.71,map:arrow
  }),15)
  mesh.frustumCulled=false
  return mesh
}
function halt() {
  const ring=painted(256,256,ctx=>{
    ctx.strokeStyle='#fff3c4'
    ctx.lineWidth=4
    ctx.beginPath()
    ctx.arc(128,128,116,0,Math.PI*2)
    ctx.stroke()
    ctx.fillStyle='#ffdf9626'
    ctx.fill()
    ctx.font='bold 92px Georgia'
    ctx.fillStyle='#fff8e3'
    ctx.textAlign='center'
    ctx.fillText('X',128,160)
  })
  const mesh=new Mesh(new PlaneGeometry(3.21,3.21),new MeshBasicMaterial({
    transparent:true,map:ring,depthWrite:false,opacity:0.84,
  }))
  mesh.rotation.x=-Math.PI/2
  return mesh
}
export class Guide {
  private root=new Group()
  private path=arrows()
  private stop=halt()
  private tmp=new Object3D()
  private screen=v()
  readonly marker={x:0,y:0,text:'',alpha:0}
  constructor(scene:Scene) {
    this.root.add(this.path,this.stop)
    scene.add(this.root)
  }
  update(course:Course,s:Frame,eye:PerspectiveCamera,show:boolean,aid?:number) {
    const {path,stop,marker,tmp,screen}=this
    const {figures,fences,track}=course
    const fig=figures[s.stage]
    const fence=fences[s.stage]
    const isHalt=fig?.gait===0
    const haltNext=figures[s.stage+1]?.gait===0
    marker.alpha=0
    this.root.visible=show && course.mode!=='free' && !!(fig||fence||aid!==undefined)
    if(!this.root.visible) return
    const to=aid??fig?.to??fence.s
    const goal=track.at(to)
    const remain=to-s.progress
    const limit=haltNext||isHalt ? to-1.42 : Math.min(track.length,to+2.17)
    path.count=0
    for(let i=0;i<15;i++) {
      const along=(Math.floor(s.progress/1.26)+1+i)*1.26
      if(along>limit) break
      const length=along-s.progress
      const k=smooth(0.8,2,length)*(1-smooth(11,17,length))
      if(k<0.05) continue
      const p=track.at(along)
      tmp.position.set(p.x,0.015,p.z)
      tmp.rotation.set(-Math.PI/2,p.heading,0,'YXZ')
      tmp.scale.set(k,k,k)
      tmp.updateMatrix()
      path.setMatrixAt(path.count++,tmp.matrix)
    }
    path.instanceMatrix.needsUpdate=true
    stop.visible=isHalt||haltNext
    stop.position.set(goal.x,0.018,goal.z)
    stop.rotation.set(-Math.PI/2,goal.heading,0,'YXZ')
    if(aid!==undefined || remain>27 || isHalt) return
    screen.set(goal.x,fence ? fence.height+1.026 : 1.24,goal.z).project(eye)
    if(screen.z>1 || screen.z< -1 || Math.abs(screen.x)>0.93 || Math.abs(screen.y)>0.78) return
    marker.x=(0.5+screen.x/2)*innerWidth
    marker.y=(0.5-screen.y/2)*innerHeight
    marker.text=fig?fig.letter.slice(-1):String(fence.number)
    marker.alpha=clamp(smooth(2,4.2,remain)*(1-smooth(22,27,remain)))
  }
}
