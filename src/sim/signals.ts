import type { Motion } from './motion'
import type { Direction } from './stable'
import { damp } from './math'

// Left is always the rider's left. A brief overlap window makes two aids
// together possible both with two thumbs and with a single pointer.
export const aidPads=[
  {bit:1,key:'Q',code:'KeyQ',name:'Vänster tygel',label:'Tygel',side:1},
  {bit:2,key:'E',code:'KeyE',name:'Höger tygel',label:'Tygel',side:-1},
  {bit:4,key:'A',code:'KeyA',name:'Vänster skänkel vid gjorden',label:'Vid gjorden',side:1},
  {bit:8,key:'D',code:'KeyD',name:'Höger skänkel vid gjorden',label:'Vid gjorden',side:-1},
  {bit:16,key:'Z',code:'KeyZ',name:'Vänster skänkel lite bak',label:'Lite bak',side:1},
  {bit:32,key:'X',code:'KeyX',name:'Höger skänkel lite bak',label:'Lite bak',side:-1},
] as const
export const reins=3,legs=12
export const rein=(s:number)=>s===1?1:2
export const leg=(s:number)=>s===1?4:8
export const back=(s:number)=>s===1?16:32

export const canterMask=(side:Direction)=>leg(side)|back(-side)
export const cornerMask=(inside:Direction)=>leg(inside)|rein(-inside)
export const aidWindow=(extraTime=false)=>extraTime?2.5:1.15
export const sideOf=(bit:number):Direction=>bit&21?1:-1

export function applyContact(s:Motion,contact:number,dt:number,guarded=0) {
  const intensity=(bit:number)=>Number((bit&contact)!==0)
  s.handL=damp(s.handL,intensity(1),15,dt)
  s.handR=damp(s.handR,intensity(2),15,dt)
  s.legL=damp(s.legL,intensity(4),14,dt)
  s.legR=damp(s.legR,intensity(8),14,dt)
  s.backL=damp(s.backL,Math.max(intensity(16),guarded===1?.71:0),12,dt)
  s.backR=damp(s.backR,Math.max(intensity(32),guarded===-1?.71:0),12,dt)
}
