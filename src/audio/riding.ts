import type { Sound } from '../sim/ride'
import { clamp } from '../sim/math'
import woodsURL from '../../assets/sound/skog.mp3?url'
import stepsURL from '../../assets/sound/steps.wav?url'
import snortURL from '../../assets/sound/snort.wav?url'

const noise = (context: AudioContext, duration: number, channels=1, decay=0) => {
  const b=context.createBuffer(channels,Math.floor(duration*context.sampleRate),context.sampleRate)
  for(let i=0;i<channels;i++) {
    const data=b.getChannelData(i)
    for(let n=0;n<data.length;n++) data[n]=(Math.random()*2-1)*Math.pow(1-n/data.length,decay)
  }
  return b
}

/** Contact-triggered samples, rather than a gait loop. The short response
 * gives the impacts a timber hall's early reflections and decay. */
export class RidingSound {
  private ctx?: AudioContext
  private master?: GainNode
  private dry?: GainNode
  private air?: GainNode
  private wet?: GainNode
  private birds?: GainNode
  private outdoors=false
  private timber=false
  private hiss?: AudioBuffer
  private steps?: AudioBuffer
  private snort?: AudioBuffer
  private lastStep=0
  private nextSnort=0
  private allowed=true
  private riding=false

  private async sample(url:string) {
    const response=await fetch(url)
    return this.ctx!.decodeAudioData(await response.arrayBuffer())
  }
  enable(on:boolean) {
    this.allowed=on
    if(on) this.unlock()
    if(this.ctx && this.master) this.master.gain.setTargetAtTime(on?0.57:0,this.ctx.currentTime,0.023)
  }
  unlock() {
    if(!this.allowed || typeof AudioContext==='undefined') return
    if(this.ctx) {
      if(this.ctx.state==='suspended') void this.ctx.resume().catch(()=>{})
      return
    }
    const ctx=this.ctx=new AudioContext()
    const master=this.master=ctx.createGain()
    master.gain.value=0.57
    master.connect(ctx.destination)
    const dry=this.dry=ctx.createGain()
    dry.connect(master)
    const reverb=ctx.createConvolver()
    reverb.buffer=noise(ctx,1.31,2,3.8)
    const wet=this.wet=ctx.createGain()
    wet.gain.value=0.224
    dry.connect(reverb).connect(wet).connect(master)
    this.hiss=noise(ctx,2.4)
    const air=ctx.createBufferSource()
    air.loop=true
    air.buffer=this.hiss
    const filter=ctx.createBiquadFilter()
    filter.type='lowpass'
    filter.frequency.value=370
    const gain=this.air=ctx.createGain()
    gain.gain.value=0
    air.connect(filter).connect(gain).connect(master)
    air.start()
    this.sample(stepsURL).then(buf=>{this.steps=buf}).catch(()=>{})
    this.sample(snortURL).then(buf=>{this.snort=buf}).catch(()=>{})
    void ctx.resume().catch(()=>{})
  }
  inArena(on:boolean,outdoors=false) {
    this.riding=on
    this.outdoors=outdoors
    this.timber=false
    const ctx=this.ctx
    if(!ctx || !this.air) return
    this.wet!.gain.setTargetAtTime(outdoors?0:.224,ctx.currentTime,.04)
    if(on && outdoors && this.allowed && !this.birds) {
      // Only fetch the stereo forest loop on the first audible outdoor ride.
      const birds=this.birds=ctx.createGain()
      birds.gain.value=0
      birds.connect(this.master!)
      this.sample(woodsURL).then(buf=>{
        const ambience=ctx.createBufferSource()
        ambience.buffer=buf
        ambience.loop=true
        ambience.connect(birds)
        ambience.start()
      }).catch(()=>{birds.disconnect();this.birds=undefined})
    }
    this.birds?.gain.setTargetAtTime(on && outdoors?.94:0,ctx.currentTime,.13)
    this.air.gain.setTargetAtTime(on?0.029:0,ctx.currentTime,0.136)
    this.nextSnort=ctx.currentTime+3.44+Math.random()*2.9
  }
  private tone(hz:number,end:number,vol:number,duration:number,delay=0,type:OscillatorType='sine') {
    if(!this.allowed || !this.ctx || !this.dry) return
    const ctx=this.ctx
    const now=ctx.currentTime+delay
    const g=ctx.createGain()
    const o=ctx.createOscillator()
    o.type=type
    o.frequency.setValueAtTime(hz,now)
    o.frequency.exponentialRampToValueAtTime(end,now+duration*0.68)
    g.gain.setValueAtTime(0.00001,now)
    g.gain.exponentialRampToValueAtTime(vol,now+Math.min(0.018,duration*0.066))
    g.gain.exponentialRampToValueAtTime(0.00001,now+duration)
    o.connect(g).connect(this.dry)
    o.start(now)
    o.stop(now+duration+0.006)
  }
  private brush(hz:number,vol:number,duration:number,delay=0) {
    if(!this.ctx || !this.hiss) return
    const ctx=this.ctx
    const now=ctx.currentTime+delay
    const g=ctx.createGain()
    const b=ctx.createBufferSource()
    const f=ctx.createBiquadFilter()
    f.type='lowpass'
    f.frequency.value=hz
    b.buffer=this.hiss
    b.connect(f).connect(g).connect(this.dry!)
    g.gain.setValueAtTime(0,now)
    g.gain.linearRampToValueAtTime(vol,now+duration*0.08)
    g.gain.exponentialRampToValueAtTime(0.00001,now+duration)
    b.start(now,Math.random()*0.8,duration)
  }
  private hoof(leg:number,weight:number,delay=0,direction=0) {
    if(!this.ctx || !this.dry) return
    const ctx=this.ctx
    const strength=weight*(leg<2?1:0.843)*(0.91+0.17*Math.random())
    if(this.steps) {
      const index=(this.lastStep+1+Math.floor(Math.random()*7))%8
      this.lastStep=index
      const hoof=ctx.createBufferSource(), gain=ctx.createGain()
      hoof.buffer=this.steps
      hoof.playbackRate.value=0.79+Math.random()*0.198
      gain.gain.value=0.42*strength
      const pan=ctx.createStereoPanner()
      pan.pan.value=direction*.8+(leg%2?0.097:-0.097)
      hoof.connect(gain).connect(pan).connect(this.dry)
      hoof.start(ctx.currentTime+delay,index*0.25,0.248)
    }
    if(this.timber) {
      this.tone(210+leg*6,151,.37*strength,.143,delay,'triangle')
      this.tone(630+leg*11,310,.14*strength,.094,delay)
      this.brush(1940,.24*strength,.045,delay)
      return
    }
    this.tone(140+Math.random()*35,46,0.155*strength,0.146,delay)
    this.brush(460,0.4*strength,0.181,delay)
    this.brush(this.outdoors?3120:2480,(this.outdoors?.17:.118)*strength,0.149+Math.random()*0.13,delay+0.028)
  }
  private breathe(volume:number) {
    if(!this.ctx || !this.dry || !this.snort) return
    const b=this.ctx.createBufferSource()
    b.buffer=this.snort
    b.playbackRate.value=0.818+0.194*Math.random()
    const gain=this.ctx.createGain()
    gain.gain.value=volume
    b.connect(gain).connect(this.dry)
    b.start()
    this.nextSnort=this.ctx.currentTime+14+Math.random()*25
  }
  play(events:Sound[],speed:number,timber=false) {
    this.timber=timber
    if(!this.ctx || !this.air || !this.allowed || !this.riding) return
    this.air.gain.setTargetAtTime(0.026+speed*0.006,this.ctx.currentTime,0.38)
    if(this.ctx.currentTime>this.nextSnort && speed<2) this.breathe(0.23)
    for(const ev of events) {
      switch (ev.type) {
        case 'school':
          this.hoof(ev.leg!,ev.intensity!,0.022,ev.pan)
          break
        case 'step':
          this.hoof(ev.leg!,clamp(0.32+speed*0.118,0.29,1.2),ev.leg!>1?0.016:0)
          break
        case 'lift':
          this.hoof(2,1.08,0.076)
          this.brush(1180,0.195,0.42,0.161)
          break
        case 'land':
          this.hoof(ev.leg!,1.39)
          this.hoof(1-ev.leg!,1.13,0.103)
          this.brush(970,0.25,0.414)
          break
        case 'rail':
          for(const [delay,gain] of [[0,0.5],[0.326,1],[0.49,0.29]]) {
            this.tone(311,283,gain*0.181,0.247,delay,'triangle')
            this.tone(781,740,gain*0.094,0.198,delay)
            this.brush(3654,gain*0.24,0.109,delay)
          }
          break
        case 'refuse':
          this.breathe(0.31)
          this.brush(1121,0.421,0.46)
          break
        case 'stop':
          this.brush(943,0.254,0.366)
          break
        case 'score':
          this.tone(992,992,0.029,0.391)
          this.tone(1486,1486,0.017,0.482,0.05)
      }
    }
  }
  care(sound:'brush'|'pick'|'water'|'buckle'|'hoof'|'cloth'|'clean') {
    if(!this.allowed || !this.ctx) return
    if(sound==='brush'||sound==='clean') {
      this.brush(sound==='brush'?1390:2260,.14,.29)
      this.brush(940,.07,.27,.11)
    } else if(sound==='pick') {
      this.brush(1926,.09,.134)
      this.tone(426,212,.057,.089)
    } else if(sound==='buckle') {
      this.tone(1420,1390,.043,.194)
      this.tone(2022,1920,.021,.236,.065)
      this.brush(1610,.083,.176)
    } else if(sound==='hoof') {
      this.hoof(1,.58)
    } else if(sound==='water') {
      this.brush(2087,.13,.37)
      this.tone(522,781,.038,.129,.054)
      this.tone(686,796,.049,.097,.161)
    } else this.brush(625,.16,.41)
  }
  complete() {
    for(const [i,hz] of [392,494,587.33,784].entries()) this.tone(hz,hz,0.088,1.17,i*0.107)
  }
  tap() {
    this.tone(596,512,0.041,0.095)
    this.tone(888,800,0.019,0.125,0.019)
  }
}
