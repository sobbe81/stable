import type { Trail } from '../sim/trail'
import { halls } from '../sim/stable'
import { trainingSteps } from '../sim/aids'
import { markers, type Course, type PlanPoint } from '../sim/course'
import type { Frame } from '../sim/ride'

export function drawPlan(canvas:HTMLCanvasElement,course:Course,state?:Frame,route=true,group:PlanPoint[]=[]) {
  const ctx=canvas.getContext('2d')
  if(!ctx) return
  const factor=canvas.width/132
  const height=factor*(course.trail?154:220)
  if(canvas.height!==height) canvas.height=height
  if(course.trail) return drawTrail(ctx,course.trail,state,route,factor)
  const {length,width}=halls[course.hall??'club']
  const scale=187.32/length
  const {fences,figures,track,mode}=course
  const x=(u:number)=>66-u*scale
  const y=(w:number)=>110-w*scale
  const stage=state?.stage??0
  ctx.setTransform(factor,0,0,factor,0,0)
  ctx.clearRect(0,0,132,220)
  ctx.strokeStyle='#ffefd7a1'
  ctx.lineWidth=1.6
  ctx.lineJoin=ctx.lineCap='round'
  ctx.beginPath()
  ctx.roundRect(x(width/2),y(length/2),scale*width,scale*length,5)
  ctx.fillStyle='#ffebb00e'
  ctx.fill()
  ctx.stroke()
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='600 11px Manrope, sans-serif'
  ctx.fillStyle='#faf1dc'
  for(const [letter,u,w] of markers(course.hall)) {
    ctx.fillText(letter,x(Math.sign(u)*(width/2+9/scale)),u?y(w)+.5:w>0?7:213)
  }
  ctx.beginPath()
  ctx.moveTo(x(0),y(length/2-.8))
  ctx.lineTo(x(0),y(.8-length/2))
  ctx.setLineDash([2,4])
  ctx.strokeStyle='#fffeee36'
  ctx.stroke()
  ctx.setLineDash([])
  const line=(from:number,to:number,color:string,size:number)=>{
    const start=track.at(from)
    const end=track.at(to)
    ctx.lineWidth=size
    ctx.strokeStyle=color
    ctx.beginPath()
    ctx.moveTo(x(start.x),y(start.z))
    for(const p of track.points) {
      if(p.s>to) break
      if(p.s>from) ctx.lineTo(x(p.x),y(p.z))
    }
    ctx.lineTo(x(end.x),y(end.z))
    ctx.stroke()
  }
  if(mode==='jump'&&route) {
    ctx.setLineDash([3,5])
    line(0,track.length,'#f9e8c588',1.8)
    ctx.setLineDash([])
    const next=fences[stage]
    if(next) line(state?.progress??0,next.s,'#ffdea4',2.4)
  }
  if(mode==='aids'&&route) {
    const steps=trainingSteps(course)
    line(0,track.length,'#fff1c65e',1.8)
    line(state?.progress??0,steps[stage]?.at??track.length,'#ffdea4',2.4)
    for(const [i,t] of steps.entries()){
      const point=track.at(t.at)
      ctx.fillStyle=i===stage?'#ffde98':i<stage?'#91c7ac':'#f5e5c4aa'
      ctx.beginPath()
      ctx.arc(x(point.x),y(point.z),i===stage?3.7:2.1,0,Math.PI*2)
      ctx.fill()
    }
  }
  if(mode==='dressage'&&route) {
    const current=figures[stage]
    if(!state) line(0,track.length,'#fff1c65e',1.7)
    if(current) {
      const end=track.at(current.to)
      if(current.gait!==0) {
        line(current.from,current.to,'#fff1bc81',1.8)
        line(state?.progress??current.from,current.to,'#ffdc90',2.6)
      }
      ctx.fillStyle='#ffdb8e'
      ctx.beginPath()
      ctx.arc(x(end.x),y(end.z),4.3,0,2*Math.PI)
      ctx.fill()
    }
  }
  for(const f of fences) {
    ctx.save()
    ctx.translate(x(f.x),y(f.z))
    ctx.rotate(-f.heading)
    const active=f===fences[stage]&&mode==='jump'
    const past=stage>=f.number
    ctx.strokeStyle=active?'#ffe09d':past?'#a3d8b9':'#fffcf1'
    ctx.lineWidth=active?4:2.6
    const width=f.width*scale*.5
    for(const d of f.oxer?[-2,2]:[0]) {
      ctx.beginPath()
      ctx.moveTo(-width,d)
      ctx.lineTo(width,d)
      ctx.stroke()
    }
    if(mode==='jump') {
      ctx.rotate(f.heading)
      const side=f.x>=0?-1:1
      ctx.fillStyle=active?'#ffe09d':'#fff8e6'
      ctx.font='bold 11px Manrope, sans-serif'
      ctx.fillText(String(f.number),side*13.4,.4)
    }
    ctx.restore()
  }
  for(const other of group) {
    ctx.beginPath()
    ctx.arc(x(other.x),y(other.z),3.7,0,Math.PI*2)
    ctx.fillStyle='#ffce8b'
    ctx.fill()
  }
  const pos=state??track.points[0]
  ctx.save()
  ctx.translate(x(pos.x),y(pos.z))
  ctx.rotate(-pos.heading)
  ctx.lineWidth=2.2
  ctx.strokeStyle='#20332b'
  ctx.fillStyle='#fff9e8'
  ctx.beginPath()
  ctx.moveTo(0,-10)
  ctx.lineTo(-6.5,6.6)
  ctx.lineTo(0,3.8)
  ctx.lineTo(6.5,6.6)
  ctx.closePath()
  ctx.stroke()
  ctx.fill()
  ctx.restore()
}

function drawTrail(ctx:CanvasRenderingContext2D,trail:Trail,state:Frame|undefined,route:boolean,scale:number) {
  const {track,lake,marks,bridge,route:{colour},bounds:{left,right,bottom,top}}=trail
  const x0=Math.min(left,state?.x??0),x1=Math.max(right,state?.x??0)
  const z0=Math.min(bottom,state?.z??0),z1=Math.max(top,state?.z??0)
  const size=Math.min(107/(x1-x0),128/(z1-z0))
  const x=(u:number)=>66+((x0+x1)/2-u)*size
  const y=(v:number)=>77+((z0+z1)/2-v)*size
  const stage=state?.stage??0
  ctx.save()
  ctx.setTransform(scale,0,0,scale,0,0)
  ctx.clearRect(0,0,132,154)
  ctx.beginPath()
  ctx.roundRect(0,0,132,154,10)
  ctx.clip()
  ctx.fillStyle='#1f392e'
  ctx.fillRect(0,0,132,154)
  ctx.lineJoin=ctx.lineCap='round'
  ctx.fillStyle='#4b6040'
  ctx.beginPath()
  ctx.ellipse(x(trail.meadow.x),y(trail.meadow.z),size*23,size*19,.33,0,Math.PI*2)
  ctx.fill()
  ctx.fillStyle='#a4c79427'
  for(let i=0;i<80;i++) {
    const u=(i*41)%137,v=(i*i*31+22)%157
    ctx.beginPath()
    ctx.moveTo(u,v-3.5)
    ctx.lineTo(u+2.7,v+2.1)
    ctx.lineTo(u-2.7,v+2.1)
    ctx.fill()
  }
  ctx.fillStyle=ctx.strokeStyle='#48859b'
  ctx.beginPath()
  ctx.ellipse(x(lake.x),y(lake.z),lake.rx*size,lake.rz*size,0,0,Math.PI*2)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(x(lake.x),y(bridge.z))
  const sign=Math.sign(bridge.x-lake.x)
  for(let a=1;a<Math.abs(bridge.x-lake.x)+170;a+=2) {
    const u=lake.x+a*sign
    ctx.lineTo(x(u),y(trail.stream(u)))
  }
  ctx.lineWidth=Math.max(3,4.6*size)
  ctx.stroke()
  const line=(end:number,width:number,color:string)=>{
    ctx.strokeStyle=color
    ctx.lineWidth=width
    ctx.beginPath()
    ctx.moveTo(x(0),y(0))
    for(let i=0;i<track.points.length;i+=7) {
      const p=track.points[i]
      if(p.s>end) break
      ctx.lineTo(x(p.x),y(p.z))
    }
    const p=track.at(end)
    ctx.lineTo(x(p.x),y(p.z))
    ctx.stroke()
  }
  line(track.length,5,'#13281b')
  line(track.length,3,route?'#eeddb7':'#9e906e')
  if(route && state) line(state.progress,3.2,colour)
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='800 10px Manrope, sans-serif'
  marks.forEach((p,i)=>{
    const next=i===stage
    const radius=next?9:7
    ctx.beginPath()
    ctx.arc(x(p.x),y(p.z),radius,0,Math.PI*2)
    ctx.fillStyle=next?colour:i<stage?'#b8cda3':'#eceddd'
    ctx.strokeStyle='#1d3229'
    ctx.lineWidth=1.5
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle='#12211b'
    ctx.fillText(String(i+1),x(p.x),y(p.z)+.55)
  })
  if(state) {
    ctx.translate(x(state.x),y(state.z))
    ctx.rotate(-state.heading)
    ctx.beginPath()
    ctx.moveTo(0,-10)
    ctx.lineTo(-6.1,6.6)
    ctx.lineTo(0,4)
    ctx.lineTo(6.1,6.6)
    ctx.closePath()
    ctx.strokeStyle='#12211b'
    ctx.lineWidth=3.1
    ctx.stroke()
    ctx.fillStyle='#ffffff'
    ctx.fill()
  }
  ctx.restore()
}
