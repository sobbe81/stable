import assert from 'node:assert/strict'
import { browserFor,session } from './session.mjs'

const engine=process.argv[2]||'chrome'
const browser=await browserFor(engine)
const mobile={width:390,height:694}
const tablet={width:1024,height:740}
const sizes=[[320,486],[375,553],[390,694],[430,805],[568,272],[667,305],[844,326],[852,393],[768,924],[820,1030],[1024,680],[1180,740]]
const center=async loc=>{
  const r=await loc.boundingBox()
  assert.ok(r,'Visible target expected: '+loc)
  return [r.x+r.width/2,r.y+r.height/2]
}
async function resize(ui,width,height) {
  await ui.page.setViewportSize({width,height})
  await ui.page.evaluate(()=>window.nextPaint())
  await ui.step(4,110)
}
async function hit(ui,sel) {
  const hidden=await ui.page.locator(sel).evaluateAll(nodes=>nodes.flatMap(node=>{
    const r=node.getBoundingClientRect()
    if(!r.width || !r.height) return []
    const x=r.x+r.width*.5,y=r.y+r.height*.5
    const front=document.elementFromPoint(x,y)
    if(node.contains(front)&&x>0&&x<innerWidth&&y>0&&y<innerHeight) return []
    return [[innerWidth,innerHeight,node.dataset.do??node.dataset.groom??node.dataset.hold,
      Math.round(x),Math.round(y),front?.className||front?.tagName]]
  }))
  assert.deepEqual(hidden,[],'Unreachable buttons: '+JSON.stringify(hidden))
}
async function stable(ui) {
  const {page,click,step,shot,press,text}=ui
  const touch=engine==='chrome'?await page.context().newCDPSession(page):null
  const sweep=async(x,y,dx,dy)=>{
    const event=async(type,n)=>touch.send('Input.dispatchTouchEvent',{
      type:'touch'+type,touchPoints:type==='End'?[]:[{x:x+n*dx,y:y+n*dy,id:1}]
    })
    if(touch) {
      await event('Start',0)
      for(let j=1;j<=6;j++) await event('Move',j/6)
      await event('End',1)
    } else {
      await page.mouse.move(x,y)
      await page.mouse.down()
      await page.mouse.move(x+dx,y+dy,{steps:7})
      await page.mouse.up()
    }
  }
  async function enter(action) {
    await click(action)
    await page.waitForSelector('#care:visible',{timeout:20000})
    await step(3,92)
  }
  const done=()=>page.locator('.care-done').isVisible()
  const checklist=()=>text('.care-copy')
  let hoofs=0
  async function clean(i) {
    const rect=await page.locator('#hoof').boundingBox()
    assert.ok(rect)
    const s=rect.width/240
    if(i===0) {
      await shot('hoof')
      await sweep(rect.x+120*s,rect.y+58*s,0,105*s)
      assert.match(await checklist(),/0 AV 6/i)
    }
    for(const dir of [-1,1]) await sweep(rect.x+(120+dir*56)*s,rect.y+50*s,-dir*24*s,132*s)
    await step(3)
    assert.ok(await page.locator('.lower-hoof').isVisible(),await checklist())
    if(i===0) await shot('clean-hoof')
    await page.locator('.lower-hoof').tap()
    await step(5,112)
    hoofs++
  }
  const complete=async prefix=>{
    const captured=new Set()
    let last=''
    for(let n=0;n<94 && !await done();n++){
      const label=await checklist()
      const progress=await text('.job-index small')
      const num=progress.split(' ')[0]
      await step(last===progress?2:6,108)
      if(!captured.has(num)) {
        console.log(prefix,progress,label.split('\n')[1])
        await shot(prefix+num)
        captured.add(num)
      }
      last=progress
      if(await page.locator('#hoof:visible').count()) {
        await clean(hoofs)
      } else if(await page.locator('.clean-brush.needed:visible').count()){
        await page.locator('.clean-brush').tap()
      } else if(await page.locator('#rinse-plate:visible').count()) {
        const rect=await page.locator('#rinse-plate').boundingBox()
        const rinse=await page.locator('#loose-bit').count()
        await sweep(rect.x+rect.width*(rinse?.48:.1),rect.y+rect.height*(rinse?.22:.6),
          rect.width*(rinse?0:.8),rect.height*(rinse?.62:-.25))
      } else {
        await hit(ui,'.spot')
        const marker=page.locator('.spot').first()
        const gesture=await marker.getAttribute('data-gesture')
        const [x,y]=await center(marker)
        if(gesture==='tap'||gesture==='lift') await page.touchscreen.tap(x,y)
        else if(gesture==='back') await sweep(x,y,44*(/HÖGER SIDA/i.test(label)?-1:1),3)
        else await sweep(x,y,3,39)
      }
      if(!await done()) assert.notEqual(await checklist(),label,'No progress on '+label)
    }
    assert.ok(await done())
    await step(7,109)
    await shot(prefix+'-done')
  }
  await click('profile')
  assert.equal(await page.locator('.herd button').count(),8)
  for(const [id,name] of ['Dimma','Spot','Buffalo','Fred','Junior','Buddy','Mille','Ben'].entries()) {
    await click('mount','[data-value="'+id+'"]')
    assert.equal(await text('.pony-facts h3'),name)
    if(id===1) await shot('ponies')
  }
  await click('mount','[data-value="1"]')
  await click('pad','[data-value="2"]')
  await enter('before')
  await shot('hello')
  await click('care-guide')
  assert.match(await text('.care-list'),/Kratsa hovarna/)
  await press('Escape')
  const pet=page.locator('.spot').first()
  await sweep(...await center(pet),-34,6)
  await step(7,106)
  await pet.tap()
  await step(2)
  await pet.tap()
  await step(6,110)
  assert.match(await checklist(),/rotborsten/i)
  await shot('brush')
  for(const [w,h] of sizes) {
    await resize(ui,w,h)
    await hit(ui,'#care button')
    if((w===844||w===820||w===320)) await shot('brush-'+w)
  }
  await resize(ui,mobile.width,mobile.height)
  await sweep(...await center(pet),-43,1)
  assert.match(await checklist(),/0 AV 8/i,'A stroke against the hair should not count')
  await sweep(...await center(pet),40,1)
  assert.match(await checklist(),/1 AV 8/i)
  await click('stable-menu')
  assert.match(await text('[data-do=before]'),/Fortsätt/)
  await page.reload()
  await click('profile')
  await click('practice')
  await ui.panel('practice')
  assert.equal(await page.locator('.practice-list button').count(),9)
  await page.evaluate(()=>window.nextPaint())
  await shot('practice')
  await click('practice-start','[data-value="7"]')
  await page.waitForSelector('#care:visible')
  await step(4)
  assert.match(await checklist(),/Tränsa/)
  for(let i=0;i<8;i++){
    await press('Space')
    await step(5,105)
    if(i===4) await shot('bridle')
  }
  assert.ok(await done())
  await click('reset-care')
  await page.waitForSelector('#care:visible')
  await step(4)
  assert.match(await checklist(),/Lossa grimskaftet/)
  for(let i=0;i<8;i++){
    await page.locator('.spot').tap()
    await step(5,105)
  }
  await click('more-practice')
  await ui.panel('practice')
  await click('practice-mode','[data-value="after"]')
  assert.equal(await page.locator('.practice-list button').count(),7)
  await resize(ui,844,326)
  await shot('practice-landscape')
  await click('practice-start','[data-value="6"]')
  await page.waitForSelector('#care:visible')
  await step(4)
  assert.match(await checklist(),/Gör rent utrustningen/)
  await press('Space')
  await step()
  await press('Space')
  await step(6,105)
  assert.match(await checklist(),/Tillbaka i boxen/)
  await press('Space')
  await step()
  await press('Space')
  await step()
  assert.ok(await done())
  await click('more-practice')
  await ui.panel('practice-after')
  await press('Escape')
  await resize(ui,mobile.width,mobile.height)
  assert.match(await text('[data-do=before]'),/Fortsätt/)
  assert.doesNotMatch(await text('.pony-facts'),/skötselpass/)
  await enter('before')
  assert.match(await checklist(),/1 AV 8/i)
  await complete('before')
  assert.equal(hoofs,4)
  await click('ready-ride')
  await ui.ready()
  await shot('mounted')
  await click('pause')
  await click('leave')
  await click('home')
  await resize(ui,tablet.width,tablet.height)
  await click('profile')
  await enter('after')
  await complete('after')
  assert.equal(hoofs,8)
  await click('stable-menu')
  assert.match(await text('.pony-facts'),/2 skötselpass/)
  ui.check()
  console.log(engine,'· eight horses, both grooming routines, eight hooves, brush directions, resuming, touch targets OK')
}
async function play(ui) {
  const {page,step,press,click,shot,text}=ui
  await click('profile')
  await click('mount','[data-value="4"]')
  await press('Escape')
  await ui.pick('aids',2)
  await shot('lesson-menu')
  await click('start')
  await click('visit','[data-value="large"]')
  await click('visit','[data-value="right"]')
  await shot('setup')
  await click('begin')
  await ui.ready()
  assert.match(await text('#score'),/Junior.*Stora/)
  await click('why')
  await ui.panel('why')
  assert.match(await page.locator('.aid-diagram svg').getAttribute('aria-label'),/Vänster skänkel vid gjorden och Höger skänkel vid gjorden/)
  await page.evaluate(()=>window.nextPaint())
  await shot('guide-phone')
  await click('plan')
  await shot('plan')
  await press('Escape')
  await press('Escape')
  for(const [w,h] of sizes) {
    await resize(ui,w,h)
    await hit(ui,'#hud button')
    if([320,844,820].includes(w)) await shot('aid-'+w)
  }
  await resize(ui,mobile.width,mobile.height)
  const pad=bit=>page.locator('[data-hold="aid-'+bit+'"]')
  const taps=async(...bits)=>{
    for(const bit of bits) await pad(bit).tap()
    await step(2,56)
  }
  await taps(1)
  assert.match(await text('#cue'),/skänkel/i)
  const both=engine==='chrome'?await page.context().newCDPSession(page):null
  if(both) {
    const points=await Promise.all([4,8].map(async(bit,id)=>{
      const [x,y]=await center(pad(bit))
      return {x,y,id:id+1}
    }))
    await both.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points})
    await step(2)
    assert.match(await text('.trainer'),/Ge efter/i)
    await both.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await step(2)
  } else await taps(4,8)
  assert.match(await text('#task'),/halvhalt/i)
  await step(16,87)
  await shot('riding-phone')
  const needed=()=>page.locator('.aid-side button.needed').evaluateAll(nodes=>nodes.map(el=>Number(el.dataset.hold.slice(4))).sort((a,b)=>a-b))
  const answer=async(list,keyboard=false)=>{
    for(const [idx,bits] of list.entries()) {
      for(let i=0;i<48 && !(await needed()).length;i++) await step(3,116)
      assert.deepEqual(await needed(),bits,'Step '+(idx+1)+' · '+await text('#task'))
      await step(3,110)
      if(keyboard){
        for(const bit of bits) await press(({1:'q',2:'e',4:'a',8:'d',16:'z',32:'x'})[bit])
        await step(2)
      } else await taps(...bits)
      if(idx===5) await shot(keyboard?'mirrored':'yield')
    }
    for(let n=0;n<16 && !await page.locator('dialog[open]').count();n++) await step(3,107)
    await ui.panel('results')
  }
  await answer([[1,2],[1],[32],[2,4],[4],[4],[4],[4],[4,8],[1,2]])
  await page.waitForSelector('dialog[data-panel=results] .review')
  await resize(ui,320,486)
  assert.ok(await page.locator('dialog .judging').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
  await resize(ui,mobile.width,mobile.height)
  await shot('result')
  await click('segment',':nth-child(1)')
  assert.equal(await page.locator('#replay-step').getAttribute('data-tone'),'wrong')
  assert.match(await text('#replay-step'),/Vänster tygel/)
  await step(6,70)
  assert.equal(await page.locator('#replay-step').getAttribute('data-tone'),'press')
  await click('exit-replay')
  await click('segment',':nth-child(5)')
  await step(7)
  await shot('replay')
  assert.ok(await page.locator('#replay-step').isVisible())
  await step(11,104)
  assert.match(await text('#replay-step'),/skänkel|tygel/i)
  assert.equal(await text('.replay-rate'),'0,5×')
  await click('exit-replay')
  await resize(ui,tablet.width,tablet.height)
  await click('reverse')
  await ui.ready()
  await answer([[4,8],[1,2],[2],[16],[1,8],[8],[8],[8],[8],[4,8],[1,2]],true)
  await click('next')
  await ui.ready()
  assert.match(await text('#exercise'),/galoppfattning/i)
  await click('pause')
  await click('leave')
  await click('home')
  await click('start')
  await click('visit','[data-value="solo"]')
  await click('begin')
  await ui.ready()
  assert.deepEqual(await needed(),[])
  await taps(4,8)
  await step(29,113)
  assert.match(await text('#task'),/trav/)
  await click('why')
  await ui.panel('why')
  await page.waitForSelector('.aid-diagram')
  await page.evaluate(()=>window.nextPaint())
  await shot('why')
  await press('Escape')
  await click('pause')
  await click('leave')
  await click('home')
  ui.check()
  console.log(engine,'· 12 viewports, tap, mirrored keyboard, coaching, wrong aids, correction, solo and replay OK')
}
try {
  for(const [name,fn] of [['care',stable],['lesson',play]]) {
    if(process.argv[3] && process.argv[3]!==name) continue
    const ui=await session(browser,{...mobile,touch:true,prefix:engine+'-'+name})
    try {await fn(ui)}
    catch(e) {
      await ui.shot('fail')
      console.error((await ui.text('body')).slice(-500),ui.issues.slice(0,3))
      throw e
    } finally {await ui.page.close()}
  }
} finally {await browser.close()}
