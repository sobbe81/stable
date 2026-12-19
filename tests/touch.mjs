import assert from 'node:assert/strict'
import { browserFor, session } from './session.mjs'

const engine=process.argv[2]||'chrome'
const browser=await browserFor(engine)
const phone={width:393,height:692}
const tablet={width:820,height:1030}

// Check the actual hit targets, including when Safari's address bar takes space.
async function hitTargets(page,selector) {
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

async function resize(page,viewport) {
  await page.setViewportSize(viewport)
  await page.evaluate(()=>window.nextPaint())
}

// Playwright's touchscreen.tap only accepts one finger. Drive real multi-touch
// input through the test browser for gestures that require simultaneous points.
async function fingers(page) {
  const cdp=await page.context().newCDPSession(page)
  return async (type,...points)=>cdp.send('Input.dispatchTouchEvent',{
    type:'touch'+type,touchPoints:points.map(([x,y],id)=>({x,y,id:id+1})),
  })
}

async function pinchReplay(ui) {
  const {page,step}=ui
  const send=await fingers(page)
  const seek=()=>page.inputValue('#seek')
  const position=await seek()
  await step(2)
  const frame=()=>page.screenshot({clip:{x:50,y:165,width:290,height:360}})
  const before=await frame()
  await send('Start',[150,340],[240,340])
  await send('Move',[95,340],[295,340])
  await send('End')
  await step(2)
  assert.ok(!before.equals(await frame()),'Two fingers zoom a paused replay')
  assert.equal(await seek(),position)
}

async function lengthen(ui) {
  const {page,step,text,click,panel}=ui
  await ui.pick('free',0)
  await ui.start()
  const send=await fingers(page)
  async function center(selector) {
    const r=await page.locator(selector).boundingBox()
    return [r.x+r.width/2,r.y+r.height/2]
  }
  const gallop=await center('.gears [data-value="3"]')
  const left=await center('[data-hold=left]')
  await send('Start',gallop)
  await step(60,40)
  assert.equal(await text('#speed'),'22,2 km/h')
  await send('Start',gallop,left)
  await step(10,40)
  assert.equal(await page.locator('button.pressed').count(),2)
  await send('End')
  await step(12,40)
  assert.equal(await page.locator('button.pressed').count(),0)
  assert.equal(await text('#speed'),'19,6 km/h')
  await click('pause')
  await click('finish')
  await panel('results')
  await click('home')
  ui.check()
  console.log(engine+' · two-finger camera zoom, simultaneous steering and lengthening OK')
}

async function matrix(ui,selector) {
  const {page,step}=ui
  for(const [width,height] of [[320,486],[375,553],[393,692],[430,805],[568,272],[667,305],[844,326],[852,393],[768,924],[820,1030],[1024,680],[1180,740]]) {
    await resize(page,{width,height})
    await step()
    await hitTargets(page,selector)
  }
  await resize(page,phone)
  await step()
}

async function jumping(ui) {
  const {page,click,step,shot,panel,text}=ui
  await matrix(ui,'#home button')
  await ui.pick('jump')
  await shot('phone-menu')
  await ui.start()
  await matrix(ui,'#hud button:not(.static)')
  await shot('phone-start')
  assert.match(await text('.instruction'),/Tryck för galopp/)
  await click('hint')
  await step(44)
  assert.equal(await text('#gait'),'Galopp')
  let jumps=0
  for(let n=0;n<28;n++) {
    const status=await page.evaluate(()=>{
      for(let i=0;i<35;i++) {
        if(document.querySelector('dialog[open]')) return 'end'
        if(document.querySelector('.touch-action.ready')) return 'jump'
        window.step(1,40)
      }
      return 'wait'
    })
    if(status==='end') break
    if(status!=='jump') continue
    jumps++
    await step(4)
    if(jumps===1) await shot('phone-green')
    await page.locator('.touch-action').tap()
    await step(15)
    if(jumps===1) {
      await shot('phone-jump')
      await resize(page,{width:852,height:337})
      await step(2)
      await shot('phone-rotated')
    }
    if(jumps===3) await resize(page,phone)
  }
  await panel('results')
  assert.equal(jumps,4)
  assert.equal(await text('.final-score'),'0 fel')
  await shot('phone-results')
  await page.locator('.judging button').first().tap()
  await step(18)
  await click('playback')
  await click('camera')
  await step(1)
  await shot('phone-replay')
  if(engine==='chrome') await pinchReplay(ui)
  await click('exit-replay')
  await panel('results')
  // The second course is too high to clear at a trot, even at the right
  // distance. The action button and coaching message must agree.
  await click('next')
  await ui.ready()
  await click('gait','[data-value="2"]')
  const approach=await page.evaluate(()=>{
    let incorrect=false
    for(let i=0;i<120;i++) {
      window.step()
      if(document.querySelector('.touch-action.ready')) incorrect=true
      if(document.querySelector('#score').textContent==='4 fel') return {incorrect,refused:true}
    }
    return {incorrect,refused:false}
  })
  assert.deepEqual(approach,{incorrect:false,refused:true})
  await click('pause')
  await click('leave')
  await click('home')
  ui.check()
  console.log(engine+' · touch only, 12 screen sizes, jumping 0 faults, rotation and replay OK')
}

async function dressage(ui) {
  const {page,click,step,shot,panel,text}=ui
  await resize(page,tablet)
  await ui.pick('dressage')
  await shot('tablet-menu')
  await ui.start()
  await shot('tablet-start')
  let transitions=0,halts=0
  for(let n=0;n<40;n++) {
    const status=await page.evaluate(()=>{
      for(let i=0;i<50;i++) {
        if(document.querySelector('dialog[open]')) return 'end'
        if(document.querySelector('.touch-action.ready')) return 0
        const task=document.getElementById('task').textContent.split(' · ').at(-1)
        const target=['Halt','Skritt','Trav','Galopp'].indexOf(task)
        const gear=Number(document.querySelector('.gears [aria-pressed=true]').dataset.value)
        if(target>=0 && gear!==target) return target
        window.step(1,80)
      }
      return 'wait'
    })
    if(status==='end') break
    if(status==='wait') continue
    if(status===0) {
      halts++
      assert.equal(await page.locator('.touch-action.ready').count(),1)
      await page.locator('.touch-action').tap()
      await step(20,80)
      assert.match(await text('.instruction'),/Stå stilla/)
      if(halts===1) await shot('tablet-halt')
    } else {
      transitions++
      if(transitions===2) await resize(page,{width:1180,height:740})
      await click('gait','[data-value="'+status+'"]')
      await step(12,80)
      if(transitions===2) await shot('tablet-trot')
    }
  }
  await panel('results')
  await shot('tablet-result')
  const score=parseFloat((await text('.final-score')).replace(',','.'))
  assert.ok(halts>0 && transitions>=2 && score>90,'Dressage score: '+score)
  await click('home')
  ui.check()
  console.log(engine+' · touch only, tablet dressage '+score+'%, '+halts+' halts OK')
}

async function lesson(ui) {
  const {click,step,shot,panel,text}=ui
  await ui.pick('free',2)
  await ui.start()
  await click('pause')
  await click('follow')
  await step(60,80)
  assert.match(await text('.instruction'),/Skritt i grupp/)
  await shot('tablet-lesson')
  await click('pause')
  await click('recover')
  await step(22,80)
  assert.equal(await text('#gait'),'Halt')
  await click('pause')
  await click('finish')
  await panel('results')
  await click('home')
  await click('records')
  assert.match(await text('.panel-body'),/0 fel/)
  ui.check()
  console.log(engine+' · touch only, group lesson, recovery and local scores OK')
}

try {
  const ui=await session(browser,{...phone,touch:true,prefix:engine+'-tap'})
  try {
    await jumping(ui)
    await dressage(ui)
    if(engine==='chrome') await lengthen(ui)
    await lesson(ui)
  } catch(e) {
    await ui.shot('error')
    console.error((await ui.text('body')).slice(-390),ui.issues)
    throw e
  }
} finally { await browser.close() }
