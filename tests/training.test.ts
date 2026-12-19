import test from 'node:test'
import assert from 'node:assert/strict'
import { aidCourse, courses } from '../src/sim/course'
import { aidPads, trainingSteps } from '../src/sim/aids'
import { Ride, replayAt } from '../src/sim/ride'
import { halls, horseSize, horses, movements } from '../src/sim/stable'
import { contact, footStep, restMotion, cadence } from '../src/sim/motion'
import { Player,recordKey } from '../src/ui/player'
import { classmates } from '../src/sim/school'

test('Group lessons choose three other school ponies, regardless of whom you ride',()=>{
  for(const [id] of horses.entries()) {
    const group=classmates(id)
    assert.equal(group.length,3)
    assert.ok(group.every(i=>i>0&&i<horses.length))
    assert.equal(new Set([id,...group]).size,4)
  }
})

function short(ride:Ride,mask:number) {
  const t=ride.training!
  const pads=aidPads.filter(p=>p.bit&mask)
  for(const p of pads) t.press(p.bit)
  ride.advance(.083)
  for(const p of pads) t.release(p.bit)
  ride.advance(.025)
}
function seconds(r:Ride,n:number) {
  for(let i=0;i<Math.round(30*n);i++) r.advance(1/30)
}
function auto(r:Ride,delay=0) {
  const t=r.training!
  for(let i=0;i<3600&&!r.completed;i++) {
    if(t.required && t.left<.15) {
      seconds(r,delay)
      short(r,t.required)
    }
    r.advance(1/30)
  }
  assert.ok(r.completed,'Completion stopped on '+t.current?.title)
}

for(const exercise of movements) for(const hall of ['small','large'] as const) {
  test(exercise+' · '+hall+' · both directions, scale, timing, gait, recording',()=>{
    for(const side of [1,-1] as const) {
      const course=aidCourse(exercise,{hall,side,coach:true})
      const r=new Ride(course,true,side===1?1:7)
      const t=r.training!, arena=halls[hall]
      assert.equal(r.guided,false)
      assert.equal(t.required,12)
      const points=trainingSteps(course).map(q=>q.at)
      assert.ok(points.every((n,i)=>n>=0 && (!i||n>points[i-1]) && n<course.track.length))
      auto(r)
      assert.equal(r.state.speed,0)
      assert.equal(r.results.length,points.length)
      assert.ok(r.score>=9.9)
      assert.equal(t.errors,0)
      assert.ok(r.deviated<.11,JSON.stringify({exercise,hall,side,error:r.deviated}))
      assert.ok(r.recording.every(s=>Math.abs(s.x)<arena.width/2-1.08 && Math.abs(s.z)<arena.length/2-1.08))
      assert.equal(replayAt(r.recording,r.time*.5).size,horseSize(r.mount))
      assert.ok(r.recording.some(s=>s.handL>.58&&s.handR>.58))
      if(exercise==='canter') {
        const gallop=r.recording.filter(s=>s.speed>4.42)
        assert.ok(gallop.length>25)
        assert.ok(gallop.every(s=>s.lead===side))
        const duo=t.steps.find(k=>k.action==='canter')!
        assert.equal(duo.mask,side===1?36:24)
        assert.ok(r.recording.some(s=>side===1?s.legL>.25&&s.backR>.25:s.legR>.25&&s.backL>.25))
      }
      if(exercise==='yield') {
        assert.ok(Math.abs(r.state.x-6.6*side)<.1)
        assert.ok(r.recording.some(s=>s.flexion*side<-.88 && s.lateral*side>.65 && Math.abs(s.heading)<.035))
        assert.ok(t.steps.filter(s=>s.action==='shift').every(s=>s.mask&(side===1?8:4)))
        assert.equal(r.state.heading,0)
      }
      if(exercise==='corner') {
        assert.ok(Math.abs(r.state.heading-side*Math.PI*.5)<.013)
        assert.ok(r.recording.some(s=>s.bend*side>.69&&s.turnRate*side>.21))
        assert.equal(t.steps.find(s=>s.action==='corner')!.mask,side===1?6:9)
      }
    }
  })
}
test('No gait shortcut, no accidental takeoff and no automatic completion at a cue',()=>{
  const r=new Ride(courses.aids[2])
  r.change(2);r.request(3);r.jump();r.returnToLine()
  seconds(r,7)
  assert.equal(r.target,0)
  assert.equal(r.state.stage,0)
  short(r,1)
  assert.equal(r.training!.errors,1)
  assert.equal(r.state.stage,0)
  short(r,12)
  seconds(r,10)
  const at=r.state.z
  seconds(r,1)
  assert.equal(r.state.z,at)
  assert.equal(r.training!.waiting,true)
  auto(r)
  assert.ok(r.score<10)
  assert.ok(r.results[0].score<10)
})
test('Conflicting aids never give the right answer. The first mistake and its correction are both in the replay',()=>{
  const r=new Ride(courses.aids[2])
  const t=r.training!
  seconds(r,3)
  assert.equal(r.time,0)
  assert.equal(r.recording.length,0)
  for(const combo of [[1,4,8],[4,8,2],[4,2,8],[4,8,16,32,1,2]]) {
    for(const bit of combo) t.press(bit)
    seconds(r,.25)
    for(const bit of combo) t.release(bit)
    seconds(r,.25)
    assert.equal(r.state.stage,0)
    assert.equal(t.required,12)
  }
  short(r,12)
  assert.equal(r.state.stage,1)
  assert.equal(r.results[0].at,0)
  assert.equal(r.recording[0].signals,13)
  assert.equal(r.recording[0].signalStep,0)
  assert.ok(r.recording.some(s=>s.signalStep===0 && s.signals===12))
  assert.ok(Math.abs(r.recording.length/30-r.time)<.034)
})
test('Left and right taps may be staggered. Late pairs, holding and cancelling have distinct effects',()=>{
  const r=new Ride(courses.aids[0])
  const t=r.training!
  short(r,4)
  assert.equal(t.required,8)
  seconds(r,1.3)
  assert.equal(t.required,12)
  assert.ok(t.errors>0)
  t.press(8);t.press(4)
  seconds(r,2)
  assert.equal(t.releasing,true)
  assert.equal(r.target,0)
  assert.ok(t.long)
  t.cancel()
  r.advance(.05)
  assert.equal(t.held,0)
  assert.equal(t.required,12)
  short(r,4)
  seconds(r,.32)
  short(r,8)
  assert.equal(r.target,1)
  assert.ok(r.results[0].score<9)
})
test('Solo asks for the same aids, with a timing deduction if late',()=>{
  const start=(coach:boolean)=>new Ride(aidCourse('corner',{hall:'small',side:1,coach}))
  const practice=start(true),solo=start(false)
  auto(practice,2.4);auto(solo,2.4)
  assert.ok(practice.score>solo.score+1)
  assert.notEqual(recordKey(practice.course),recordKey(solo.course))
  assert.notEqual(recordKey(practice.course),recordKey(aidCourse('corner',{hall:'small',side:-1,coach:true})))
})
test('A supporting hoof remains planted when the pony moves sideways',()=>{
  for(const id of [0,1,7]) for(const dir of [-1,1]) for(let leg=0;leg<4;leg++) {
    const m={...restMotion(),speed:1.55,lateral:.69*dir,size:horseSize(id)}
    const dt=.012
    m.phase=contact(1,leg,1)+.14
    const a=footStep(m,leg)
    m.phase+=dt*cadence(m.speed)/m.size
    const b=footStep(m,leg)
    assert.ok(Math.abs((b.lateral-a.lateral)*1.055*m.size+dt*m.lateral)<.00001)
    assert.ok(Math.abs((b.forward-a.forward)*1.085*m.size+dt*Math.sqrt(m.speed**2-m.lateral**2))<.00001)
  }
})
test('Every pony can finish an existing jump course and ride into either sized arena',()=>{
  for(let mount=0;mount<horses.length;mount++){
    const r=new Ride(courses.jump[0],true,mount)
    r.request(3)
    for(let i=0;i<3600 && !r.completed;i++){
      if(r.approach?.ready) r.jump()
      r.advance(1/30)
    }
    assert.ok(r.completed && r.clean===4,horses[mount].name)
    for(const c of courses.free.slice(-2)){
      const ride=new Ride(c,true,mount)
      ride.request(3)
      seconds(ride,15)
      assert.equal(ride.state.speed,0)
      assert.ok(ride.state.z>halls[c.hall!].length/2-1.76)
      assert.ok(ride.state.z<halls[c.hall!].length/2-1.1)
    }
  }
})
test('Earlier saves keep scores, selected pad and course when aids and mounts are added',t=>{
  const data={options:{mode:'jump',pad:3,selected:{jump:1}},stats:{records:{'jump-1':{date:10,time:50,score:9,faults:4}},sessions:5}}
  let raw=JSON.stringify(data)
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>raw,setItem:(_:string,s:string)=>raw=s}})
  t.after(()=>old?Object.defineProperty(globalThis,'localStorage',old):Reflect.deleteProperty(globalThis,'localStorage'))
  const p=new Player(true)
  assert.equal(p.options.mount,0)
  assert.equal(p.course,courses.jump[1])
  assert.equal(p.options.pad,3)
  assert.equal(p.options.selected.aids,0)
  p.options.mount=4
  p.options.mode='aids'
  p.options.selected.aids=2
  p.options.visit={hall:'large',side:-1,coach:false}
  const ride=new Ride(p.course,true,4)
  auto(ride)
  assert.ok(p.finish(ride))
  const restored=new Player(true)
  assert.deepEqual(restored.options,p.options)
  assert.equal(restored.stats.sessions,6)
  assert.equal(restored.stats.records[recordKey(p.course)].score,ride.score)
  assert.equal(restored.stats.records['jump-1'].time,50)
})
