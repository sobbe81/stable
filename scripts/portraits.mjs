// Optional art build. Render head studies directly from the playable rig.
// Needs Chrome and the WebP command line encoder, never a remote photo.
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'
await mkdir('assets/portraits',{recursive:true})
await mkdir('test-results',{recursive:true})
const vite=await createServer({server:{host:'127.0.0.1',port:5194},logLevel:'error',plugins:[{
  name:'portraits',configureServer(server){
    server.middlewares.use('/portrait.html',(_,res)=>{
      res.setHeader('content-type','text/html')
      res.end('<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><body style="margin:0">')
    })
  }
}]})
await vite.listen()
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try {
  const page=await browser.newPage({viewport:{width:400,height:400}})
  page.on('console',m=>{if(m.type()==='error') console.error(m.text())})
  page.on('pageerror',m=>console.error(m))
  await page.goto(vite.resolvedUrls.local[0]+'portrait.html')
  const ids=await page.evaluate(async()=>{
    const {World}=await import('/src/view/world.ts')
    const {Care,bare}=await import('/src/sim/care.ts')
    const {horses,horseSize}=await import('/src/sim/stable.ts')
    const world=await World.create()
    world.graphics('high')
    document.body.appendChild(world.canvas)
    window.pose=(id,full)=>{
      const job=new Care(id,'before')
      world.stable(job,'#153f31')
      const stall=world.stall,eye=stall.eye
      const scale=horseSize(id)
      job.stage=full?1:0
      Object.assign(job.outfit,bare)
      stall.update(job,.22,{top:0,bottom:0})
      if(!full) {
        const a=[.602,.799,.994,.51,.932,.82,.656,.862][id]
        eye.position.set(Math.sin(a)*1.76*scale,1.773*scale,(.931+Math.cos(a)*1.76)*scale)
        eye.lookAt(0,1.72*scale,.955*scale)
        eye.fov=27
        eye.updateProjectionMatrix()
        eye.updateMatrixWorld()
        stall.focus=1.61*scale
      }
      world.lens.draw(stall.scene,eye,stall.focus,1.04,true)
    }
    return horses.map(h=>h.id)
  })
  for(const [id,key] of ids.entries()) {
    await page.evaluate(id=>window.pose(id,false),id)
    const path='test-results/'+key+'.png'
    await page.screenshot({path})
    execFileSync('cwebp',['-quiet','-q','87',path,'-o','assets/portraits/'+key+'.webp'])
  }
  await page.setViewportSize({width:1024,height:690})
  for(const i of [1,2,3,4,5,6,7]){
    await page.evaluate(i=>window.pose(i,true),i)
    await page.screenshot({path:'test-results/body-'+ids[i]+'.png'})
  }
  console.log(ids.join(', '))
} finally {
  await browser.close()
  await vite.close()
}
