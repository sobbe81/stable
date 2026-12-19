import assert from 'node:assert/strict'
import { browserFor, session, hitTargets, resize, fingers } from './session.mjs'

const engine=process.argv[2]||'chrome'
const browser=await browserFor(engine)
const phone={width:390,height:694}
const tablet={width:820,height:1030}
const sizes=[[320,486],[375,553],[390,694],[430,805],[568,272],[667,305],[844,326],[852,393],[768,924],[820,1030],[1024,680],[1180,740]]
const pad=(ui,n)=>ui.page.locator('[data-hold="aid-'+n+'"]')
const controls='#hud button:not(.static)'
const needed=ui=>ui.page.locator('.aid-side .needed').evaluateAll(nodes=>nodes.reduce((n,b)=>n|Number(b.dataset.hold.slice(4)),0))
async function tap(ui,n,frames=1) {
  await pad(ui,n).tap()
  await ui.step(frames)
}
async function point(ui,n) {
  const box=await pad(ui,n).boundingBox()
  assert.ok(box)
  return [box.x+box.width*.5,box.y+box.height*.5]
}
async function switchSetting(ui,name) {
  await ui.click('pause')
  await ui.click('settings')
  await ui.click('toggle','[data-value='+name+']')
  await ui.press('Escape')
  await ui.press('Escape')
  await ui.step()
}
async function jumping(ui) {
  const {page,step,text,click,panel,shot}=ui
  await ui.start()
  assert.equal(await page.locator('#hud').getAttribute('data-control'),'live')
  assert.equal(await page.locator('.gears').isVisible(),false)
  for(const [width,height] of sizes) {
    await resize(page,{width,height})
    await step(3,100)
    await hitTargets(page,controls)
    assert.equal(await page.locator('.aid-hud [data-hold]:visible').count(),9)
    if([320,844,1180].includes(width)) await shot('start-'+width)
  }
  await resize(page,phone)
  await step(2)
  await shot('start')
  assert.equal(await needed(ui),12)
  await tap(ui,4,8)
  assert.equal(await needed(ui),8)
  assert.equal(await page.locator('.waiting').count(),1)
  await shot('first')
  await tap(ui,8,17)
  assert.equal(await text('#gait'),'Skritt')
  await tap(ui,12,17)
  assert.equal(await text('#gait'),'Trav')
  assert.equal(await needed(ui),24)
  await shot('trot')
  const before=await text('#clock')
  await click('live-guide')
  await panel('live-guide')
  assert.match(await text('.move-detail h3'),/höger galopp/)
  await click('move-side','[data-value="1"]')
  assert.match(await text('.move-detail p:first-of-type'),/höger skänkel lite bak.*vänster skänkel vid gjorden/)
  await shot('guide')
  await resize(page,{width:844,height:326})
  await click('move','[data-value=move]')
  await shot('guide-wide')
  await step(8)
  assert.equal(await text('#clock'),before)
  await click('to-ride')
  await resize(page,phone)
  await tap(ui,16,10)
  assert.equal(await needed(ui),8)
  await shot('departure')
  await tap(ui,8,12)
  assert.equal(await text('#lead'),'H')
  let jumps=0
  for(let i=0;i<32;i++) {
    const status=await page.evaluate(()=>{
      for(let j=0;j<32;j++) {
        if(document.querySelector('dialog[open]')) return 'end'
        if(document.querySelector('.live-action.ready')) return 'jump'
        window.step()
      }
    })
    if(status==='end') break
    if(status!=='jump') continue
    jumps++
    await step(4)
    if(jumps===1) await shot('green')
    await page.locator('.live-action.ready').tap()
    await step(16)
    if(jumps<=2) await shot('jump-'+jumps)
    if(jumps===1) await resize(page,{width:844,height:326})
    if(jumps===2) await resize(page,phone)
  }
  await panel('results')
  assert.equal(jumps,4)
  assert.equal(await text('.final-score'),'0 fel')
  await click('replay')
  await step(4)
  assert.match(await text('#replay-step'),/Vänster skänkel vid gjorden.*Höger skänkel vid gjorden/s)
  await step(47)
  assert.match(await text('#replay-step'),/Galoppfattning/)
  await shot('replay')
  await click('exit-replay')
  await click('next')
  await ui.ready()
  await tap(ui,12,15)
  await tap(ui,12,15)
  const approach=await page.evaluate(()=>{
    for(let i=0;i<130;i++) {
      if(document.querySelector('.live-action.ready')) return 'bad advice'
      if(document.getElementById('score').textContent==='4 fel') return 'refusal'
      window.step()
    }
  })
  assert.equal(approach,'refusal','Never signal green at a trot on a high fence')
  await click('pause')
  await click('leave')
  await click('home')
  ui.check()
  console.log(engine+' · 12 viewports, two individual leg aids, both leads in guide, rotation, 0 faults and replay OK')
}

async function dressage(ui) {
  const {page,text,step,shot,panel,click}=ui
  await resize(page,tablet)
  await ui.pick('dressage',2)
  await ui.start()
  let halts=0,left=0,bends=0
  for(let n=0;n<75;n++) {
    const command=await page.evaluate(()=>{
      for(let j=0;j<36;j++) {
        if(document.querySelector('dialog[open]')) return 'end'
        if(document.querySelector('.live-action.ready')) return 'halt'
        const bits=Array.from(document.querySelectorAll('.aid-side .needed'),b=>Number(b.dataset.hold.slice(4)))
        if(bits.length) return bits.reduce((a,b)=>a|b,0)
        window.step(1,80)
      }
    })
    if(!command) continue
    if(command==='end') break
    if(command==='halt') {
      halts++
      await shot('halt')
      if(halts===1) await tap(ui,3,23)
      else {
        await tap(ui,1,3)
        await tap(ui,2,23)
      }
      assert.equal(await text('#gait'),'Halt')
    } else if(command===6 || command===9) {
      bends++
      if(bends===1) {
        await shot('corner')
        await click('live-guide')
        assert.match(await text('.move-detail h3'),/Hörn åt höger/)
        await shot('corner-guide')
        await click('to-ride')
      }
      await tap(ui,command&3,5)
      assert.equal(await needed(ui),command&12)
      await tap(ui,command&12,10)
      assert.match(await text('.instruction'),/Mjukna och följ med/)
    } else if(command===36) {
      left++
      await shot('left')
      await tap(ui,32,5)
      await tap(ui,4,23)
      assert.equal(await text('#lead'),'V')
      await shot('canter')
    } else {
      assert.ok([3,12].includes(command),'Unexpected aid '+command+' at '+await text('#task'))
      await tap(ui,command,12)
    }
  }
  await panel('results')
  assert.ok(bends>1)
  assert.equal(halts,2)
  assert.equal(left,1)
  const score=await text('.final-score')
  assert.ok(parseFloat(score)>90,score)
  await click('home')
  ui.check()
  console.log(engine+' · tablet dressage, left lead, halt with each rein separately, '+score+' OK')
}

async function free(ui) {
  const {page,step,text,click,panel,shot,press}=ui
  await resize(page,phone)
  await ui.pick('free',0)
  await ui.start()
  const send=engine==='chrome'?await fingers(page):null
  async function swipe(n,k) {
    const from=await point(ui,n),to=await point(ui,k)
    const middle=from.map((x,i)=>(x+to[i])/2)
    if(send) {
      await send('Start',from)
      await send('Move',middle)
      await page.evaluate(()=>window.nextPaint())
    } else {
      await page.mouse.move(...from)
      await page.mouse.down()
      await page.mouse.move(...middle,{steps:4})
    }
    await step(18)
    assert.doesNotMatch(await text('.instruction'),/^Sväng åt|^Flytta åt/)
    if(send) await send('Move',to)
    else await page.mouse.move(...to,{steps:4})
    // Chrome coalesces touch moves until the next real paint.
    await page.locator('[data-hold="aid-'+k+'"].joining').waitFor({state:'attached',timeout:1500})
    await step(6)
    if(send) await send('End')
    else await page.mouse.up()
    await step(18)
    assert.equal(await page.locator('.aid-hud .pressed,.joining,.waiting').count(),0)
  }
  await swipe(4,8)
  assert.equal(await text('#gait'),'Skritt')
  await tap(ui,12,17)
  assert.equal(await text('#gait'),'Trav')
  await swipe(4,32)
  assert.equal(await text('#gait'),'Galopp')
  assert.equal(await text('#lead'),'V')
  await swipe(1,2)
  assert.equal(await text('#gait'),'Trav')
  if(send) {
    await send('Start',await point(ui,16),await point(ui,8))
    await step(2)
    assert.equal(await page.locator('button.pressed').count(),2)
    await send('End')
    await step(16)
    assert.equal(await text('#lead'),'H')
    assert.equal(await page.locator('button.pressed').count(),0)
    await tap(ui,3,18)
  }
  await tap(ui,3,4)
  await tap(ui,12,4)
  assert.match(await text('.instruction'),/Halvhalt/)
  await step(12)
  await page.mouse.move(...await point(ui,1))
  await page.mouse.down()
  await step(15)
  assert.match(await text('.instruction'),/Sväng åt vänster/)
  await page.mouse.up()
  // Finish the bend and re-establish a straight line before yielding.
  await step(24)
  await tap(ui,4,5)
  await tap(ui,2,12)
  assert.match(await text('.instruction'),/Flytta åt höger/)
  await shot('yield')
  await page.locator('.live-action').tap()
  await step(18)
  assert.equal(await text('#gait'),'Halt')
  await tap(ui,4,4)
  await click('pause')
  await press('Escape')
  await tap(ui,8,7)
  assert.equal(await text('#gait'),'Halt')
  await step(25)
  assert.equal(await page.locator('button.waiting').count(),0)
  // Two-thumb checks add one extra canter in Chrome. Return to the start
  // so the arena wall cannot interfere with the next set of timing checks.
  await click('pause')
  await click('recover')
  await step(2)
  await switchSetting(ui,'extraTime')
  await tap(ui,8,40)
  assert.equal(await page.locator('button.waiting').count(),1)
  await tap(ui,4,18)
  assert.equal(await text('#gait'),'Skritt')
  await switchSetting(ui,'hints')
  assert.equal(await page.locator('#helper').isVisible(),false)
  assert.equal(await needed(ui),0)
  assert.ok(await page.locator('#hud [data-do=live-guide]').isVisible())
  await tap(ui,12,18)
  assert.equal(await text('#gait'),'Trav')
  await switchSetting(ui,'hints')
  await switchSetting(ui,'reins')
  assert.ok(await page.locator('.gears').isVisible())
  await switchSetting(ui,'reins')
  assert.ok(await pad(ui,4).isVisible())
  assert.equal(await text('#gait'),'Trav')
  await click('pause')
  await click('finish')
  await panel('results')
  await click('home')
  await page.reload()
  await click('settings')
  for(const name of ['extraTime','reins']) assert.equal(await ui.by('toggle','[data-value='+name+']').getAttribute('aria-checked'),'true')
  await press('Escape')
  ui.check()
  console.log(engine+' · swipe, rein hold, leg yield, half halt, cancel, slower timing, settings and reloading OK')
}
async function keyboard() {
  const ui=await session(browser,{width:1366,height:768,prefix:engine+'-keys'})
  const {page,start,step,press,text,shot}=ui
  try {
    await ui.pick('free',0)
    await start()
    await hitTargets(page,controls)
    assert.equal(await page.locator('.aid-side kbd:visible').count(),6)
    await shot('start')
    for(const gait of ['Skritt','Trav']) {
      await press('a')
      await step(5)
      await press('d')
      await step(19)
      assert.equal(await text('#gait'),gait)
    }
    await page.keyboard.down('x')
    await step(10)
    await press('a')
    await page.keyboard.up('x')
    await step(20)
    assert.equal(await text('#lead'),'V')
    await page.keyboard.down('q')
    await step(12)
    assert.match(await text('.instruction'),/Sväng åt vänster/)
    await shot('turn')
    await page.keyboard.up('q')
    await step(5)
    await page.keyboard.down('q')
    await page.keyboard.down('e')
    await step(38)
    await page.keyboard.up('q')
    await page.keyboard.up('e')
    assert.equal(await text('#gait'),'Halt')
    ui.check()
    console.log(engine+' · keyboard, staggered presses and simultaneous hold OK')
  }finally{await page.close()}
}

try {
  const ui=await session(browser,{...phone,touch:true,prefix:engine+'-riding'})
  try {
    await jumping(ui)
    await dressage(ui)
    await free(ui)
  } catch(e) {
    await ui.shot('error')
    console.error((await ui.text('body')).slice(-390),ui.issues)
    throw e
  } finally {await ui.page.close()}
  await keyboard()
} finally {await browser.close()}
