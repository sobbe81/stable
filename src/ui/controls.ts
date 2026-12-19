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
  private drag?:{id:number,x:number,y:number}
  private instance?:Ride
  private lens?:CameraRig
  constructor(root:HTMLElement,private command:(action:string)=>void) {
    document.addEventListener('keydown',e=>{
      if(!this.instance || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      const action=keys[e.code]
      if(!action) return
      if(e.code==='Space' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return
      e.preventDefault()
      if(!e.repeat) this.press(e.code,action)
    })
    document.addEventListener('keyup',e=>this.holds.delete(e.code))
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
      if(!this.lens || target.id!=='world') return
      target.setPointerCapture(e.pointerId)
      this.drag={id:e.pointerId,x:e.clientX,y:e.clientY}
    })
    root.addEventListener('pointermove',e=>{
      const d=this.drag
      if(!d || e.pointerId!==d.id) return
      this.lens?.orbit(e.clientX-d.x,e.clientY-d.y)
      if(!this.instance) this.command('view')
      d.x=e.clientX
      d.y=e.clientY
    })
    const release=(e:PointerEvent)=>{
      if(e.pointerId===this.drag?.id) this.drag=undefined
      this.holds.delete(String(e.pointerId))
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
    }
    this.instance=ride
    this.lens=camera
    this.drag=undefined
    this.holds.clear()
    this.repeatAt=0
    document.querySelectorAll('#touch .pressed').forEach(button=>button.classList.remove('pressed'))
  }
  press(key:string,action:string) {
    const ride=this.instance
    if(!ride) return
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
    if(!ride) return
    let left=false,right=false,extend=false,faster=false,slower=false
    for(const id of this.holds.values()) {
      if(id==='left') left=true
      else if(id==='right') right=true
      else if(id==='extend') extend=true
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
