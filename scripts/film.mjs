// Optional offline capture of normal player input. Run after building the HTML.
// Frames come from the game canvas + HUD, audio from its Web Audio graph.
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { browserFor, session } from '../tests/session.mjs'

const clips=[
  // mode, level, camera, skip, frames, show HUD, evening, time scale
  ['jump',1,1,0,117,true],
  ['jump',1,3,3.9,75,false],
  ['dressage',2,0,30.9,123,true],
  ['dressage',1,1,40.5,118,false],
  ['free',2,2,11.4,135,false,true],
  ['jump',2,0,8.75,119,true],
  ['jump',2,1,15.59,121,false,false,.54],
]
const preview=process.argv.includes('--proof')
const fps=30
const width=preview?960:1920,height=width*9/16
const browser=await browserFor('chrome')
const base=await mkdtemp(join(tmpdir(),'lindangen-film-'))

function prepare([mode,level,camera,skip,frames,hud,evening=false]) {
  const options={sound:false,camera,mode,quality:'high',evening,line:hud,selected:{[mode]:level}}
  localStorage.setItem('lindangen.ridklubb.v1',JSON.stringify({options}))
  let now=0
  window.AudioContext=class extends OfflineAudioContext {
    constructor() {
      super(2,Math.round(frames/30*48000),48000)
      window.ridingAudio=this
      window.decoded=0
    }
    get currentTime() {return now}
    resume() {return Promise.resolve()}
    async decodeAudioData(data) {
      const buffer=await super.decodeAudioData(data)
      window.decoded++
      return buffer
    }
  }
  window.frameAt=(index,ms)=>{
    now=Math.max(0,index)/30
    const action=window.keyTap
    const task=document.getElementById('task')
    const gear=+document.querySelector('.gears [aria-pressed=true]').dataset.value
    if(mode==='jump') {
      if(!gear) action('Digit3')
      const helper=document.getElementById('helper')
      const distance=parseFloat(document.querySelector('.guide-value').textContent.replace(',','.'))
      if(helper.dataset.tone==='ready' && !helper.hidden && /Hoppa nu/.test(helper.textContent) && distance<=3.35) action('Space')
    }
    if(mode==='dressage') {
      const target=['Halt','Skritt','Trav','Galopp'].indexOf(task.textContent.split(' · ').at(-1))
      if(target>=0 && gear!==target) action('Digit'+target)
    }
    if(mode==='free' && !gear) action('KeyF')
    if(mode==='free' && gear===1 && document.querySelector('.instruction').textContent.includes('trav')) action('Digit2')
    window.step(1,ms)
  }
  window.renderAudio=async()=>{
    const audio=await window.ridingAudio.startRendering()
    const left=audio.getChannelData(0),right=audio.getChannelData(1)
    const raw=new Int16Array(left.length*2)
    for(let i=0;i<left.length;i++) {
      const env=Math.min(i/480,(left.length-1-i)/1200,1)*31700
      raw[i*2]=Math.max(-32766,Math.min(32766,Math.round(left[i]*env)))
      raw[i*2+1]=Math.max(-32766,Math.min(32766,Math.round(right[i]*env)))
    }
    const bytes=new Uint8Array(raw.buffer)
    let chars=''
    for(let n=0;n<bytes.length;n+=32768) chars+=String.fromCharCode(...bytes.slice(n,n+32768))
    return btoa(chars)
  }
}
try {
  const list=[]
  for(const [index,clip] of clips.entries()) {
    const [mode,level,camera,skip,frames,hud,evening,rate=1]=clip
    console.log(`${index+1}/${clips.length} · ${mode} ${level+1}, camera ${camera+1}, ${evening?'evening':'day'}`)
    const ui=await session(browser,{width,height,init:prepare,options:clip,prefix:'film-'+index})
    const {page,shot}=ui
    await ui.start()
    await page.evaluate(async skip=>{
      const n=Math.round(skip*10)
      for(let i=0;i<n;i++) {
        window.frameAt(-1,skip*1000/n)
        if(i%35===0) await new Promise(resolve=>setTimeout(resolve,1))
      }
    },skip)
    await ui.click('sound')
    await page.waitForFunction(()=>window.decoded>=2,undefined,{polling:25})
    if(!hud) await ui.press('h')
    await page.mouse.move(8,8)
    const name=join(base,String(index))
    const video=preview?null:spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe',
      '-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-vf',
      'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
      '-c:v','libx264','-preset','medium','-crf','20','-maxrate','12500k','-bufsize','18000k',
      '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
      name+'.mp4'],{stdio:['pipe','ignore','inherit']})
    const finished=video?once(video,'exit'):null
    for(let i=0;i<frames;i++) {
      await page.evaluate(([i,dt])=>window.frameAt(i,dt),[i,1000/fps*rate])
      if(preview) {
        if([0,Math.floor(frames*.33),Math.floor(frames*.66),frames-1].includes(i)) await shot(String(i).padStart(3,'0'))
      } else {
        const image=await page.screenshot({type:'jpeg',quality:96})
        if(!video.stdin.write(image)) await once(video.stdin,'drain')
      }
    }
    if(video) {
      video.stdin.end()
      const [code]=await finished
      if(code!==0) throw Error('Encoding failed')
    }
    const pcm=Buffer.from(await page.evaluate(()=>window.renderAudio()),'base64')
    if(pcm.every(v=>v===0)) throw Error('Silent audio')
    const faults=await ui.text('#score')
    if(mode==='jump' && faults!=='0 fel') throw Error('Failed jump '+faults)
    ui.check()
    await page.close()
    if(preview) continue
    await writeFile(name+'.pcm',pcm)
    list.push(`file '${name}.mp4'`)
  }
  if(!preview) {
    await writeFile(join(base,'list.txt'),list.join('\n'))
    const sound='concat:'+clips.map((_,i)=>join(base,String(i)+'.pcm')).join('|')
    execFileSync('ffmpeg',['-loglevel','error','-y','-f','concat','-safe','0','-i',join(base,'list.txt'),'-f','s16le',
      '-ar','48000','-ac','2','-i',sound,'-c:v','copy','-c:a','aac','-b:a','192k','-af','volume=13dB,alimiter=limit=0.82:level=false:latency=true',
      '-movflags','+faststart','-metadata','title=Lindängen · Ridklubb','Lindängen.mp4'])
  }
} finally {
  await browser.close()
  await rm(base,{recursive:true,force:true})
}
