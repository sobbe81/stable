import { aidPads,trainingSteps, type Training } from '../sim/aids'
import { horses,halls } from '../sim/stable'
import type { Course } from '../sim/course'
import { clamp } from '../sim/math'
import { gaits } from '../sim/motion'
import { elapsedText, type Frame, type Ride } from '../sim/ride'
import type { Guide } from '../view/guide'
import { cameras } from '../view/camera'
import { circle, emblem, icon, key, must, setText } from './icons'
import { fullButton, soundButton } from './menu'
import { decimal, distance, percent, type Options } from './player'
import { drawPlan } from './map'

function reins() {
  const panel=(side:number,label:string)=>`<div class="aid-side" data-side="${side}" role="group" aria-label="${label}">
    <span>${label}</span>
    ${aidPads.filter(p=>p.side===side).map(p=>`<button data-hold="aid-${p.bit}" aria-label="${p.name}" title="${p.name} (${p.key})">
      ${key(p.key)}<span>${p.bit<4?'Tygel':`<small>Skänkel</small>${p.label}`}</span>
    </button>`).join('')}</div>`
  return `<div class="aid-hud">
    ${panel(1,'Vänster')}${panel(-1,'Höger')}
    <button class="trainer glass" data-do="why" title="Förklara hjälpen">
      <span class="aid-how"><small></small><b></b></span>${icon('help',22)}
    </button>
  </div>`
}

function arrow(id:string,label:string,token:'down'|'up'|'left'|'right') {
  return `<button data-hold="${id}" aria-label="${label}">${icon(token,24)}</button>`
}
export function hud() {
  return `<div id="hud" hidden>
    <div class="edges"></div>
    <button class="mission glass" data-do="plan" title="Visa banskiss" aria-label="Visa banskiss och moment">
      <span class="mission-icon"></span>
      <span class="mission-text"><small class="label" id="exercise"></small><b id="task"></b>
        <span class="scorestrip"><span id="clock"></span><i></i><span id="score"></span></span>
      </span>
      <span class="ticks" aria-hidden="true"></span>
    </button>
    <div class="tools ride-tools">
      ${soundButton}${fullButton}${circle('camera','Byt kamera (C)','camera',21)}${circle('pause','Pausa (Esc)','pause')}
    </div>
    <div id="view-notice" class="glass" hidden></div>
    <div id="pin"><b></b><i></i></div>
    <div id="cue" role="status" aria-live="polite" hidden></div>
    <div class="speedometer glass">
      <div class="pace"><span id="gait"></span><span id="speed"></span></div>
      <div class="gears">
        ${gaits.map((name,i)=>`<button data-do="gait" data-hold="${i}" data-value="${i}" aria-label="${name}" title="${name} (${i})">${i}</button>`).join('')}
      </div>
    </div>
    <button class="mini glass" data-do="plan" aria-label="Visa större banskiss" title="Banskiss">
      <canvas width="264" height="440" id="mini"></canvas>
    </button>
    <button id="helper" class="glass" data-do="hint" hidden>
      <span id="guide-note"></span>
      <span class="message"><span class="instruction"></span><b class="guide-value"></b></span>
      <span id="meter" hidden><span class="zone"></span><i></i></span>
    </button>
    <div id="touch">
      <div class="steer">${arrow('left','Sväng vänster','left')}${arrow('right','Sväng höger','right')}</div>
      <div class="pace-buttons">${arrow('faster','Öka gångart','up')}${arrow('slower','Minska gångart','down')}</div>
      <button class="touch-action" data-hold="action">Hoppa</button>
    </div>
    ${reins()}
    ${circle('hud','Visa information','eye')}
  </div>
  <div id="replay" hidden>
    <div class="edges"></div>
    <div class="replay-title"><small class="label">Repris</small><span></span></div>
    <div class="tools ride-tools">${circle('camera','Byt kamera (C)','camera',21)}${circle('exit-replay','Till resultatet','close')}</div>
    <div id="replay-step" class="glass" hidden><b></b><small></small></div>
    <div class="playback glass">
      ${circle('playback','Pausa repris','pause',18)}
      <span id="replay-now"></span>
      <input id="seek" aria-label="Tid i repris" title="Dra för att spola. I paus kan du stega en bild i taget med ← och →." type="range" min="0" step="any" value="0">
      <span id="replay-total"></span>
      <button class="replay-rate" data-do="rate">1×</button>
    </div>
  </div>`
}
export type HintAction='none'|'recover'|'walk'|'canter'|'jump'|'set'|'halt'|'follow'|'match'
const aOrB=(n:number,all:number)=> `${Math.min(n+1,all)} av ${all}`
export class Hud {
  readonly root=must('#hud')
  readonly replay=must('#replay')
  readonly seek=must<HTMLInputElement>('#seek')
  private mini=must<HTMLCanvasElement>('#mini')
  private miniBox=must('.mini')
  private clock=must('#clock')
  private score=must('#score')
  private task=must('#task')
  private ticks=must('.ticks')
  private exercise=must('#exercise')
  private gait=must('#gait')
  private speed=must('#speed')
  private gears=Array.from(document.querySelectorAll<HTMLButtonElement>('.gears button'))
  private pin=must('#pin')
  private pinText=must('#pin b')
  private view=must('#view-notice')
  private cue=must('#cue')
  private helper=must('#helper')
  private sub=must('#guide-note')
  private text=must('.instruction')
  private value=must('.guide-value')
  private meter=must('#meter')
  private zone=must('#meter .zone')
  private dot=must('#meter i')
  private action=must('.touch-action')
  private previousHint=''
  private previousStep=-1
  private lastMap=-1
  private cursor=-1
  private messageUntil=0
  private aidButtons=aidPads.map(p=>must('[data-hold="aid-'+p.bit+'"]'))
  private trainer=must('.trainer')
  private phase=must('.trainer small')
  private prompt=must('.trainer b')
  private replayStep=must('#replay-step')
  private atStep=must('#replay-step b')
  private applied=must('#replay-step small')
  private replayTime=must('#replay-now')
  private playButton=must('[data-do=playback]')
  private rateButton=must('[data-do=rate]')
  hint:HintAction='none'

  configure(course:Course,opt:Options) {
    this.root.classList.toggle('has-touch',opt.touch)
    this.root.classList.remove('hidden-hud')
    this.root.dataset.mode=course.mode
    this.miniBox.hidden=!opt.map
    this.previousStep=this.cursor=this.lastMap=-1
    this.view.hidden=true
    this.messageUntil=0
    const count=course.drill?trainingSteps(course).length:Math.max(course.figures.length,course.mode==='jump'?course.fences.length:0)
    must('.mission-icon').innerHTML=emblem(course.mode)
    this.ticks.innerHTML='<i></i>'.repeat(count)
    this.ticks.hidden=!count
    setText(this.action,course.mode==='dressage'?'Halt':'Hoppa')
    this.action.classList.remove('ready')
  }
  cameraName(mode:number) {
    this.messageUntil=performance.now()+1550
    setText(this.view,cameras[mode])
    this.view.hidden=false
  }
  toggle() {
    this.root.classList.toggle('hidden-hud')
  }
  get visible() {return !this.root.classList.contains('hidden-hud')}
  private instruction(action:HintAction,main:string,value='',note='',tone='plain') {
    this.hint=action
    this.helper.hidden=false
    if(this.helper.dataset.tone!==tone) this.helper.dataset.tone=tone
    if(main!==this.previousHint) {
      this.text.innerHTML=main
      this.previousHint=main
    }
    setText(this.value,value)
    this.value.hidden=!value
    setText(this.sub,note)
    this.sub.hidden=!note
    this.helper.classList.toggle('static',action==='none')
  }
  private instructions(ride:Ride,opt:Options) {
    const s=ride.state
    const {course,guided,figure}=ride
    const {mode}=course
    const touch=opt.touch
    const show=(action:HintAction,main:string,value='',note='',tone='plain')=>this.instruction(action,main,value,note,tone)
    const lost=ride.deviated>2.95 && !ride.overJump && !ride.recovering
    const reset=touch?'Till ridvägen':key('G')+' Till ridvägen'
    const jump=touch?'Hoppa nu':key('Mellanslag')+' Hoppa nu'
    this.meter.hidden=true
    this.hint='none'
    this.helper.hidden=true
    if(ride.training) return this.teach(ride.training)
    if(!opt.hints || ride.finishing || ride.recovering) return
    if(ride.school) {
      const {following,close,target}=ride.school
      if(close && ride.target>target) return show('match','Håll avstånd',gaits[target],'','suggest')
      if(close && s.speed<.24 && ride.target>0) return show('none','Lämna plats','',touch?'Sväng åt sidan':'Sväng med ← eller →')
      if(!following && !ride.target && s.speed<.2) {
        return show('follow',touch?'Följ gruppen':key('F')+' Följ gruppen','',touch?'Eller styr själv med pilarna':'Eller rid fritt med pilarna')
      }
      if(following) {
        if(ride.target!==target) return show('match',(touch?'':key(String(target))+' ')+(target===1?'Sakta av till skritt':'Kom fram i trav'),'','Följ gruppen','suggest')
        return show('follow',gaits[target]+' i grupp','','Styr för att lämna spåret')
      }
    }
    if(lost) return show('recover',reset,'','Utanför spåret')
    if(ride.stopAtX && figure) {
      const remaining=figure.seconds-ride.hold
      if(ride.target!==0) return show('halt',touch?'Gör halt':key('X')+' Gör halt','','Stanna vid X','ready')
      if(Math.hypot(s.x,s.z)>1.65 && s.speed<0.17) return show('recover',reset,'','Stanna närmare X')
      return show('none','Stå stilla',decimal(remaining)+' s','Halt vid X','ready')
    }
    const assist=guided?'Styrhjälp på':touch?'Styr med pilarna':`Styr med ← och →`
    if(figure) {
      const left=Math.max(0,figure.to-s.progress)
      const next=course.figures[s.stage+1]
      const haltSoon=next?.gait===0 && left<Math.max(1.02,s.speed*s.speed/11.9+0.69)
      const correct=ride.target===figure.gait
      if(haltSoon) return show('halt',touch?'Gör halt':key('X')+' Gör halt',decimal(left)+' m','Stanna vid X','ready')
      const ahead=next && left<Math.max(3,s.speed*2.15)
      const main=(touch||correct?'':key(String(figure.gait))+' ')+gaits[figure.gait]+' · '+figure.letter
      const upper=ride.time<2.1 ? assist : ahead? `Sedan ${gaits[next.gait].toLowerCase()} vid ${figure.letter.slice(-1)}`:figure.name
      return show('set',main,Math.ceil(left)+' m',upper,correct?'plain':'suggest')
    }
    if(!ride.target && s.speed<0.55) {
      if(mode==='free') return show('walk',touch?'Tryck för skritt':key('↑')+' Börja skritta','',assist)
      return show('canter',touch?'Tryck för galopp':key('3')+' Fatta galopp','',assist)
    }
    if(ride.overJump || ride.preparing) {
      if(ride.preparing) show('none','Klar för avsprång','','','ready')
      return
    }
    const a=ride.approach
    if(!a || mode==='free' && !a.aligned) return
    const remain=mode==='jump' ? Math.max(0,a.fence.s-s.progress) : a.distance
    const direct=a.aligned && a.distance>0 && a.distance<remain+2.86 && Math.abs(a.distance-remain)<3.15
    const meters=direct?a.distance:remain
    const dist=meters>8?Math.ceil(meters)+' m':decimal(meters)+' m'
    if(ride.target<2 || (a.fence.height>0.71 && (ride.target===2 || a.ready && s.speed<4.2))) {
      return show('canter',touch?'Öka till galopp':key('3')+' Öka till galopp',dist,'','suggest')
    }
    if(meters>13 || !direct) {
      if(remain<6.2) return show('none','Sikta mot mitten',dist,'','suggest')
      return show('none',`Hinder ${a.fence.number}`,dist)
    }
    if(a.ready) show('jump',jump,dist,'','ready')
    else if(a.distance<a.latest) show('none','För sent',dist,'','late')
    else show('none',touch?'Förbered språnget':key('Mellanslag')+' Hoppa på grönt',dist)
    this.meter.hidden=false
    const unit=100/Math.max(10,a.earliest+2)
    this.zone.style.left=(100-a.earliest*unit)+'%'
    this.zone.style.width=(a.earliest-a.latest)*unit+'%'
    this.dot.style.left=clamp(100-a.distance*unit,0,100)+'%'
  }
  private teach(t:Training) {
    const {required,active,current,releasing,coach,accepted}=t
    const cue=!current?'Klar':accepted?'Rätt hjälp':releasing?'Ge efter':required?'Nu':t.left>.01?'Om '+decimal(t.left)+' m':'Följ med'
    const main=!current?'Låt hästen stå stilla':accepted?'Mjukna och följ med':releasing?'Släpp trycket':coach?current.how:current.title
    const sub=releasing?'Mjukna i hand och skänkel':required?coach?'Tryck kort där det lyser':'Välj hjälp':accepted?'Invänta svaret':'Förbered'
    setText(this.phase,current?cue+' · '+sub:'Passet är klart')
    setText(this.prompt,main)
    this.trainer.classList.toggle('now',!!required)
    this.trainer.classList.toggle('release',releasing)
    for(const [i,p] of aidPads.entries()) {
      const btn=this.aidButtons[i]
      const down=!!(p.bit&active)
      btn.classList.toggle('needed',coach && !!(required&p.bit))
      btn.classList.toggle('applied',down)
      btn.classList.toggle('incorrect',down && t.ride.state.signalStep===t.ride.state.stage && !(p.bit&(current?.mask??0)))
      if(btn.getAttribute('aria-pressed')!==String(down)) btn.setAttribute('aria-pressed',String(down))
    }
  }
  update(ride:Ride,marker:Guide['marker'],opt:Options) {
    const {state:s,course,figure}=ride
    const {mode}=course
    if(performance.now()>this.messageUntil) this.view.hidden=true
    if(this.previousStep!==s.stage) {
      this.previousStep=s.stage
      setText(this.exercise,ride.training?course.name+' · '+aOrB(s.stage,ride.training.steps.length):mode==='dressage'?`Moment ${aOrB(s.stage,course.figures.length)}`:mode==='jump'?course.name:'Fri ridning')
      setText(this.task,ride.training?ride.training.current?.title??'Halt':mode==='jump'?ride.finishing?'I mål':`Hinder ${aOrB(s.stage,course.fences.length)}`:
        mode==='dressage'?figure?`${figure.letter} · ${gaits[figure.gait]}`:'I mål':course.name)
      Array.from(this.ticks.children).forEach((e,i)=>e.className=i<s.stage?'finished':i===s.stage?'active':'')
    }
    setText(this.clock,ride.training?gaits[ride.gait]:mode==='free'?distance(s.distance):elapsedText(s.elapsed))
    setText(this.score,ride.training?horses[ride.mount].name+' · '+halls[course.hall!].name:mode==='jump'?`${s.faults} fel`:mode==='dressage'?s.stage?percent(ride.score):'– %':`${ride.jumpCount} språng`)
    setText(this.gait,gaits[ride.gait])
    setText(this.speed,decimal(s.speed*3.6)+' km/h')
    if(this.cursor!==ride.target) {
      this.cursor=ride.target
      this.gears.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===ride.target)))
    }
    const {feedback}=ride
    this.cue.hidden=feedback.until<=s.time
    if(!this.cue.hidden) {
      setText(this.cue,feedback.text)
      if(this.cue.dataset.tone!==feedback.tone) this.cue.dataset.tone=feedback.tone
    }
    this.pin.hidden=marker.alpha<0.04
    if(!this.pin.hidden) {
      setText(this.pinText,marker.text)
      this.pin.style.transform=`translate3d(${marker.x}px,${marker.y}px,0) translate(-50%,-100%)`
      this.pin.style.opacity=String(marker.alpha)
    }
    if(!ride.training && opt.map && s.time-this.lastMap>=0.054) {
      drawPlan(this.mini,course,s,opt.line,ride.school?.group)
      this.lastMap=s.time
    }
    this.instructions(ride,opt)
    this.action.classList.toggle('ready',this.hint==='jump'||this.hint==='halt')
  }
  replayStart(ride:Ride) {
    this.replay.hidden=false
    this.replayStep.hidden=!ride.training
    const duration=(ride.recording.length-1)/30
    setText(must('.replay-title span'),ride.course.name)
    setText(must('#replay-total'),elapsedText(duration))
    this.seek.max=String(duration)
    this.seek.value='0'
  }
  playback(position:number,playing:boolean,rate:number,t:Training|undefined,frame:Frame) {
    if(t) {
      const {signals,signalStep,stage}=frame
      const task=t.steps[signals?signalStep:stage]
      const contact=aidPads.filter(p=>p.bit&signals).map(p=>p.name).join(' + ')
      setText(this.atStep,task?.title??'Halt')
      setText(this.applied,contact||task?.how||'Mjuk kontakt')
      const tone=signals?signals&~(task?.mask??0)?'wrong':'press':'wait'
      if(this.replayStep.dataset.tone!==tone) this.replayStep.dataset.tone=tone
    }
    this.seek.value=String(position)
    setText(this.replayTime,elapsedText(position))
    setText(this.rateButton,decimal(rate,rate===1?0:1)+'×')
    if(this.playButton.dataset.playing!==String(playing)) {
      this.playButton.dataset.playing=String(playing)
      this.playButton.innerHTML=icon(playing?'pause':'play',18)
      this.playButton.title=playing?'Pausa repris':'Spela repris'
      this.playButton.setAttribute('aria-label',this.playButton.title)
    }
  }
}
