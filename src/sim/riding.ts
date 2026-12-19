import type { Ride } from './ride'
import type { Gait } from './motion'
import { clamp, damp, smooth, angleDiff } from './math'
import { aidWindow, applyContact, canterMask, legs, rein, reins, sideOf } from './signals'
import { opposite,sideName,type Direction } from './stable'

export type Response='flex'|'turn'|'move'|'guard'|'halt'|'slow'|'drive'|'extend'|'balance'|'gallop'|'jump'|'bend'|'wrong'|''

/** Live aids never freeze the horse. A tap can be paired after release,
 * while a sustained unilateral contact becomes continuous steering.
 * All clocks use simulation time, including in replays and on slow phones. */
export class RidingAids {
  private held=0
  private first=0
  private inTransit=false
  private grace=0
  private duration=0
  private chord=0
  private flash=0
  private pulse=0
  private lastBrake=-Infinity
  private oldGait:Gait=0
  private oldLead:Direction|0=0
  private support=0
  private yieldSide=0
  private bend=0
  private shape=0
  private helped:Direction|0=0
  private pendingCorner:Direction|0=0
  private lastTurn:Direction|0=0
  private turnUntil=0
  private lengthen=0
  private check=0
  private contactTime=0
  private previous:Response=''
  lead:Direction|0=0
  steering=0
  shift=0
  constructor(readonly ride:Ride) {}
  get active() {
    const {useReins,steering,extend}=this.ride
    const keys=useReins && !this.blocked ? (steering?rein(steering):0)|(extend?legs:0):0
    return this.held | (this.pulse>0?this.flash:0) | keys
  }
  private get holdStart() {return this.ride.extraTime?.34:.22}
  get pending() {return this.duration<this.holdStart ? this.first:0}
  get remaining() {return this.pending && !this.held?clamp(this.grace/aidWindow(this.ride.extraTime)):0}
  get prolong() {return this.lengthen>0}
  get balancing() {return this.check}
  get effect():Response {return this.contactTime>0?this.previous:''}
  get yielding() {return !!this.shift}
  get turning() {return !!this.steering}
  get sustained() {
    // When one thumb leaves a chord, the other may lag behind a little.
    // Releasing either rein ends the continuous request to slow down.
    if(this.chord && this.held!==this.chord) return 0
    return this.held && this.duration>=this.holdStart ? this.held:0
  }
  get shaping() {return this.support>0 && !!this.shape}
  get corner():Direction|0 {
    const {state:s,guided,course,school}=this.ride
    if(s.speed<.55 || this.blocked) return 0
    if(!guided && !school?.following) return s.time<this.turnUntil?this.lastTurn:0
    const track=course.track
    const angle=guided?angleDiff(track.at(s.progress+Math.max(2.3,.96*s.speed)).heading,track.at(s.progress).heading):s.turnRate
    return Math.abs(angle)>.14?angle>0?1:-1:0
  }
  get cornerTip() {
    const {state:s,guided,figure,fence,gait,target}=this.ride
    if(!guided || target!==gait || !target || this.shaping || this.helped || this.prolong) return 0
    // Changes of gait and take-off cues always take priority over shaping.
    if(figure && figure.to-s.progress<=Math.max(3,2.13*s.speed)) return 0
    if(fence && fence.s-s.progress<14) return 0
    return this.pendingCorner||this.corner
  }
  get recommendedLead():Direction {
    const {figure,course,state:s}=this.ride
    if(figure?.lead) return figure.lead
    if(course.mode==='jump') {
      // The first bend often lies two fences away. Look past the straight.
      for(let d=2;d<36 && s.progress+d<course.track.length;d+=2) {
        const angle=angleDiff(course.track.at(s.progress+d).heading,course.track.at(s.progress).heading)
        if(Math.abs(angle)>.14) return angle>0?1:-1
      }
    }
    return s.turnRate<-.035?-1:s.turnRate>.035?1:s.lead<0?-1:1
  }
  private get blocked() {
    const r=this.ride
    return r.finishing || r.recovering || r.overJump || !!r.training
  }
  /** Short pulse keeps a quick tap visible to the skeleton and the replay
   * even when both DOM events arrive during the same animation frame. */
  private animate(mask:number,what:Response,seconds=.39) {
    this.flash=mask
    this.pulse=seconds
    this.previous=what
    this.contactTime=seconds+.32
  }
  private clearGesture() {
    this.inTransit=false
    this.pendingCorner=0
    this.first=this.held=this.chord=this.grace=this.duration=0
  }
  cancel(reset=false) {
    this.clearGesture()
    this.steering=this.shift=this.yieldSide=this.bend=this.support=this.shape=0
    this.helped=this.lastTurn=this.turnUntil=0
    this.check=this.pulse=this.contactTime=this.lengthen=this.flash=0
    this.lastBrake=-Infinity
    const s=this.ride.state
    s.signals=0
    s.response=''
    if(reset) {
      this.lead=0
      s.handL=s.handR=s.legL=s.legR=s.backL=s.backR=s.lateral=s.flexion=0
    }
  }
  press(bit:number) {
    if(this.blocked || this.held&bit || ![1,2,4,8,16,32,legs,reins].includes(bit)) return
    // The central paired buttons are the same two contacts in one touch.
    if(bit===reins || bit===legs) {
      this.clearGesture()
      this.held=bit
      this.combine(bit)
      return
    }
    if(this.chord && this.held) return
    if(this.first && this.first!==bit) {
      const pair=this.first|bit
      const sameCalf=pair===20 || pair===40
      if(!sameCalf) {
        this.held|=bit
        this.combine(pair)
        return
      }
      // Moving a calf from the girth to the back replaces its position.
      this.held=0
    }
    this.inTransit=false
    this.support=0
    // Keep the meaning of the first touch when the horse leaves a bend
    // before a one-finger rider has placed the second aid.
    this.pendingCorner=this.corner
    this.first=this.held=bit
    this.duration=0
    this.chord=0
    this.grace=aidWindow(this.ride.extraTime)
    this.animate(bit,bit&reins?'flex':bit&48?'guard':'',.29)
  }
  /** A finger crossing the screen is choosing a second aid, not asking
   * for a sustained turn. Start the hold clock anew on returning. */
  glide(bit:number,moving:boolean) {
    if(this.first!==bit || this.held!==bit) return
    this.inTransit=moving
    if(moving) this.duration=0
  }
  release(bit:number) {
    if(!(bit&this.held)) return
    this.held&=~bit
    if(this.held) return
    if(this.chord || this.duration>=this.holdStart) this.clearGesture()
    else this.grace=aidWindow(this.ride.extraTime)
  }
  /** A hint, one-finger slide and real key chord all use the same commands. */
  tap(mask:number) {
    if(this.blocked) return
    this.held=0
    this.combine(mask)
    this.clearGesture()
  }
  /** Number and arrow shortcuts retain the same visible hand and leg
   * cues as the touch controls. The number keys can select a gait directly. */
  selectGait(gait:Gait) {
    if(this.blocked) return
    if(!gait) return this.stop()
    const r=this.ride
    this.clearGesture()
    this.support=this.lengthen=0
    this.lastBrake=-Infinity
    if(gait===3) {
      this.lead=this.recommendedLead
      this.animate(canterMask(this.lead),'gallop',.52)
    } else if(gait<r.target) this.animate(reins,'slow')
    else this.animate(legs,'drive')
    r.request(gait)
  }
  stop() {
    if(this.blocked) return
    this.cancel()
    this.animate(reins,'halt')
    this.ride.request(0,true)
  }
  takeoff() {
    this.cancel()
    this.animate(legs,'jump',.24)
    this.ride.state.lateral=0
  }
  private combine(mask:number) {
    this.inTransit=false
    const pendingCorner=this.pendingCorner
    this.pendingCorner=0
    this.first=this.duration=this.grace=0
    this.chord=mask
    const r=this.ride,s=r.state
    this.support=this.yieldSide=this.bend=this.shape=0
    if(mask===reins) {
      this.oldGait=r.target
      this.oldLead=this.lead
      this.lastBrake=s.time
      this.lengthen=0
      const halt=r.target<=1 || r.atHaltCue
      this.animate(mask,halt?'halt':'slow')
      r.request(halt?0:(r.target-1) as Gait,halt)
      return
    }
    if(mask===legs) {
      if(s.time-this.lastBrake<(r.extraTime?1.12:.68) && this.oldGait>=2 && r.target<this.oldGait && !r.atHaltCue) {
        // A short check followed by renewed impulsion keeps the gait.
        this.animate(reins|legs,'balance')
        this.check=1
        r.request(this.oldGait)
        this.lead=this.oldLead
        r.cue('Halvhalt · Behåll takten','good',1.04)
      } else if(r.target<2) {
        this.animate(mask,'drive')
        r.request((r.target+1) as Gait)
      } else {
        this.animate(mask,'extend')
        this.lengthen=1.48
      }
      this.lastBrake=-Infinity
      return
    }
    this.lastBrake=-Infinity
    if(mask===canterMask(1) || mask===canterMask(-1)) {
      if(!r.target) {
        this.animate(mask,'wrong')
        r.cue('Börja i skritt med båda skänklarna','note',1.7)
        return
      }
      const side=mask===canterMask(1)?1:-1
      if(r.gait===3 && side!==s.lead) {
        this.animate(mask,'wrong')
        r.cue('Bryt av till trav innan du byter galopp','note',1.75)
        return
      }
      this.lengthen=0
      this.lead=side
      this.animate(mask,'gallop',.52)
      r.request(3)
      if(r.figure?.lead && r.figure.lead!==side) {
        r.cue('Fel galopp · Bryt av till trav och fatta '+sideName(r.figure.lead),'fault',2.45)
      } else r.cue(side===1?'Vänster galopp':'Höger galopp','good',1.06)
      return
    }
    if(mask&reins && mask&legs) {
      const inside=sideOf(mask&legs)
      const sameSide=!!(mask&rein(inside))
      // On an assisted corner the outside hand steadies the shoulder.
      // On the straight the same pair supports a leg yield.
      const corner=pendingCorner===inside || this.corner===inside
      if(sameSide || corner || r.target===3) {
        this.animate(mask,'bend')
        this.support=corner?1.18:.73
        if(corner) {
          this.helped=inside
          this.shape=inside
        }
        if(!corner || !r.guided && !r.school?.following) this.bend=inside
      } else {
        this.startYield(inside,mask)
      }
      return
    }
    if(mask&reins && mask&48) {
      this.animate(mask,'bend')
      this.bend=sideOf(mask&reins)
      this.support=.61
      return
    }
    this.animate(mask,'wrong')
    r.cue('Låt ena skänkeln vara vid gjorden','note',1.5)
  }
  private startYield(inside:Direction,mask:number) {
    const r=this.ride
    if(r.target!==1 && r.target!==2) {
      this.animate(mask,'wrong')
      r.cue('Öva sidvärts i skritt eller trav')
      return
    }
    this.animate(mask,'move',.55)
    this.yieldSide=opposite(inside)
    this.support=1.23
  }
  update(dt:number) {
    const r=this.ride,s=r.state
    this.pulse=Math.max(0,this.pulse-dt)
    this.contactTime=Math.max(0,this.contactTime-dt)
    this.lengthen=Math.max(0,this.lengthen-dt)
    this.check=damp(this.check,0,2.1,dt)
    this.support=Math.max(0,this.support-dt)
    if(this.held) {
      // The outside calf alone prepares a departure and never steers.
      if(!this.inTransit && !(this.first&48)) this.duration+=dt
    }
    else if(this.first) {
      this.grace-=dt
      if(this.grace<=0) this.clearGesture()
    }
    const blocked=this.blocked
    const held=this.sustained
    if(held===reins && this.duration>=.69 && r.target>0) this.stop()
    if(held===legs && this.duration>=.4 && r.target>0) this.lengthen=.32
    if(this.chord && held && held&legs && held&reins) this.support=Math.max(.31,this.support)
    if(this.helped && this.corner!==this.helped) this.helped=0
    const single=!blocked && held && !this.chord ? this.held:0
    const keyTurn=!blocked && r.useReins && r.steering
    const turn=keyTurn?(keyTurn>0?1:-1):single&reins ? sideOf(single):0
    const pressure=keyTurn?1:smooth(this.holdStart,this.holdStart+.18,this.duration)
    if(turn && pressure>.4) {
      this.lastTurn=turn
      this.turnUntil=s.time+.65
    }
    this.steering=blocked?0:turn?turn*pressure:this.support>0?this.bend*.68:0
    const move=single&legs ? -sideOf(single)*pressure:this.support>0?this.yieldSide:0
    this.shift=!blocked && !r.preparing && (r.target===1 || r.target===2)?move:0
    if(turn || this.shift) {
      this.previous=turn?'turn':'move'
      this.contactTime=.26
    }
    const contact=this.active
    const flex=(contact&reins)===reins ? 0 : contact&reins?sideOf(contact&reins)*.59:0
    const soften=this.turning?this.steering*.74:this.shift?-this.shift*.81:
      this.shaping?this.shape*.8:this.effect==='gallop'?this.lead*.72:flex
    s.flexion=damp(s.flexion,blocked?0:soften,10,dt)
    s.signals=contact
    s.response=this.effect
    applyContact(s,contact,dt,this.shaping?-this.shape:0)
  }
}
