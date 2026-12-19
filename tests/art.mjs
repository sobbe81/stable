import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({reducedMotion:'reduce'})
page.on('pageerror',console.error)
page.on('console',m=>{if(m.type()!=='log') console.log(m.text().slice(0,320))})
await page.goto(pathToFileURL(resolve('Lindängen.html')).href)
await mkdir('test-results',{recursive:true})
const tests=process.argv.slice(2)
for(const param of tests.length ? tests : ['1440x900','1280x720','390x844','844x390','1024x768','768x1024']) {
 const [w,h,mode]=param.split('x')
 await page.setViewportSize({width:Number(w),height:Number(h)})
 if(mode) await page.locator('[data-mode='+mode+'].discipline').click()
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images).map(i=>i.decode()))})
 await page.screenshot({path:'test-results/menu-'+param+'.png'})
}
await browser.close()
