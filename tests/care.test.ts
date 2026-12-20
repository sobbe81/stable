import assert from 'node:assert/strict'
import test from 'node:test'
import { Care, bare, ready, routines, validCare, type CareMode } from '../src/sim/care'
import { Player } from '../src/ui/player'
import { horses } from '../src/sim/stable'

function next(c:Care) {
  if(c.needsComb) return c.cleanBrush()
  if(c.lifted) {
    if(c.clean) return c.lower()
    for(let i=0;i<6;i++) if(c.scrape(i)) return true
  }
  return c.act(c.current,c.task!.gesture)
}
function to(c:Care,tool:string) {
  for(let i=0;i<130 && c.job && c.job.tool!==tool;i++) assert.ok(next(c))
  assert.equal(c.job?.tool,tool)
}
for(const mode of ['before','after'] as const) test(mode+' · each pony, tack order, both sides, four hooves, safe resume',()=>{
  for(const [index] of horses.entries()){
    const c=new Care(index,mode)
    assert.deepEqual(c.outfit,mode==='before'?bare:ready)
    const feet:number[]=[], sides=new Set<number>()
    let scraped=0,cleaned=0
    for(let step=0;step<150 && !c.complete;step++){
      if(c.job?.tool==='brush') sides.add(c.side)
      if(c.task?.gesture==='lift'&&!c.lifted) feet.push(c.task.foot!)
      if(c.needsComb) cleaned++
      if(c.lifted&&!c.clean) scraped++
      const resumed=new Care(index,mode,c.save())
      assert.equal(resumed.stage,c.stage)
      assert.equal(resumed.lifted,false)
      assert.deepEqual(resumed.outfit,c.outfit)
      const before=c.progress
      assert.ok(next(c))
      assert.ok(c.progress>=before)
      if(c.outfit.tied) {
        assert.ok(c.outfit.halter)
        assert.ok(!c.outfit.bit && !c.outfit.reins)
      }
      if(c.outfit.belt) assert.ok(c.outfit.saddle && c.outfit.cloth)
      if(c.outfit.crown) assert.ok(c.outfit.bit)
      if(c.outfit.nose) assert.ok(c.outfit.crown)
    }
    assert.ok(c.complete)
    assert.equal(c.progress,1)
    assert.equal(scraped,24)
    assert.equal(cleaned,mode==='before'?4:0)
    assert.deepEqual([...sides],[1,-1])
    assert.deepEqual(feet,[0,1,2,3])
    assert.deepEqual(c.outfit,mode==='before'?ready:bare)
  }
})
test('Practise any one of the 16 jobs with the same gear as the full routine without changing progress',()=>{
  const player=new Player(false)
  const partial=new Care(0,'before')
  next(partial)
  player.keepCare(partial)
  const saved=JSON.stringify(player.stats)
  for(const mode of ['before','after'] as const) {
    const full=new Care(0,mode)
    for(const [i,job] of routines[mode].entries()) {
      const exercise=new Care(0,mode,undefined,i)
      assert.equal(exercise.job,job)
      assert.deepEqual(exercise.outfit,full.outfit)
      for(let j=0;j<90 && !exercise.complete;j++) {
        assert.ok(next(exercise))
        assert.ok(next(full))
        player.keepCare(exercise)
        assert.deepEqual(exercise.outfit,full.outfit)
      }
      assert.equal(exercise.complete,true)
      assert.equal(full.stage,i+1)
      assert.equal(JSON.stringify(player.stats),saved)
    }
  }
})
test('Grooming responds only to the right tool, direction and visible side',()=>{
  const c=new Care(2,'before')
  assert.ok(!c.act(0,'lift'))
  assert.ok(!c.act(1,'tap'))
  to(c,'brush')
  assert.ok(!c.act(4,'back'))
  assert.ok(!c.act(1,'back'))
  assert.ok(c.act(1,'down'))
  assert.ok(!c.act(1,'down'))
  to(c,'rub')
  next(c);next(c)
  assert.ok(c.needsComb)
  assert.ok(!c.act(c.current,c.task!.gesture))
  assert.ok(c.cleanBrush())
  assert.ok(!c.cleanBrush())
  assert.ok(c.available(c.current))
})
test('One sweep between cleanings is fine, including on the very last stroke',()=>{
  const c=new Care(2,'before')
  to(c,'rub')
  for(let i=0;i<8;i++){
    assert.ok(next(c))
    if(i<7) assert.ok(c.cleanBrush())
  }
  assert.ok(c.needsComb)
  const resumed=new Care(2,'before',c.save())
  assert.ok(resumed.needsComb)
  assert.ok(resumed.cleanBrush())
  assert.equal(resumed.job?.tool,'mane')
})
test('All six pockets must be clean and a hoof can only be lifted once',()=>{
  const c=new Care(3,'after')
  to(c,'pick')
  assert.ok(!c.scrape(0))
  assert.ok(c.act(0,'lift'))
  assert.ok(!c.act(0,'lift'))
  assert.ok(!c.lower())
  assert.ok(!c.scrape(6))
  assert.ok(!c.scrape(-1))
  assert.ok(c.scrape(3))
  assert.ok(!c.scrape(3))
  for(const i of [1,2,4,0,5]) assert.ok(c.scrape(i))
  assert.equal(c.clean,true)
  assert.ok(c.lower())
  assert.ok(!c.lower())
  assert.equal(c.clean,false)
  assert.equal(c.current,1)
})
test('Reject damaged or impossible saved checklists',()=>{
  for(const mode of ['before','after'] as const) {
    for(const stage of [-1,1.3,999,routines[mode].length]) assert.ok(!validCare(mode,{stage,marks:0,dust:0}))
    for(const marks of [-1,2,3.8,60,99]) assert.ok(!validCare(mode,{stage:0,marks,dust:0}))
    assert.ok(!validCare(mode,{stage:0,marks:0,dust:1}))
  }
})
test('Progress and counts are independent per pony and per before/after routine',t=>{
  let s=''
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>s,setItem:(_:string,x:string)=>s=x}})
  t.after(()=>old?Object.defineProperty(globalThis,'localStorage',old):Reflect.deleteProperty(globalThis,'localStorage'))
  const save=(mode:CareMode,id:number,count:number)=>{
    const p=new Player(false)
    p.options.mount=id
    const c=p.groom(mode)
    for(let i=0;i<count && !c.complete;i++) next(c)
    p.keepCare(c)
    return c
  }
  const task=save('before',1,12)
  save('before',4,105)
  save('after',1,3)
  const p=new Player(true)
  assert.deepEqual(p.groom('before').save(),task.save())
  assert.equal(p.careRecord('before',4).count,1)
  assert.equal(p.careRecord('after',4).count,0)
  assert.equal(p.careRecord('before',1).count,0)
  assert.equal(p.groom('after').done,3)
  assert.equal(p.groom('after',true).done,0)
  assert.equal(p.stats.sessions,0)
})

test('Bareback · all ponies stay bridled but unsaddled and each stage can be resumed',()=>{
  const readyBareback={...ready,cloth:false,belt:false,saddle:false}
  for(const [mount] of horses.entries()) for(const mode of ['before','after'] as const) {
    const c=new Care(mount,mode,undefined,undefined,true)
    assert.deepEqual(c.outfit,mode==='before'?bare:readyBareback)
    assert.ok(c.jobs.every(job=>job.tool!=='saddle'))
    for(let i=0;i<150 && !c.complete;i++) {
      const save=c.save()
      assert.equal(validCare(mode,save,true),true)
      const reloaded=new Care(mount,mode,save,undefined,true)
      assert.deepEqual(reloaded.outfit,c.outfit)
      assert.ok(next(c))
      assert.ok(!c.outfit.cloth&&!c.outfit.saddle&&!c.outfit.belt)
    }
    assert.ok(c.complete)
    assert.deepEqual(c.outfit,mode==='before'?readyBareback:bare)
    for(const [index,job] of c.jobs.entries()) {
      const practice=new Care(mount,mode,undefined,index,true)
      assert.equal(practice.job,job)
      assert.equal(practice.outfit.saddle,false)
    }
  }
})
test('Switching tack keeps both in-progress checklists and the existing saddle save',t=>{
  let storage=''
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>storage,setItem:(_:string,x:string)=>storage=x}})
  t.after(()=>old?Object.defineProperty(globalThis,'localStorage',old):Reflect.deleteProperty(globalThis,'localStorage'))
  const p=new Player(false)
  const first=p.groom('before')
  to(first,'saddle')
  next(first)
  p.keepCare(first)
  p.options.bareback=true
  const second=p.groom('before')
  assert.equal(second.stage,0)
  to(second,'bridle')
  next(second)
  p.keepCare(second)
  const reloaded=new Player(true)
  assert.deepEqual(reloaded.groom('before').save(),second.save())
  assert.ok(!reloaded.groom('before').outfit.cloth)
  reloaded.options.bareback=false
  assert.deepEqual(reloaded.groom('before').save(),first.save())
  assert.ok(reloaded.groom('before').outfit.cloth)
})
