import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Award, Camera, Check, ChevronDown, ChevronLeft,
  ChevronRight, CircleHelp, Eye, EyeOff, Flag, Gauge, House, Keyboard, Map as MapIcon, MapPin, Maximize,
  Minimize, MousePointer2, Navigation, Pause, Play, RotateCcw, Route, Settings, Sparkles, Timer,
  Volume2, VolumeX, X, type IconNode, Brush, Hand, Repeat2, BookOpen, Warehouse, Info, Droplets, Footprints, RotateCw, Undo2,
} from 'lucide'
import type { Discipline } from '../sim/course'

const symbols={
  down:ArrowDown,left:ArrowLeft,right:ArrowRight,up:ArrowUp,award:Award,camera:Camera,
  check:Check,drop:ChevronDown,prev:ChevronLeft,next:ChevronRight,help:CircleHelp,
  eye:Eye,invisible:EyeOff,flag:Flag,speed:Gauge,home:House,keyboard:Keyboard,map:MapIcon,
  pin:MapPin,full:Maximize,small:Minimize,cursor:MousePointer2,navigate:Navigation,
  pause:Pause,play:Play,reset:RotateCcw,route:Route,settings:Settings,star:Sparkles,
  brush:Brush,hand:Hand,swap:Repeat2,book:BookOpen,stable:Warehouse,info:Info,water:Droplets,legs:Footprints,redo:RotateCw,back:Undo2,
  time:Timer,sound:Volume2,mute:VolumeX,close:X,
} satisfies Record<string,IconNode>
export type Icon=keyof typeof symbols
export function icon(name:Icon,size=20) {
  const shape=symbols[name].map(([tag,props])=>{
    const attrs=Object.entries(props).map(([k,v])=>`${k}="${v}"`).join(' ')
    return `<${tag} ${attrs}/>`
  }).join('')
  return `<svg aria-hidden="true" class="icon icon-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${shape}</svg>`
}
const pictograms:Record<Discipline,string>={
  jump:`<path d="M5 38V12M39 38V12M2 38h7m26 0h7M5 7v5l8-2.5L5 7Zm34 0v5l-8-2.5L39 7ZM5 20h34M5 24h34M5 30h34M5 34h34"/>
    <path d="M14 20v4m5-4v4m6-4v4m5-4v4m-19 6v4m5-4v4m12-4v4m5-4v4"/>
    <path stroke-width="0" fill="currentColor" d="M14 20h5v4h-5zM25 20h5v4h-5zM11 30h5v4h-5zM28 30h5v4h-5z"/>`,
  dressage:`<path d="M31.8 38.3c-.7-5.7 4.1-9 3.4-16.5-.6-7.5-6.1-12.5-14.8-11.9L17 4.6l-1.6 6.1-4-4.1.3 7.6C8.8 17.7 9 22.8 6.8 28c-.7 1.8-1 3.7.6 4.6l2.2 1.1c1.8.8 2.8-.6 3.7-2.1 2.6-4.1 6.3-5.5 9.2-6.8 2.9-1.4 3.1-5.2 2.4-6.2M22 25.3c.4 4.2-8.1 7.1-7.1 13M21 13.4c7.1.6 9.6 6.7 9.7 11.6M13.5 19l1.5-.9M9.6 29l.5-.9M8.8 24.9l6.5 4.2m-4-14.2 8.5.8M12.5 27l6.5-11.4"/>
    <path d="M14.4 29.5c2.4 1.9 5.9 3.3 9.8 2.9M25 10.1l1-2m4.2 4.5 1.5-1.8m2.6 6 2-.8m-1 6.2 2.2-.1m-2.8 6 2.1.6m-4.1 4.6 1.9 1"/>`,
  aids:`<circle cx="9.5" cy="27.8" r="6.9"/><circle cx="34.5" cy="27.8" r="6.9"/>
    <path d="M7.9 20.9 11.6 7.3h3.8l-3.1 14.2M36.1 20.9 32.4 7.3h-3.8l3.1 14.2M10.4 27.1c1.6-1.6 3.2-2 5.3-1.4l5.8 2.8c1.2.6.1 3.6-1.2 3.1l-6.1-2.8c-1.5-.6-2 .6-3.3.8-1.1.1-1.3-1.7-.5-2.5Zm23.2 0c-1.6-1.6-3.2-2-5.3-1.4l-5.8 2.8M22 31.7l7.8-2.9c1.5-.6 2 .6 3.3.8 1.1.1 1.3-1.7.5-2.5ZM8.1 34.8l-2.4 4.1m30.2-4.1 2.4 4.1M12 14h2.1M30 14h2.1"/>`,
  trail:`<path d="M14 4 6 16h4L3 26h8m6 0h8l-7-10h4L14 4Zm0 22h-6m3 0v5M26 17l5-8 7 11h-3l6 9h-8m-3 0h-2m3 0v4M3 33c11-3 19-4 23-1s-13 3-10 8M27 39c3-2 9-3 14-2"/>
    <path d="M7 36h3m22-12h-2"/>`,
  free:`<path d="M11.5 5.5 6 7.6C2.5 20.7 4.4 38.8 22 38.8S41.5 20.7 38 7.6l-5.5-2.1-1.3 5.1c3 9.5 2 21.3-9.2 21.3S9.8 20.1 12.8 10.6Z"/>
    <path d="m6 11 6.5 1m19 0 6.5-1M8.1 16v2m0 4.1.4 1.8m1.8 4 1.1 1.7m3.3 3.2 1.6.9m19.6-17.7v2m0 4.1-.4 1.8m-1.8 4-1.1 1.7m-3.3 3.2-1.6.9"/>`,
}
export function emblem(mode:Discipline) {
  return `<svg class="sport" aria-hidden="true" viewBox="0 0 44 44" fill="none" stroke="currentColor" stroke-width="1.68" stroke-linecap="round" stroke-linejoin="round">${pictograms[mode]}</svg>`
}
export function circle(action:string,label:string,id:Icon,size=20) {
  return `<button type="button" class="circle" data-do="${action}" aria-label="${label}" title="${label}">${icon(id,size)}</button>`
}
export function key(text:string) {return `<kbd>${text}</kbd>`}
export function must<T extends HTMLElement=HTMLElement>(selector:string,root:ParentNode=document):T {
  const found=root.querySelector<T>(selector)
  if(!found) throw Error('Saknar '+selector)
  return found
}
export function setText(el:HTMLElement,value:string) {
  if(el.textContent!==value) el.textContent=value
}
