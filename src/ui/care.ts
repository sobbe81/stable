import type { Care, Gesture } from '../sim/care'
import type { RidingSound } from '../audio/riding'
import type { Stall } from '../view/stall'
import { clamp } from '../sim/math'
import { horses } from '../sim/stable'
import { circle,icon,must,setText } from './icons'
import { commonActions,soundButton } from './menu'
import { portraits } from './portraits'
import type { Player } from './player'
import { equipment,hoofPlate,pockets,rinsePlate } from './tools'

export function careMarkup() {
  return `<section id="care" aria-label="Sköt om hästen" hidden>
    <div class="care-work">
      <div id="targets"></div>
      <div class="detail glass" hidden></div>
      <div class="care-cursor" hidden></div>
    </div>
    <div class="care-top">
      <button class="care-pony glass" data-do="stable-menu" aria-label="Till stallet och hästvalet">
        ${icon('prev',17)}<img alt=""><span><small class="label">Stallet</small><b></b></span>
      </button>
      <button class="job-index glass" data-do="care-guide"><b></b><small></small><span></span></button>
      <div class="tools">${soundButton}${circle('care-guide','Instruktioner och checklista','book')}${circle('home','Till huvudmenyn','home')}</div>
    </div>
    <div class="care-alert" role="status" hidden></div>
    <div class="care-dock glass">
      <div class="active-tool"></div>
      <div class="care-copy" aria-live="polite">
        <small></small><strong></strong><p></p>
      </div>
      <button class="clean-brush" data-groom="clean" hidden>${equipment('clean')}<span>Ryktskrapa</span></button>
      <button class="lower-hoof primary" data-groom="lower" hidden>Sätt ned hoven ${icon('down',16)}</button>
      ${circle('care-guide','Hjälp med momentet','help')}
    </div>
    <div class="care-done glass" hidden></div>
  </section>`
}
const toolNames={
  halter:'Grimma',brush:'Rotborste',rub:'Ryktborste',mane:'Mjuk borste',pick:'Hovkrats',boots:'Benskydd',
  saddle:'Sadel',bridle:'Träns',sponge:'Svamp',rinse:'Utrustning',
}
type Dot={el:HTMLButtonElement,i:number,x:number,y:number}
type Drag={id:number,x:number,y:number,lastX:number,lastY:number,travel:number,hit:boolean,blocked:boolean}
const pointDistance=(x:number,y:number,x1:number,y1:number,x2:number,y2:number)=>{
  const dx=x2-x1,dy=y2-y1
  const t=clamp(((x-x1)*dx+(y-y1)*dy)/Math.max(1,dx*dx+dy*dy))
  return Math.hypot(x1+t*dx-x,y1+t*dy-y)
}
function smudge(n:number) {
  return `<svg class="smudge" aria-hidden="true" viewBox="0 0 100 74">
    ${Array.from({length:42},(_,i)=>{
      const x=50+Math.cos(i*13.8)*((i*5.389)%37),y=37+Math.sin(i*8.46)*((i*4.3)%29)
      return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${i%9+1}" ry="${i%6+1}" fill="${['#694325','#805732','#ac814e','#45311c'][(i+n)%4]}" opacity=".64"/>`
    }).join('')}
  </svg>`
}
export class CareHud {
  private root=must('#care')
  private work=must('.care-work')
  private top=must('.care-top')
  private index=must('.job-index')
  private targets=must('#targets')
  private closeup=must('.detail',this.work)
  private cursor=must('.care-cursor')
  private dock=must('.care-dock')
  private tool=must('.active-tool')
  private copy=must('.care-copy')
  private comb=must<HTMLButtonElement>('.clean-brush')
  private lower=must<HTMLButtonElement>('.lower-hoof')
  private done=must('.care-done')
  private alert=must('.care-alert')
  private dots:Dot[]=[]
  private drag?:Drag
  private c?:Care
  private timer=0
  private view=''
  private toolName=''
  private key=''
  private previous:Stall|undefined
  constructor(private audio:RidingSound, private save:(c:Care)=>void) {
    this.work.addEventListener('pointerdown',this.down)
    this.work.addEventListener('pointermove',this.move)
    this.work.addEventListener('pointerup',this.up)
    this.work.addEventListener('pointercancel',()=>this.cancel())
    this.work.addEventListener('lostpointercapture',()=>this.cancel())
    this.root.addEventListener('click',e=>{
      const btn=(e.target as HTMLElement).closest<HTMLButtonElement>('[data-groom]')
      const c=this.c
      if(!btn||btn.disabled||!c) return
      switch(btn.dataset.groom) {
        case 'clean':if(c.cleanBrush()) this.change('clean');break
        case 'lower':if(c.lower()) this.change('hoof');break
        case 'spot':if(!e.detail) this.apply(Number(btn.dataset.n));break
      }
    })
  }
  show(c:Care,p:Player) {
    this.c=c
    this.root.hidden=false
    this.key=this.toolName=this.view=''
    this.previous=undefined
    const h=horses[c.mount]
    must<HTMLImageElement>('.care-pony img').src=portraits[h.id]
    setText(must('.care-pony b'),h.name)
    this.index.querySelector('span')!.innerHTML='<i></i>'.repeat(c.practice!==undefined?c.jobs[0].targets.length:c.jobs.length)
    this.done.innerHTML=c.practice!==undefined?`<div><small class="label">${h.name} · Momentet klart</small>
      <h2>${c.jobs[0].title}</h2></div>
      <div class="actions"><button class="secondary" data-do="reset-care">${icon('reset',18)} Igen</button>
      <button class="primary" data-do="more-practice">Öva mer ${icon('right',17)}</button></div>`:`<div><small class="label">${c.mode==='before'?'Redo för ridpasset':'Skötseln är klar'}</small>
      <h2>${c.mode==='before'?h.name+' är klar!':'Tack för idag, '+h.name+'!'}</h2></div>
      <div class="actions"><button class="secondary" data-do="stable-menu">${icon('stable',18)} Stallet</button>
      <button class="primary" data-do="${c.mode==='before'?'ready-ride':'home'}">${c.mode==='before'?'Till ridpasset':'Till menyn'} ${icon('right',17)}</button></div>`
    commonActions(p)
    this.refresh()
  }
  hide() {
    this.cancel()
    this.root.hidden=true
    this.alert.hidden=true
    this.c=undefined
    this.dots=[]
    this.previous=undefined
    clearTimeout(this.timer)
  }
  cancel() {
    this.drag=undefined
    this.cursor.hidden=true
    this.work.classList.remove('in-use')
    this.closeup.style.removeProperty('--lift')
    this.closeup.style.removeProperty('--polish')
  }
  space() {
    const bottom=this.c?.complete?this.done:this.dock
    return {top:Math.max(this.top.getBoundingClientRect().bottom,this.index.getBoundingClientRect().bottom)+4,bottom:innerHeight-bottom.getBoundingClientRect().top+4}
  }
  private say(msg:string) {
    this.alert.hidden=false
    setText(this.alert,msg)
    clearTimeout(this.timer)
    this.timer=window.setTimeout(()=>this.alert.hidden=true,1780)
  }
  private change(sound:Parameters<RidingSound['care']>[0]) {
    const c=this.c!
    this.alert.hidden=true
    this.audio.care(sound)
    this.save(c)
    const v=c.stage+'-'+c.side+'-'+c.lifted+'-'+c.view
    if(this.view!==v && this.drag) this.drag.blocked=true
    if(c.complete) this.audio.complete()
    this.refresh()
  }
  private refresh() {
    const c=this.c!
    const job=c.job
    this.dock.hidden=this.index.hidden=this.work.hidden=!job
    this.done.hidden=!!job
    this.root.classList.toggle('finished',!job)
    if(!job) {
      this.dots=[]
      this.targets.replaceChildren()
      this.cancel()
      return
    }
    const {tool,targets}=job
    const stage=c.stage+1
    const t=c.task, g=t?.gesture
    const side=c.side===1?'Vänster':'Höger'
    this.view=c.stage+'-'+c.side+'-'+c.lifted+'-'+c.view
    const inBox=tool==='rinse' && g==='tap'
    const name=inBox?'halter':tool==='halter' && c.current===0?'hand':g==='polish'?'sponge':tool
    if(this.toolName!==name) {
      this.toolName=name
      this.tool.innerHTML=name==='hand'?icon('hand',36):equipment(name)
      this.cursor.innerHTML=name==='hand'?icon('hand',40):equipment(name)
    }
    const practice=c.practice!==undefined
    const progress=practice?'Öva ett moment':c.mode==='before'?'Före ridning':'Efter ridning'
    setText(must('b',this.index),progress)
    setText(must('small',this.index),practice?c.done+' av '+job.targets.length:stage+' av '+c.jobs.length)
    const completed=practice?c.done:stage-1
    this.index.querySelectorAll('i').forEach((el,i)=>el.className=i<completed?'checked':i===completed?'current':'')
    const headline=inBox?'Tillbaka i boxen':c.needsComb?'Gör rent ryktborsten':c.lifted?t!.label+' · '+(c.clean?'Ren hov':'Hovkrats'):job.title
    const detail=inBox?'Grimma':c.lifted?'Hov '+stageNumber(c)+' av 4':job.anyOrder?side+' sida':name==='hand'?'Hälsa':toolNames[tool]
    const sub=detail+' · '+(c.lifted?countBits(c.grooves)+' av 6':c.done+' av '+targets.length)
    const help=c.needsComb?'Tryck på ryktskrapan för att dra av stövet.':c.lifted?
      c.clean?'Kontrollera hoven och sätt ned den lugnt.':'Dra nedåt på båda sidor om strålen mot tån.':
      g==='lift'?t!.label+' · Tryck vid hoven för att lyfta.':
      g==='rinse'?'Dra ned bettet i vattnet.':g==='polish'?'Gnugga remmarna med svampen.':
      tool==='rub'?'Rykta med håren. Dra av borsten efter två tag.':
      tool==='brush'?'Följ pilarna och borsta med håren.':
      tool==='mane'?'Dra mjukt nedåt genom varje del av manen.':
      g==='wipe'?t!.label+'.':g==='back'?'Dra sadeln i pilens riktning.':t!.label+'.'
    setText(must('small',this.copy),sub)
    setText(must('strong',this.copy),headline)
    setText(must('p',this.copy),help)
    this.lower.hidden=!c.lifted || !c.clean
    this.comb.hidden=tool!=='rub'
    this.comb.disabled=!c.dust
    this.comb.classList.toggle('needed',c.needsComb)
    const showDetail=c.lifted || g==='rinse' || g==='polish'
    this.closeup.hidden=!showDetail
    const key=this.view+'-'+(g??'')+'-'+c.current
    if(showDetail && key!==this.key) {
      this.key=key
      this.closeup.classList.toggle('washing',tool==='rinse')
      this.closeup.innerHTML=c.lifted?hoofPlate(t!.label):rinsePlate(g==='polish')
    }
    if(c.lifted) {
      this.closeup.querySelectorAll<SVGElement>('[data-pocket]').forEach((p,i)=>{
        p.style.opacity=c.grooves&(1<<i)?'0':'1'
      })
      this.closeup.querySelectorAll<SVGElement>('[data-groove]').forEach((p,i)=>{
        const mask=i?56:7
        p.style.opacity=(c.grooves&mask)===mask?'0':'.88'
      })
    }
    this.targets.replaceChildren()
    this.dots=[]
    if(showDetail) return
    const dirty=tool==='brush'
    for(const [i,target] of targets.entries()) {
      if(!c.available(i)) continue
      const el=document.createElement('button')
      el.className='spot'
      el.dataset.groom='spot'
      el.dataset.n=String(i)
      el.dataset.gesture=target.gesture
      el.setAttribute('aria-label',target.label)
      const glyph=target.gesture==='back'?c.side===1?'right':'left':target.gesture==='down'?'down':target.gesture==='lift'?'up':
        target.gesture==='wipe'?'hand':'pin'
      el.innerHTML=(dirty?smudge(i):'')+`<i>${icon(glyph,20)}</i>`
      this.targets.append(el)
      this.dots.push({i,el,x:-200,y:-200})
    }
    if(this.previous) this.place(this.previous)
  }
  place(stall:Stall) {
    this.previous=stall
    for(const dot of this.dots) {
      const t=this.c!.job!.targets[dot.i]
      const {x,y}=stall.project(t.at,t.side,t.face,t.foot)
      // Keep mobile accessibility hit boxes and the visual markers at the
      // same layout coordinates when the 3D camera pans between body parts.
      const px=Math.round(x),py=Math.round(y)
      if(dot.x!==px) dot.el.style.left=px+'px'
      if(dot.y!==py) dot.el.style.top=py+'px'
      dot.x=px;dot.y=py
    }
  }
  private burst(x:number,y:number) {
    const el=document.createElement('span')
    el.className='dust'
    el.style.left=x+'px'
    el.style.top=y+'px'
    el.innerHTML=Array.from({length:10},(_,i)=>`<i style="--dx:${Math.round(52*Math.cos(2.4*i))}px;--dy:${Math.round(31*Math.sin(2.4*i)-32)}px"></i>`).join('')
    this.work.appendChild(el)
    setTimeout(()=>el.remove(),620)
  }
  private apply(i:number) {
    const c=this.c!,t=c.job?.targets[i]
    if(!t || !c.available(i)) return
    const sound=c.job?.tool==='sponge' || t.gesture==='rinse'?'water':t.gesture==='lift'?'cloth':
      t.gesture==='tap'?'buckle':t.gesture==='wipe'||c.job?.tool==='saddle'?'cloth':'brush'
    const dot=this.dots.find(d=>d.i===i)
    if(c.act(i,t.gesture)) {
      if(dot) this.burst(dot.x,dot.y)
      if(this.drag) this.drag.hit=true
      this.change(sound)
    }
  }
  keyboard() {
    const c=this.c
    if(!c?.job) return
    if(c.needsComb){this.comb.click();return}
    if(c.lifted) {
      if(c.clean) this.lower.click()
      else for(let i=0;i<6;i++) if(c.scrape(i)) {this.change('pick');break}
      return
    }
    this.apply(c.current)
  }
  private cursorAt(x:number,y:number) {
    this.cursor.style.transform=`translate3d(${x}px,${y}px,0) rotate(-17deg)`
  }
  private down=(e:PointerEvent)=>{
    const c=this.c
    if(e.button!==0 || !c?.job || this.drag || c.needsComb) return
    e.preventDefault()
    const {clientX:x,clientY:y}=e
    this.work.setPointerCapture(e.pointerId)
    this.drag={id:e.pointerId,x,y,lastX:x,lastY:y,travel:0,hit:false,blocked:false}
    this.work.classList.add('in-use')
    this.cursor.hidden=false
    this.cursorAt(x,y)
  }
  private move=(e:PointerEvent)=>{
    const d=this.drag
    if(!d || d.id!==e.pointerId || d.blocked || !this.c?.job) return
    const {clientX:x,clientY:y}=e
    d.travel+=Math.hypot(x-d.lastX,y-d.lastY)
    this.cursorAt(x,y)
    if(d.travel>7) this.stroke(d,x,y,false)
    d.lastX=x;d.lastY=y
  }
  private up=(e:PointerEvent)=>{
    const d=this.drag
    if(!d || d.id!==e.pointerId) return
    const {clientX:x,clientY:y}=e
    if(!d.blocked && this.c?.job) {
      d.travel+=Math.hypot(x-d.lastX,y-d.lastY)
      this.stroke(d,x,y,d.travel<=12)
      if(!d.hit) {
        if(this.c.lifted) this.say(this.c.clean?'Sätt ned hoven när du är klar':'Följ fårorna nedåt, bredvid strålen')
        else this.say(this.c.task?.gesture==='tap'?'Tryck på markeringen på hästen':'Följ pilen med ett lugnt drag')
      }
    }
    this.cancel()
  }
  private stroke(d:Drag,x:number,y:number,tap:boolean) {
    const c=this.c!
    if(c.needsComb) return
    if(c.lifted) {
      const rect=must('#hoof').getBoundingClientRect()
      const unit=rect.width/240
      const sx=(d.lastX-rect.x)/unit,sy=(d.lastY-rect.y)/unit
      const u=(x-rect.x)/unit,w=(y-rect.y)/unit
      if(!tap && (y<=d.lastY || y-d.y<3)) return
      // Keep the sensitive central wedge clear even where the dirt at
      // the toe sits within a fingertip of its tip.
      const frog=clamp(42-.218*(w-38),13,42)
      if(Math.abs(u-120)<frog || (d.x-rect.x-120*unit)*(u-120)<0) return
      let touched=false
      for(const [i,[px,py]] of pockets.entries()) {
        if((u>=120)!==(px>=120)) continue
        if(pointDistance(px,py,sx,sy,u,w)<32 && c.scrape(i)) {
          this.burst(rect.x+px*unit,rect.y+py*unit)
          touched=d.hit=true
          if(tap) break
        }
      }
      if(touched) this.change('pick')
      return
    }
    const dx=x-d.x,dy=y-d.y
    if(c.task?.gesture==='rinse'||c.task?.gesture==='polish') {
      const r=this.closeup.getBoundingClientRect()
      if(d.x<r.x || d.x>r.right || d.y<r.y || d.y>r.bottom) return
      const rinse=c.task!.gesture==='rinse'
      const fraction=rinse?clamp(dy/(r.height*.33)):clamp(d.travel/(r.width*.62))
      this.closeup.style.setProperty(rinse?'--lift':'--polish',String(fraction))
      if(tap || fraction===1) {
        d.blocked=true
        this.apply(c.current)
      }
      return
    }
    const range=clamp(innerWidth*.071,34,69)
    const hits=this.dots.map(dot=>({dot,distance:pointDistance(dot.x,dot.y,d.x,d.y,x,y)}))
      .filter(h=>h.distance<range).sort((a,b)=>a.distance-b.distance)
    for(const {dot} of hits) {
      if(d.blocked || !c.available(dot.i)) continue
      const g=c.job!.targets[dot.i].gesture
      if(!tap && !matches(g,dx*c.side,dy)) continue
      this.apply(dot.i)
      if(tap || c.needsComb || c.job?.tool==='rub') {d.blocked=true;break}
    }
  }
}
function matches(g:Gesture,back:number,down:number) {
  if(g==='back') return back>15 && back>Math.abs(down)*.52
  if(g==='down') return down>15 && down>Math.abs(back)*.45
  if(g==='lift') return down< -12
  if(g==='wipe') return Math.hypot(back,down)>17
  return false
}
function countBits(mask:number) {
  let n=0
  for(;mask;mask>>=1) n+=mask&1
  return n
}
const stageNumber=(c:Care)=>c.current+1
