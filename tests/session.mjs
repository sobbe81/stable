import { chromium, webkit } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

export function browserFor(name) {
  return name==='webkit'?webkit.launch({headless:true}):chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
}

/** Drive a fixed refresh loop from the test, using only the public page,
 * input events and HUD. The standalone game has no debugging API. */
function frameClock() {
  const request=window.requestAnimationFrame.bind(window)
  const cancel=window.cancelAnimationFrame.bind(window)
  // Wait for CSS viewport units to settle on WebKit without advancing the ride.
  window.nextPaint=()=>new Promise(resolve=>request(()=>request(()=>resolve())))
  let id=0,time=1000
  const queue=new Map()
  window.requestAnimationFrame=fn=>{
    if(!['hud','replay','care'].some(id=>document.getElementById(id)?.hidden===false)) return request(fn)
    queue.set(--id,fn)
    return id
  }
  window.cancelAnimationFrame=id=>{
    if(id<0) queue.delete(id)
    else cancel(id)
  }
  window.step=(frames=1,ms=40)=>{
    for(let i=0;i<frames;i++) {
      const tasks=Array.from(queue.values())
      queue.clear()
      time+=ms
      for(const fn of tasks) fn(time)
    }
  }
  window.keyTap=code=>{
    for(const ev of ['keydown','keyup']) document.dispatchEvent(new KeyboardEvent(ev,{code,bubbles:true,cancelable:true}))
  }
}

export async function session(browser,{width=1280,height=720,touch=false,prefix='test',fixed=true,init,options,url=process.env.GAME_URL}={}) {
  await mkdir('test-results',{recursive:true})
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'})
  const issues=[]
  const network=[]
  page.setDefaultTimeout(7500)
  page.on('pageerror',err=>issues.push(err.message.slice(0,440)))
  page.on('console',m=>{ if(m.type()==='error') issues.push(m.text().slice(0,440)) })
  const entry=url||pathToFileURL(resolve('Lindängen.html')).href
  const base=new URL('.',entry).href
  page.on('request',req=>{ if(/^https?:/.test(req.url())&&!req.url().startsWith(base)) network.push(req.url()) })
  page.on('response',res=>{ if(res.status()>=400) issues.push(res.status()+' '+res.url().slice(0,200)) })
  if(fixed) await page.addInitScript(frameClock)
  if(init) await page.addInitScript(init,options)
  await page.goto(entry,{timeout:30000})
  await page.evaluate(()=>document.fonts.ready)
  const shot=async label=>page.screenshot({path:`test-results/${prefix}-${label}.png`})
  const step=(frames=1,ms=40)=>page.evaluate(([f,d])=>window.step(f,d),[frames,ms])
  const text=sel=>page.locator(sel).innerText()
  const by=(command,tail='')=>page.locator(`button[data-do="${command}"]${tail}:visible`).first()
  const press=key=>page.keyboard.press(key)
  const click=async (command,tail='')=>{
    const loc=await page.locator('dialog[open]').count()
      ? page.locator(`dialog[open] button[data-do="${command}"]${tail}:visible`).first()
      : by(command,tail)
    if(touch) await loc.tap()
    else await loc.click()
  }
  const pick=async (mode,index=0)=>{
    await click('mode',`[data-mode="${mode}"]`)
    await click('course')
    await click('pick',`[data-value="${index}"]`)
  }
  const ready=async()=>{
    await page.waitForFunction(()=>!document.getElementById('hud').hidden||document.querySelector('dialog[open][data-panel=error]'),null,{polling:50,timeout:18000})
    assert.equal(await page.locator('#hud').isVisible(),true,issues.join('\n'))
    if(fixed) await step()
  }
  const start=async()=>{await click('start');await ready()}
  const panel=async name=>assert.equal(await page.locator('dialog[open]').getAttribute('data-panel'),name)
  const check=()=>{
    assert.deepEqual(network,[],url?'All requests must stay in the published directory':'Must be fully offline')
    assert.deepEqual(issues,[])
  }
  return {page,issues,network,shot,step,text,by,press,click,pick,ready,start,panel,check}
}

// Check the actual hit targets, including when Safari's address bar takes space.
export async function hitTargets(page,selector) {
  const hidden=await page.locator(selector).evaluateAll(nodes=>nodes.flatMap(node=>{
    const rect=node.getBoundingClientRect()
    if(!rect.width || !rect.height) return []
    const x=rect.x+rect.width/2,y=rect.y+rect.height/2
    const hit=document.elementFromPoint(x,y)
    if(node.contains(hit) && rect.x>=-1 && rect.right<=innerWidth+1 && rect.y>=-1 && rect.bottom<=innerHeight+1) return []
    return [[innerWidth,innerHeight,node.dataset.do||node.dataset.hold,node.dataset.value,Math.round(x),Math.round(y),hit?.className]]
  }))
  assert.deepEqual(hidden,[],'Every visible control must be on screen and tappable: '+JSON.stringify(hidden))
}

export async function resize(page,viewport) {
  await page.setViewportSize(viewport)
  await page.evaluate(()=>window.nextPaint())
}

// Playwright's touchscreen.tap only accepts one finger. Drive real multi-touch
// input through the test browser for gestures that require simultaneous points.
export async function fingers(page) {
  const cdp=await page.context().newCDPSession(page)
  return async (type,...points)=>cdp.send('Input.dispatchTouchEvent',{
    type:'touch'+type,touchPoints:points.map(([x,y],id)=>({x,y,id:id+1})),
  })
}
