import { aidPads } from '../sim/aids'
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
  private repeatAt=0
  private drags=new Map<number,{x:number,y:number}>()
  private instance?:Ride
  private lens?:CameraRig
  constructor(root:HTMLElement,private command:(action:string)=>void) {
    document.addEventListener('keydown',e=>{
      if(!this.instance || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      const pad=this.instance.training && aidPads.find(p=>p.code===e.code)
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
      this.release(String(e.pointerId))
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
  use(ride?:Ride,camera?:CameraRig) {
    if(this.instance) {
      this.instance.steering=0
      this.instance.extend=false
      this.instance.training?.cancel()
    }
    this.instance=ride
    this.lens=camera
    this.drags.clear()
    this.holds.clear()
    this.repeatAt=0
    document.querySelectorAll('[data-hold].pressed').forEach(button=>button.classList.remove('pressed'))
  }
  private release(key:string) {
    const action=this.holds.get(key)
    this.holds.delete(key)
    if(action?.startsWith('aid-') && ![...this.holds.values()].includes(action))
      this.instance?.training?.release(Number(action.slice(4)))
  }
  press(key:string,action:string) {
    const ride=this.instance
    if(!ride) return
    if(ride.training && action.startsWith('aid-')) {
      this.holds.set(key,action)
      ride.training.press(Number(action.slice(4)))
      if(!key) this.release(key)
      return
    }
    if(ride.training && !['camera','pause','hud'].includes(action)) return
    this.holds.set(key,action)
    switch(action) {
      case '0': case '1': case '2': case '3':
        ride.request(Number(action) as Gait);break
      case 'halt': ride.request(0,true);break
      case 'recover': ride.returnToLine();break
      case 'follow': ride.followGroup();break
      case 'faster':case 'slower':
        ride.change(action==='faster'?1:-1)
        this.repeatAt=ride.state.time+0.63
        break
      case 'action':
        if(ride.course.mode==='dressage') ride.request(0,true)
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
      ride.change(faster?1:-1)
      this.repeatAt=ride.state.time+0.57
    }
  }
}
