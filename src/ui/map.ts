import { letters, type Course, type PlanPoint } from '../sim/course'
import type { Frame } from '../sim/ride'

export function drawPlan(canvas:HTMLCanvasElement,course:Course,state?:Frame,route=true,group:PlanPoint[]=[]) {
  const ctx=canvas.getContext('2d')
  if(!ctx) return
  const factor=canvas.width/132
  const scale=4.46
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
  ctx.roundRect(x(11),y(21),scale*22,scale*42,5)
  ctx.fillStyle='#ffebb00e'
  ctx.fill()
  ctx.stroke()
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='600 11px Manrope, sans-serif'
  ctx.fillStyle='#faf1dc'
  for(const [letter,u,w] of letters) {
    ctx.fillText(letter,x(u*1.3),y(u?w:w*1.145)+.5)
  }
  ctx.beginPath()
  ctx.moveTo(x(0),y(19.8))
  ctx.lineTo(x(0),y(-19.8))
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
