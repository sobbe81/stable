import { aidPads,canterMask,legs,reins,sideOf } from '../sim/signals'
import type { Gait } from '../sim/motion'
import type { Ride } from '../sim/ride'
import type { CameraRig } from '../view/camera'

// An iPad with a connected trackpad can report a fine primary pointer.
export const touchScreen=()=>navigator.maxTouchPoints>0||matchMedia('(any-pointer: coarse)').matches

const keys:Record<string,string>={
  ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'faster',KeyW:'faster',
  ArrowDown:'slower',KeyS:'slower',ShiftLeft:'extend',ShiftRight:'extend',
  Space:'action',KeyX:'halt',KeyG:'recover',KeyF:'follow',KeyC:'camera',KeyH:'hud',KeyP:'pause',
  Digit0:'0',Digit1:'1',Digit2:'2',Digit3:'3',Numpad0:'0',Numpad1:'1',Numpad2:'2',Numpad3:'3',
}
/** Keyboard and multi-touch controls feed the same continuous steering and
 * stepped gait changes. Never depend on the operating system's key repeat. */
export class Controls {
  private holds=new Map<string,string>()
  private slide=new Map<number,HTMLElement>()
  private repeatAt=0
  private drags=new Map<number,{x:number,y:number}>()
  private instance?:Ride
  private lens?:CameraRig
  constructor(root:HTMLElement,private command:(action:string)=>void) {
    document.addEventListener('keydown',e=>{
      if(!this.instance || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      const pad=(this.instance.training || this.instance.useReins) && aidPads.find(p=>p.code===e.code)
      const action=pad?'aid-'+pad.bit:keys[e.code]
      if(!action) return
      if(e.code==='Space' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return
      e.preventDefault()
      if(!e.repeat) this.press(e.code,action)
    })
    document.addEventListener('keyup',e=>this.release(e.code))
    root.addEventListener('pointerdown',e=>{
      if(e.button!==0) return
      const target=e.target as HTMLElement
      const btn=target.closest<HTMLButtonElement>('[data-hold]')
      if(this.instance && btn) {
        e.preventDefault()
        btn.setPointerCapture(e.pointerId)
        btn.classList.add('pressed')
        this.press(String(e.pointerId),btn.dataset.hold!)
        return
      }
      if(!this.lens || target.id!=='world' || this.drags.size>=2) return
      target.setPointerCapture(e.pointerId)
      this.drags.set(e.pointerId,{x:e.clientX,y:e.clientY})
    })
    root.addEventListener('pointermove',e=>{
      const action=this.holds.get(String(e.pointerId))
      if(this.instance && action?.startsWith('aid-')) {
        const first=Number(action.slice(4))
        if(first===3 || first===12) return
        // Capture belongs to the first pad. Only a second pad on the
        // opposite side can complete a swipe, never the jump between them.
        const pad=this.padAt(e)
        if(!this.instance.training) this.instance.hands.glide(first,pad?.dataset.hold!==action)
        const next=this.otherSide(first,pad)
        if(next!==this.slide.get(e.pointerId)) {
          this.endSlide(e.pointerId)
          if(next) {
            next.classList.add('joining')
            this.slide.set(e.pointerId,next)
          }
        }
        return
      }
      const d=this.drags.get(e.pointerId)
      if(!d) return
      if(this.drags.size===2) {
        const [a,b]=this.drags.values()
        const other=a===d?b:a
        const prev=Math.hypot(d.x-other.x,d.y-other.y)
        const next=Math.hypot(e.clientX-other.x,e.clientY-other.y)
        // Camera scale uses an exponential factor. Convert a pinch to the
        // same ratio, independent of how often the device sends events.
        if(Math.min(prev,next)>10) this.lens?.scale(1000*Math.log(prev/next))
      } else this.lens?.orbit(e.clientX-d.x,e.clientY-d.y)
      if(!this.instance) this.command('view')
      d.x=e.clientX
      d.y=e.clientY
    })
    const release=(e:PointerEvent)=>{
      this.drags.delete(e.pointerId)
      const key=String(e.pointerId)
      const action=this.holds.get(key)
      if(this.instance && action?.startsWith('aid-')) {
        // A fast swipe can finish before the browser emits a move event.
        const next=this.otherSide(Number(action.slice(4)),this.padAt(e))
        if(e.type!=='pointerup') this.instance.aidInput.cancel()
        else if(next && ![...this.holds.values()].includes(next.dataset.hold!)) {
          const bit=Number(next.dataset.hold!.slice(4))
          this.instance.aidInput.press(bit)
          this.instance.aidInput.release(bit)
        }
      }
      this.endSlide(e.pointerId)
      this.release(key)
      if(e.target instanceof Element) e.target.closest('[data-hold]')?.classList.remove('pressed')
    }
    for(const ev of ['pointerup','pointercancel','lostpointercapture'] as const) root.addEventListener(ev,release)
    root.addEventListener('wheel',e=>{
      if(!this.lens || (e.target as HTMLElement).id!=='world' || e.ctrlKey) return
      e.preventDefault()
      this.lens.scale(e.deltaY)
      if(!this.instance) this.command('view')
    },{passive:false})
  }
  private padAt(e:PointerEvent) {
    return document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('.aid-side [data-hold]')
  }
  private otherSide(first:number,pad?:HTMLElement|null) {
    if(first===3 || first===12 || !pad) return
    if(sideOf(first)!==sideOf(Number(pad.dataset.hold!.slice(4)))) return pad
  }
  private endSlide(id:number) {
    this.slide.get(id)?.classList.remove('joining')
    this.slide.delete(id)
  }
  use(ride?:Ride,camera?:CameraRig) {
    if(this.instance) {
      this.instance.steering=0
      this.instance.extend=false
      this.instance.aidInput.cancel()
    }
    this.instance=ride
    this.lens=camera
    this.drags.clear()
    for(const id of this.slide.keys()) this.endSlide(id)
    this.holds.clear()
    this.repeatAt=0
    document.querySelectorAll('[data-hold].pressed').forEach(button=>button.classList.remove('pressed'))
  }
  private release(key:string) {
    const action=this.holds.get(key)
    this.holds.delete(key)
    if(action?.startsWith('aid-') && ![...this.holds.values()].includes(action))
      this.instance?.aidInput.release(Number(action.slice(4)))
  }
  private change(ride:Ride,up:boolean) {
    if(!ride.useReins) return ride.change(up?1:-1)
    if(!up) ride.hands.tap(reins)
    else if(ride.target===2) ride.hands.tap(canterMask(ride.hands.recommendedLead))
    else ride.hands.tap(legs)
  }
  press(key:string,action:string) {
    const ride=this.instance
    if(!ride) return
    if((ride.training || ride.useReins) && action.startsWith('aid-')) {
      this.holds.set(key,action)
      ride.aidInput.press(Number(action.slice(4)))
      if(!key) this.release(key)
      return
    }
    if(ride.training && !['camera','pause','hud'].includes(action)) return
    this.holds.set(key,action)
    switch(action) {
      case '0': case '1': case '2': case '3':
        if(ride.useReins) ride.hands.selectGait(Number(action) as Gait)
        else ride.request(Number(action) as Gait)
        break
      case 'halt': if(ride.useReins) ride.hands.stop();else ride.request(0,true);break
      case 'recover': ride.returnToLine();break
      case 'follow': ride.followGroup();break
      case 'faster':case 'slower':
        this.change(ride,action==='faster')
        this.repeatAt=ride.state.time+0.63
        break
      case 'action':
        if(ride.useReins && !ride.course.fences.length) ride.hands.stop()
        else if(ride.course.mode==='dressage'||ride.course.trail) ride.request(0,true)
        else ride.jump()
        break
      case 'pause': case 'camera': case 'hud':
        this.command(action);break
    }
    if(!key) this.holds.delete(key)
  }
  update() {
    const ride=this.instance
    if(!ride || ride.training) return
    let left=false,right=false,extend=false,faster=false,slower=false
    for(const id of this.holds.values()) {
      if(id==='left') left=true
      else if(id==='right') right=true
      else if(id==='extend'||(ride.target!==0 && id===String(ride.target))) extend=true
      else if(id==='faster') faster=true
      else if(id==='slower') slower=true
    }
    ride.steering=Number(left)-Number(right)
    ride.extend=extend
    if(faster!==slower && ride.state.time>this.repeatAt) {
      this.change(ride,faster)
      this.repeatAt=ride.state.time+0.57
    }
  }
}
