import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',headless:true})
const [arg='1366x768',mode='jump',level='0',touch]=process.argv.slice(2)
const [width,height]=arg.split('x').map(Number)
const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',isMobile:!!touch,hasTouch:!!touch})
page.on('pageerror',console.error)
page.on('console',m=>{if(m.type()!=='log') console.log(m.text().slice(0,320))})
page.on('requestfailed',r=>console.log('FAILED',r.url().slice(0,128)))
await page.goto(pathToFileURL(resolve('Lindängen.html')).href)
await mkdir('test-results',{recursive:true})
const capture=async name=>{
  await page.screenshot({path:`test-results/${mode}${level}-${arg}-${name}.png`})
}
try{
await page.locator('.discipline[data-mode='+mode+']').click()
await page.locator('[data-do=course]').click()
await capture('choose')
await page.locator('[data-do=pick][data-value="'+level+'"]').click()
console.time('first-frame')
await page.locator('[data-do=start]').click()
await page.locator('#hud').waitFor({timeout:15000})
console.timeEnd('first-frame')
await capture('start')
await page.evaluate(()=>{window.times=[];function frame(t){window.times.push(t); requestAnimationFrame(frame)};requestAnimationFrame(frame)})
for(let i=1;i<=4;i++) {
 await page.keyboard.press('c')
 await page.waitForTimeout(140)
 await capture('camera'+i)
}
await page.keyboard.press('3')
await page.waitForTimeout(1400)
await capture('gallop')
await page.waitForTimeout(600)
await capture('sign')
await page.keyboard.press('Space')
await page.waitForTimeout(375)
await capture('hop')
console.log(await page.evaluate(()=>[document.querySelector('#hud').innerText,window.times.length,Math.round(1000*window.times.length/(window.times.at(-1)-window.times[0]))]))
await page.keyboard.press('Escape')
await capture('pause')
await page.locator('dialog [data-do=plan]').click()
await capture('plan')
await page.keyboard.press('Escape')
await page.locator('dialog [data-do=settings]').click()
await capture('settings')
}finally{await browser.close()}
