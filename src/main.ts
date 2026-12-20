import './ui/base.css'
import './ui/menu.css'
import './ui/hud.css'
import './ui/riding.css'
import './ui/panels.css'
import './ui/care.css'
import { RidingSound } from './audio/riding'
import { courses, modes, type Discipline } from './sim/course'
import { horses, opposite } from './sim/stable'
import { Care } from './sim/care'
import { CareHud, careMarkup } from './ui/care'
import { clamp } from './sim/math'
import { Ride, replayAt } from './sim/ride'
import { World, type Quality } from './view/world'
import { cameras } from './view/camera'
import { Controls, touchScreen } from './ui/controls'
import { commonActions, menu, paintMenu } from './ui/menu'
import { Hud, hud } from './ui/hud'
import { must } from './ui/icons'
import { paintPanel, type Panel } from './ui/panels'
import { pads, Player, type BoolOption } from './ui/player'
import { currentMove,type Move } from './ui/riding'
import type { Direction } from './sim/stable'

type Screen='menu'|'care'|'loading'|'riding'|'paused'|'results'|'replay'

class Game {
  private app=must('#app')
  private home:HTMLElement
  private loading:HTMLElement
  private hud:Hud
  private dialog:HTMLDialogElement
  private player=new Player(touchScreen())
  private opt=this.player.options
  private sound=new RidingSound()
  private controls:Controls
  private world?:World
  private ride?:Ride
  private care?:Care
  private stallHud:CareHud
  private screen:Screen='menu'
  private panels:Panel[]=[]
  private record=false
  private move:[Move,Direction]=['drive',1]
  private last=0
  private pending=0
  private position=0
  private rate=1
  private playing=true

  constructor() {
    this.app.innerHTML=menu()+hud()+careMarkup()+'<dialog aria-labelledby="modal-title"></dialog>'
    this.home=must('#home')
    this.loading=must('#loading')
    this.hud=new Hud()
    this.stallHud=new CareHud(this.sound,session=>this.player.keepCare(session))
    this.dialog=must<HTMLDialogElement>('dialog')
    this.controls=new Controls(this.app,a=>this.act(a))
    if(!this.opt.sound) this.sound.enable(false)
    paintMenu(this.player)
    this.listen()
  }
  private listen() {
    const {app,dialog,hud}=this
    app.addEventListener('click',e=>{
      const button=(e.target as HTMLElement).closest('button')
      if(!button || button.disabled) return
      if(button.dataset.hold) {
        if(e.detail===0) this.controls.press('',button.dataset.hold)
        return
      }
      const action=button.dataset.do
      if(!action) return
      if(this.screen==='menu'||dialog.open) {
        this.sound.unlock()
        if(action!=='sound') this.sound.tap()
      }
      if(e.detail>0) button.blur()
      this.act(action,button.dataset.value??button.dataset.mode)
    })
    dialog.addEventListener('cancel',e=>{ e.preventDefault();this.close() })
    dialog.addEventListener('click',e=>{
      if(e.target===dialog && !['results','error'].includes(this.panel!)) this.close()
    })
    dialog.addEventListener('change',e=>{
      if(!(e.target instanceof HTMLSelectElement)) return
      const {dataset,value}=e.target
      if(dataset.set==='quality') {
        this.opt.quality=value as Quality
        this.world?.graphics(this.opt.quality)
      } else if(dataset.set==='camera') {
        this.opt.camera=Number(value)
        this.world?.camera.select(this.opt.camera)
      }
      this.player.save()
      this.redraw()
    })
    document.addEventListener('keydown',e=>{
      if(e.ctrlKey||e.altKey||e.metaKey||e.repeat||e.defaultPrevented) return
      if(dialog.open) {
        if(e.code==='KeyP' && this.panel==='pause') this.close()
        return
      }
      if(this.screen==='menu') {
        if(e.code==='Enter'&&!(e.target instanceof HTMLButtonElement)) {
          e.preventDefault()
          this.act('start')
        } else if(['ArrowUp','ArrowDown'].includes(e.code)) {
          e.preventDefault()
          const i=(modes.indexOf(this.opt.mode)+(e.code==='ArrowDown'?1:-1)+modes.length)%modes.length
          this.act('mode',modes[i])
        } else if(e.code==='ArrowRight'||e.code==='ArrowLeft') {
          e.preventDefault()
          const {selected,mode}=this.opt
          const n=courses[mode].length
          selected[mode]=(selected[mode]+n+(e.code==='ArrowRight'?1:-1))%n
          this.changed()
        }
      } else if(this.screen==='care') {
        if(e.code==='Escape') { e.preventDefault();this.act('stable-menu') }
        else if(e.code==='Space' && !(e.target instanceof HTMLButtonElement)){
          e.preventDefault()
          this.stallHud.keyboard()
        }
      } else if(this.screen==='riding'&&e.code==='Escape') {
        e.preventDefault()
        this.open('pause')
      } else if(this.screen==='replay') {
        if(e.code==='ArrowLeft'||e.code==='ArrowRight') {
          e.preventDefault()
          this.seekTo(this.position+(e.code==='ArrowLeft'?-1:1)*(this.playing?2:1/30))
          return
        }
        const a:Record<string,string>={Space:'playback',KeyC:'camera',KeyP:'playback',Escape:'exit-replay'}
        if(a[e.code]) {
          e.preventDefault()
          this.act(a[e.code])
        }
      }
    })
    hud.seek.addEventListener('input',()=>this.seekTo(Number(hud.seek.value)))
    const suspend=()=>{
      if(this.screen==='riding') this.open('pause')
      if(this.screen==='care') this.stallHud.cancel()
      if(this.screen==='replay'&&this.playing) this.act('playback')
    }
    window.addEventListener('blur',suspend)
    document.addEventListener('visibilitychange',()=>{ if(document.hidden) suspend() })
    document.addEventListener('fullscreenchange',()=>commonActions(this.player))
    window.addEventListener('resize',()=>{this.world?.resize();this.redraw()})
  }

  private get panel() {return this.panels.at(-1)}
  private open(panel:Panel) {
    if(panel==='live-guide') this.move=currentMove(this.ride)
    if(this.screen==='care') this.stallHud.cancel()
    if(this.screen==='riding') {
      this.screen='paused'
      this.stop()
    }
    this.panels.push(panel)
    this.paint()
  }
  private paint(keep=false) {
    const y=keep?this.dialog.scrollTop:0
    const focus=keep?document.activeElement as HTMLElement:null
    const restore=focus?.matches(':focus-visible') && focus.dataset.do
    paintPanel(this.dialog,this.panel!,this.player,this.ride,this.record,this.care,this.move)
    if(restore) this.dialog.querySelector<HTMLElement>(`[data-do="${restore}"][data-value="${focus!.dataset.value}"]`)?.focus({preventScroll:true})
    this.dialog.scrollTop=y
  }
  private dismiss() {
    if(this.dialog.open) this.dialog.close()
    this.panels=[]
  }
  private close() {
    const panel=this.panels.pop()
    if(this.panels.length) {this.paint();return}
    this.dismiss()
    if(panel==='error'||this.screen==='results') {this.returnHome();return}
    if(this.screen==='paused') this.resume()
  }
  private changed() {
    this.player.save()
    paintMenu(this.player)
  }
  private toggle(id:BoolOption) {
    this.opt[id]=!this.opt[id]
    if(id==='sound') {
      this.sound.enable(this.opt.sound)
      this.sound.inArena(this.screen==='riding'||this.screen==='care',!!this.ride?.course.trail)
    }
    if(this.ride) {
      this.ride.assist=this.player.assist
      this.ride.useReins=this.opt.reins
      this.ride.extraTime=this.opt.extraTime
      if(id==='reins' && this.world && !this.ride.training) {
        this.ride.hands.cancel(true)
        this.world.camera.controls=this.opt.reins?'live':'simple'
        this.world.resize()
      }
      this.world?.lighting(this.opt.evening)
      if(id!=='sound') this.hud.configure(this.ride.course,this.opt)
    }
    this.changed()
    if(this.panel==='settings'||this.panel==='profile'||id==='trailAssist') this.paint(true)
    this.redraw()
  }
  private async fullscreen() {
    try {
      if(document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { /* Fullscreen can be denied by an embedded browser. */ }
    commonActions(this.player)
  }
  private act(action:string,value='') {
    const {opt,ride,world,hud}=this
    switch(action) {
      case 'mode':
        opt.mode=value as Discipline
        this.changed()
        break
      case 'pick':
        opt.selected[opt.mode]=Number(value)
        this.changed()
        this.close()
        break
      case 'mount':case 'mount-step':
        opt.mount=action==='mount'?Number(value):(opt.mount+horses.length+Number(value))%horses.length
        this.changed()
        this.paint(true)
        break
      case 'visit':
        if(value==='small'||value==='large') opt.visit.hall=value
        if(value==='left'||value==='right') opt.visit.side=value==='left'?1:-1
        if(value==='coach'||value==='solo') opt.visit.coach=value==='coach'
        this.changed()
        this.paint(true)
        break
      case 'reverse':
        opt.visit.side=opposite(opt.visit.side)
        this.changed()
        void this.start()
        break
      case 'stable-menu':
        this.returnHome()
        this.open('profile')
        break
      case 'practice':this.open('practice');break
      case 'practice-mode':
        this.panels[this.panels.length-1]=value==='after'?'practice-after':'practice'
        this.paint(true)
        break
      case 'practice-start':
        void this.start(new Care(opt.mount,this.panel==='practice-after'?'after':'before',undefined,Number(value),opt.bareback))
        break
      case 'more-practice': {
        const after=this.care?.mode==='after'
        this.returnHome()
        this.open('profile')
        this.open(after?'practice-after':'practice')
        break
      }
      case 'before':case 'after':case 'after-ride':
        void this.start(this.player.groom(action==='before'?'before':'after',action==='after-ride'))
        break
      case 'reset-care':
        if(this.care) {
          const {mount,mode,practice}=this.care
          void this.start(practice===undefined?this.player.groom(mode,true):new Care(mount,mode,undefined,practice,opt.bareback))
        }
        break
      case 'ready-ride':
        this.returnHome()
        this.act('start')
        break
      case 'move':
        this.move[0]=value as Move
        this.paint(true)
        break
      case 'move-side':
        this.move[1]=Number(value) as Direction
        this.paint(true)
        break
      case 'live-guide':case 'why':case 'care-guide':case 'course':case 'settings':case 'help':case 'records':case 'profile':case 'plan':case 'pause':case 'leave':
        this.open(action)
        break
      case 'toggle':this.toggle(value as BoolOption);break
      case 'sound':this.toggle('sound');break
      case 'full':void this.fullscreen();break
      case 'pad':
        opt.pad=Number(value)
        this.player.save()
        this.paint(true)
        break
      case 'start':
        if(opt.mode==='aids') this.open('setup')
        else void this.start()
        break
      case 'begin':case 'restart':void this.start();break
      case 'next':
        opt.selected[opt.mode]++
        this.changed()
        void this.start()
        break
      case 'finish':this.finish();break
      case 'to-ride':
        if(ride && this.screen==='paused'){this.dismiss();this.resume()}
        else this.close()
        break
      case 'close':this.close();break
      case 'home':this.returnHome();break
      case 'reload':location.reload();break
      case 'camera':
        if(world) {
          const index=(world.camera.mode+1)%cameras.length
          world.camera.select(index)
          if(this.screen==='riding') {
            opt.camera=index
            this.player.save()
            hud.cameraName(index)
          }
          this.redraw()
        }
        break
      case 'hud':hud.toggle();break
      case 'recover':
        ride?.returnToLine()
        this.close()
        break
      case 'follow':
        ride?.followGroup()
        this.close()
        break
      case 'hint':
        if(!ride) break
        switch(hud.hint) {
          case 'pair':ride.hands.tap(hud.hintMask);break
          case 'follow':ride.followGroup();break
          case 'match':if(ride.school) ride.request(ride.school.target);break
          case 'set':if(ride.figure) ride.request(ride.figure.gait);break
          case 'recover':ride.returnToLine();break
          case 'walk':ride.request(1);break
          case 'canter':ride.request(3);break
          case 'jump':ride.jump();break
          case 'halt':if(opt.reins) ride.hands.stop();else ride.request(0,true);break
        }
        break
      case 'replay':this.replay();break
      case 'segment':this.replay(Number(value));break
      case 'view':
        if(this.screen==='replay' && !this.playing) {
          world!.camera.snap()
          this.schedule()
        }
        break
      case 'exit-replay':
        this.stop()
        hud.replay.hidden=true
        this.screen='results'
        this.open('results')
        break
      case 'playback':
        if(this.position>=this.duration) {
          this.position=0
          world!.camera.select(world!.camera.mode)
        }
        this.playing=!this.playing
        this.drawReplay(0)
        this.last=0
        this.schedule()
        break
      case 'rate':
        this.rate=this.rate===1?0.5:this.rate===0.5?0.25:1
        this.drawReplay(0)
        break
    }
  }

  private async start(care?:Care) {
    if(this.screen==='loading') return
    this.dismiss()
    this.stop()
    this.sound.unlock()
    this.screen='loading'
    this.stallHud.hide()
    this.care=undefined
    this.ride=undefined
    must('#loading .label').textContent=care?'Öppnar stallet':this.player.course.trail?'Förbereder skogen':'Förbereder ridhuset'
    this.loading.hidden=false
    this.home.hidden=this.hud.root.hidden=this.hud.replay.hidden=true
    // Let the loading state paint. Hidden WebKit views can suspend animation
    // frames completely, so a background launch must not depend on a frame.
    await new Promise<void>(resolve=>window.setTimeout(resolve,35))
    try {
      const course=this.player.course
      if(!this.world) {
        this.world=await World.create()
        this.app.prepend(this.world.canvas)
        this.world.canvas.addEventListener('webglcontextlost',()=>this.error())
      }
      const world=this.world
      world.canvas.hidden=false
      world.graphics(this.opt.quality)
      world.lighting(this.opt.evening)
      if(care) {
        this.care=care
        this.screen='care'
        world.stable(care,pads[this.opt.pad].color)
        this.stallHud.show(care,this.player)
        this.loading.hidden=true
        this.sound.inArena(true)
        this.drawCare(0)
        this.schedule()
        return
      }
      await world.prepare(course)
      world.use(course,pads[this.opt.pad].color,this.opt.camera,false,this.opt.mount,this.opt.reins,this.opt.bareback)
      this.ride=new Ride(course,this.player.assist,this.opt.mount,this.opt.bareback)
      this.ride.useReins=this.opt.reins
      this.ride.extraTime=this.opt.extraTime
      this.record=false
      this.hud.configure(course,this.opt)
      this.redraw()
      this.loading.hidden=true
      this.resume()
      if(document.hidden) this.open('pause')
    } catch(error) {
      console.error(error)
      this.error()
    }
  }
  private error() {
    this.returnHome()
    if(this.world) {
      this.world.canvas.remove()
      this.world=undefined
    }
    this.open('error')
  }
  private resume() {
    this.screen='riding'
    this.hud.root.hidden=false
    this.controls.use(this.ride,this.world!.camera)
    this.sound.inArena(true,!!this.ride?.course.trail)
    this.last=0
    this.schedule()
  }
  private stop() {
    cancelAnimationFrame(this.pending)
    this.pending=this.last=0
    this.controls.use()
    this.sound.inArena(false)
  }
  private returnHome() {
    this.stop()
    this.dismiss()
    this.screen='menu'
    this.stallHud.hide()
    this.care=undefined
    this.ride=undefined
    if(this.world) this.world.canvas.hidden=true
    this.loading.hidden=this.hud.root.hidden=this.hud.replay.hidden=true
    this.home.hidden=false
    paintMenu(this.player)
  }
  private finish() {
    if(!this.ride||this.screen==='results') return
    this.stop()
    this.dismiss()
    this.screen='results'
    this.hud.root.hidden=true
    this.record=this.player.finish(this.ride)
    this.sound.complete()
    this.open('results')
  }
  private get duration() {return ((this.ride?.recording.length??1)-1)/30}
  private replay(start?:number) {
    const ride=this.ride!
    this.dismiss()
    this.hud.root.hidden=true
    this.screen='replay'
    this.position=start??0
    this.playing=true
    this.rate=start!==undefined && (ride.course.mode==='jump'||ride.training) ? .5 : 1
    this.world!.use(ride.course,pads[this.opt.pad].color,1,true,ride.mount,false,ride.bareback)
    this.hud.replayStart(ride)
    this.controls.use(undefined,this.world!.camera)
    this.last=0
    this.drawReplay(0)
    this.schedule()
  }
  private seekTo(seconds:number) {
    this.position=seconds
    this.world?.camera.snap()
    this.last=0
    this.drawReplay(0)
  }
  private drawReplay(dt:number) {
    if(!this.ride||!this.world) return
    this.position=clamp(this.position+(this.playing?dt*this.rate:0),0,this.duration)
    if(this.position>=this.duration) this.playing=false
    const f=replayAt(this.ride.recording,this.position)
    this.world.render(this.ride,f,this.playing?dt:0,false)
    this.hud.playback(this.position,this.playing,this.rate,this.ride.training,f)
  }
  private drawCare(dt:number) {
    if(!this.world||!this.care) return
    const stall=this.world.groom(this.care,dt,this.stallHud.space())
    this.stallHud.place(stall)
  }
  private redraw() {
    if(this.screen==='care') return this.drawCare(0)
    if(!this.ride||!this.world) return
    if(this.screen==='replay') this.drawReplay(0)
    else {
      this.world.render(this.ride,this.ride.state,0,this.opt.line && this.hud.visible)
      this.hud.update(this.ride,this.world.guide.marker,this.opt)
    }
  }
  private schedule() {
    if(!this.pending) this.pending=requestAnimationFrame(this.frame)
  }
  private frame=(now:number)=>{
    this.pending=0
    const dt=this.last?clamp((now-this.last)/1000,0,0.12):0
    this.last=now
    const {ride,world}=this
    if(this.screen==='care') {
      this.drawCare(dt)
      this.schedule()
      return
    }
    if(this.screen==='replay') {
      this.drawReplay(dt)
      if(this.playing) this.schedule()
      return
    }
    if(this.screen!=='riding'||!ride||!world) return
    this.controls.update()
    const frame=ride.advance(dt)
    this.sound.play(ride.sounds,frame.speed,ride.course.trail?.deck(frame.x,frame.z))
    world.render(ride,frame,dt,this.opt.line && this.hud.visible)
    this.hud.update(ride,world.guide.marker,this.opt)
    if(ride.completed) this.finish()
    else this.schedule()
  }
}
new Game()
