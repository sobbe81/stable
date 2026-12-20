// Optional offline texture packing. The game uses the checked-in WebP atlases.
// Run with node scripts/woods.mjs <directory of 1K CC0 sources> (see docs/kallor.md).
import {readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
const src=process.argv[2]
if(!src) throw new Error('Provide the Poly Haven texture directory')
for(const [file,out,size,q] of [
  ['pine_bark','bark',512,80],['mossy_rock','moss',512,76],['forrest_ground_01','ground',1024,72],
  ['dirt_floor','path',768,74],['stony_dirt_path','leaves',512,80],
]) execFileSync('cwebp',['-quiet','-q',q,'-m',6,'-resize',size,size,join(src,file+'.jpg'),'-o','assets/woods/'+out+'.webp'])
const files={}
for(const base of ['fir_tree_01_twig_diff','tree_small_02_leaves_diff','fern_02','grass_medium_01']) {
  for(const name of [base,base.replace(/_diff$/,'')+'_alpha'])
    files[name]='data:image/jpeg;base64,'+(await readFile(join(src,name+'.jpg'))).toString('base64')
}
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try {
  const page=await browser.newPage()
  const atlases=await page.evaluate(async files=>{
    let seed=488
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
    function canvas(w,h) {
      const c=document.createElement('canvas')
      c.width=w
      c.height=h
      return c.getContext('2d',{willReadFrequently:true})
    }
    const images={}
    await Promise.all(Object.entries(files).map(async ([name,url])=>{
      const img=new Image()
      img.src=url
      await img.decode()
      images[name]=img
    }))
    function pair(name,amount=1) {
      const c=canvas(1024,1024)
      c.drawImage(images[name],0,0)
      const diff=c.getImageData(0,0,1024,1024)
      c.drawImage(images[name.replace(/_diff$/,'')+'_alpha'],0,0)
      const alpha=c.getImageData(0,0,1024,1024)
      for(let i=0;i<diff.data.length;i+=4) {
        diff.data[i]*=amount
        diff.data[i+1]*=amount
        diff.data[i+2]*=amount
        diff.data[i+3]=Math.min(255,Math.max(0,alpha.data[i]*1.3-33))
      }
      c.putImageData(diff,0,0)
      return c.canvas
    }
    const fir=pair('fir_tree_01_twig_diff',1.31)
    const leaves=pair('tree_small_02_leaves_diff',1.33)
    const fern=pair('fern_02',1.43)
    const grass=pair('grass_medium_01',1.42)
    function stroke(c,x,z,u,v,width,col) {
      c.lineCap='round'
      c.beginPath()
      c.moveTo(x,z)
      c.lineTo(u,v)
      c.lineWidth=width
      c.strokeStyle=col
      c.stroke()
    }
    function stamp(c,img,rect,x,z,w,h,angle) {
      c.save()
      c.translate(x,z)
      c.rotate(angle)
      c.drawImage(img,...rect,-w/2,-h,w,h)
      c.restore()
    }
    const atlas=canvas(1024,1024)
    for(const birch of [false,true]) {
      const c=canvas(512,512)
      stroke(c,256,505,263,60,5.6,'#685437')
      for(let j=0;j<13;j++) {
        const y=476-j*28,size=193-j*7.9
        for(const s of [-1,1]) {
          const a=(1.34-j*.048+random()*.2)*s
          const length=size*(.81+random()*.26)
          const tc=canvas(216,260)
          stroke(tc,108,253,104,28,4,'#685235')
          if(birch) {
            for(let k=0;k<6;k++) for(const d of [-1,1]) {
              const t=(.68+random()*.74)*d
              const y=229-k*32+random()*11
              const w=46+random()*32
              stroke(tc,108,y,108+Math.sin(t)*32,y-Math.cos(t)*32,2.1,'#66762b')
              stamp(tc,leaves,[226,423,173,104],108+Math.sin(t)*46,y-Math.cos(t)*45,w,w*.64,t-.45)
            }
          } else {
            for(let k=0;k<4;k++) {
              stamp(tc,fir,[174,27,267,302],108,256-k*38,178-k*16,153-k*16,(random()-.5)*.49)
            }
          }
          stamp(c,tc.canvas,[0,0,216,260],258,y,length*.68,length,a)
        }
      }
      stamp(c,birch?leaves:fir,birch?[225,423,173,104]:[174,27,267,302],263,112,94,105,.07)
      atlas.drawImage(c.canvas,birch?512:0,0)
    }
    // Frond, grass, two sizes of wildflowers.
    atlas.drawImage(fern,74,89,177,881,40,520,176,495)
    const tuft=canvas(256,512)
    // Start each blade near the centre so the alpha silhouette stays loose
    // and tapered even after WebGL builds mip levels for the meadow.
    for(let i=0;i<5;i++) {
      const w=77+random()*84
      stamp(tuft,grass,[195,760,298,151],108+random()*40,524,w,w*(.56+random()*.72),random()*.35-.175)
    }
    for(let i=0;i<154;i++) {
      const x=87+random()*82,d=(random()-.5)*155,h=(112+random()*330)*(1-Math.abs(d)*.0042)
      const w=1.7+random()*5,seedhead=h>287 && random()>.73
      const color=tuft.createLinearGradient(x,500,x+d,510-h)
      color.addColorStop(0,random()<.3?'#7b803e':'#586734')
      color.addColorStop(1,seedhead?'#c5b568':random()>.5?'#b8c961':'#9daf55')
      tuft.fillStyle=color
      tuft.beginPath()
      tuft.moveTo(x,511)
      tuft.quadraticCurveTo(x+d*.17,511-h*.77,x+d,511-h)
      tuft.quadraticCurveTo(x+d*.17+w,511-h*.72,x+w,511)
      tuft.fill()
      if(seedhead) stamp(tuft,grass,[956,1,55,120],x+d,528-h,38,86,d*.01)
    }
    atlas.drawImage(tuft.canvas,256,512)
    for(let i=0;i<2;i++) {
      const c=canvas(256,512)
      for(let j=0;j<(i?22:7);j++) {
        const x=24+random()*207,y=35+random()*271,d=(128-x)*.47+(random()-.5)*93
        stroke(c,x+d,511,x,y,2.7,'#72913e')
        for(let l=0;l<(i?1:24);l++) {
          const w=i?18:5+l*.52
          const h=i?12:w*.55, u=x+(i?0:Math.cos(l*2.7)*w),v=y+l*5.7
          if(i) {
            for(let k=0;k<10;k++) {
              c.fillStyle=j%3?'#fffced':'#ffce54'
              c.beginPath()
              c.ellipse(u+Math.cos(k*.63)*w*.51,v+Math.sin(k*.63)*h*.61,w*.49,h*.24,k*.63,0,Math.PI*2)
              c.fill()
            }
          }
          c.fillStyle=i?'#d28914':(l%3?'#9c7bc7':'#d7a5ed')
          c.beginPath()
          c.ellipse(u,v,i?6:w,i?4:h,.23,0,Math.PI*2)
          c.fill()
        }
      }
      atlas.drawImage(c.canvas,512+256*i,512)
    }
    // Distant trees use the same boughs, with a second layer seen at right angles.
    const distant=canvas(1536,1024)
    for(let i=0;i<3;i++) {
      const c=canvas(512,1024),birch=i===1,spruce=i===0
      const trunk=birch?'#cbcbc1':'#644736'
      const top=spruce?22:97
      const bend=birch?-27:13
      const center=y=>256+bend*Math.sin(y*.0038)
      for(let y=1014;y>top;y-=8) {
        stroke(c,center(y),y,center(y-8),y-8,3+y*.023,trunk)
        if(birch && random()<.45) stroke(c,center(y),y,center(y)-8,y-2,4,'#42362e')
      }
      const n=spruce?147:birch?103:82
      const span=spruce?833:birch?617:386
      const parts=[]
      for(let j=0;j<n;j++) {
        const f=j/n, theta=j*2.39
        const base=top+f*span, side=Math.cos(theta)
        const r=(spruce?14+240*f**.72:65+(birch?174:148)*Math.sin(f*3.13)**.68)*(.59+random()*.39)
        const rise=spruce?-.27+r*.0036:.14-random()*.83
        const x=center(base), y=base
        const ex=x+side*r,ey=y+rise*r+Math.sin(theta)*27
        parts.push({x,y,ex,ey,r,order:Math.sin(theta)})
      }
      for(const {x,y,ex,ey,r,order} of parts.sort((a,b)=>a.order-b.order)) {
        const f=spruce?.24:.58
        stroke(c,x,y,x+(ex-x)*f,y+(ey-y)*f,2+r*.008,trunk)
        const h=Math.hypot(ex-x,ey-y)*(spruce?1.12:.9)
        const a=Math.atan2(ex-x,y-ey)
        const w=spruce?Math.max(58,h*.49):Math.max(76,h*1.08)
        c.filter=`brightness(${.68+(1-y/1100)*.46+order*.18+random()*.15})`
        stamp(c,atlas.canvas,[birch?512:0,0,512,512],x+(ex-x)*.12,y+(ey-y)*.12,w,h,a)
        if(!spruce) stamp(c,atlas.canvas,[birch?512:0,0,512,512],(x+ex)*.5,(y+ey)*.5,w*.9,h*.71,a*.56)
        c.filter='none'
      }
      distant.drawImage(c.canvas,512*i,0)
    }
    const bark=canvas(512,1024)
    bark.fillStyle='#ded9c8'
    bark.fillRect(0,0,512,1024)
    for(let i=0;i<6700;i++) {
      const x=random()*512,y=random()*1024,t=random()**9
      const l=random()*(21+t*56),w=.35+random()*(t*9+.5)
      const col=random()<.4?'#fff':random()<.56?'#25231e':'#868274'
      bark.globalAlpha=.07+random()*(.13+.76*t)
      for(const dx of [-512,0]) stroke(bark,x+dx,y,x+dx+l,y+(random()-.5)*8,w,col)
    }
    return Object.fromEntries(Object.entries({atlas,distant,birch:bark}).map(([k,c])=>[k,c.canvas.toDataURL('image/png').split(',')[1]]))
  },files)
  for(const [key,data] of Object.entries(atlases)) {
    const file=join(src,key+'.png')
    await writeFile(file,Buffer.from(data,'base64'))
    execFileSync('cwebp',['-quiet','-q',80,'-alpha_q',75,'-m',6,file,'-o','assets/woods/'+key+'.webp'])
  }
} finally {await browser.close()}
