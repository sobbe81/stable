import test from 'node:test'
import assert from 'node:assert/strict'
import { courses, type Course } from '../src/sim/course'
import { cadence, contact, gaitWeights, type Gait } from '../src/sim/motion'
import { Ride, elapsedText, replayAt } from '../src/sim/ride'
import { halls } from '../src/sim/stable'
import { Player } from '../src/ui/player'

function drive(ride:Ride,until:()=>boolean,maxSeconds=200,dt=1/60) {
  for(let n=0;n<maxSeconds/dt && !until();n++) ride.advance(dt)
  assert.ok(until(),'timeout '+ride.course.name+' '+ride.state.stage+' '+ride.time)
}
function run(course:Course,dt:number,pace?:Gait,lead=0.52) {
  const ride=new Ride(course)
  let deviation=0
  let next=0
  for(let i=0;i<220/dt&&!ride.completed;i++) {
    const gait=course.mode==='jump'?pace??3:ride.stopAtX?0:pace??ride.figure?.gait??0
    if(ride.target!==gait) ride.request(gait)
    const a=ride.approach
    if(a?.ready && a.distance<=a.ideal+lead) ride.jump()
    ride.advance(dt)
    assert.ok(!ride.recovering,`${course.id} ${ride.feedback.text}`)
    assert.ok(ride.state.stage>=next && ride.state.stage<=next+1)
    next=ride.state.stage
    assert.ok(Math.abs(ride.state.x)<ride.arena.width/2-.5 && Math.abs(ride.state.z)<ride.arena.length/2-.5)
    assert.ok(Number.isFinite(ride.state.phase) && ride.state.phase>=0 && ride.state.phase<1)
    deviation=Math.max(deviation,ride.deviated)
  }
  assert.ok(ride.completed)
  assert.ok(deviation<0.7,course.id+' '+deviation)
  assert.equal(ride.state.reset,0)
  return ride
}
test('Start in halt, no timer or recording until a gait is requested',()=>{
  const r=new Ride(courses.jump[0])
  r.advance(0.1)
  assert.equal(r.time,0)
  assert.equal(r.recording.length,0)
  r.jump()
  assert.match(r.feedback.text,/trav/)
  r.change(1)
  r.advance(.05)
  assert.ok(r.state.speed>0&&r.state.speed<1.55)
  assert.equal(r.target,1)
  r.request(0,true)
  r.advance(.15)
  assert.equal(r.state.speed,0)
})
test('One stride consists of four, two and three distinct beats',()=>{
  for(const [gait,beats] of [[1,4],[2,2],[3,3]] as [Gait,number][]) {
    const timing=[0,1,2,3].map(leg=>contact(gait,leg,1))
    assert.equal(new Set(timing).size,beats)
    if(gait===2) {
      assert.equal(timing[0],timing[3])
      assert.equal(timing[1],timing[2])
    }
    if(gait===3) assert.equal(contact(3,0,-1),timing[1])
  }
  for(let speed=0;speed<6.3;speed+=0.1) {
    const weights=gaitWeights(speed)
    assert.ok(weights.every(w=>w>=0&&w<=1))
    assert.ok(Math.abs(weights.reduce((a,b)=>a+b)-1)<1e-10)
    assert.ok(cadence(speed)>0)
  }
})
for(const c of Object.values(courses).flat()) {
  test(c.name+' · valid geometry and order',()=>{
    for(const p of c.track.points) {
      if(c.trail) {
        const {left,right,top,bottom}=c.trail.bounds
        assert.ok(p.x>=left&&p.x<=right&&p.z>=bottom&&p.z<=top)
        assert.ok(c.trail.distance(p.x,p.z)<.1)
      } else {
        const arena=halls[c.hall??'club']
        assert.ok(Math.abs(p.x)<arena.width/2-1 && Math.abs(p.z)<arena.length/2-1)
      }
      const sample=c.track.at(p.s)
      assert.ok(Math.hypot(sample.x-p.x,sample.z-p.z)<1e-6)
    }
    c.fences.forEach((f,i)=>{
      assert.equal(f.number,i+1)
      if(c.mode==='jump') assert.ok(f.s-(c.fences[i-1]?.s??0)>8.95)
    })
    c.figures.forEach((f,i)=>{
      assert.equal(f.from,c.figures[i-1]?.to??0)
      if(f.gait===0) {
        const target=c.track.at(f.from)
        assert.ok(Math.hypot(target.x,target.z)<1e-6)
        assert.equal(f.seconds,3)
      } else assert.ok(f.to>f.from)
    })
  })
}
for (const course of courses.jump) {
  test(course.name+' · guided at 60 and 24 Hz, every obstacle in order',()=>{
    const r=run(course,1/60)
    const slower=run(course,1/24,3,3)
    for (const ride of [r,slower]) {
      assert.equal(ride.clean,course.fences.length)
      assert.equal(ride.state.faults,0)
      assert.equal(ride.results.length,course.fences.length)
      assert.equal(ride.jumpCount,course.fences.length)
      assert.equal(ride.fallen.size,0)
    }
    assert.ok(r.score>slower.score)
    assert.ok(Math.abs(slower.time-r.time)<0.05)
  })
}
for(const course of courses.dressage) {
  test(course.name+' · complete all figures including both 3s halts',()=>{
    const ride=run(course,1/30)
    assert.ok(ride.score>9.2,course.name+' '+ride.score)
    assert.ok(ride.state.speed===0)
    assert.ok(Math.hypot(ride.state.x,ride.state.z)<.4)
    assert.equal(ride.results.length,course.figures.length)
    const halts=course.figures.filter(f=>!f.gait)
    assert.equal(halts.length,2)
    for(const halt of halts) {
      const i=course.figures.indexOf(halt)
      assert.ok(ride.results[i].at-ride.results[i-1].at>=2.999)
    }
  })
}
test('Dressage waits for the rider to actually ask for halt at X',()=>{
  const r=new Ride(courses.dressage[0])
  r.request(1)
  drive(r,()=>r.stopAtX)
  drive(r,()=>r.time>17)
  assert.ok(r.stopAtX)
  assert.equal(r.hold,0)
  r.request(0,true)
  drive(r,()=>r.hold>=2.5)
  r.request(1)
  r.advance(.1)
  assert.equal(r.hold,0)
  r.request(0,true)
  drive(r,()=>r.state.stage===2)
})
test('Wrong gait or low impulsion lowers results',()=>{
  const slower=run(courses.dressage[0],1/30,1)
  assert.ok(slower.score<8.5)
  assert.ok(slower.results.some(r=>r.score<6))
  const low=run(courses.jump[0],1/30,2)
  assert.equal(low.state.faults,0)
  const high=run(courses.jump[1],1/30,2)
  assert.equal(high.clean,0)
  assert.equal(high.fallen.size,5)
  assert.equal(high.state.faults,20)
})
test('Refusal applies once, then lines up at the same obstacle',()=>{
  const r=new Ride(courses.jump[0])
  r.request(3)
  drive(r,()=>r.recovering)
  assert.equal(r.state.faults,4)
  assert.equal(r.state.stage,0)
  assert.equal(r.refusals.length,1)
  assert.equal(r.refusals[0].name,'Hinder 1')
  assert.equal(r.refusals[0].result,'Vägran')
  assert.match(r.feedback.text,/Vägran/)
  r.returnToLine()
  assert.ok(r.recovering,'wait for the horse to settle before rejoining')
  drive(r,()=>!r.recovering)
  assert.equal(r.state.faults,4)
  assert.equal(r.target,0)
  assert.ok(r.approach!.distance>8)
  r.request(3)
  drive(r,()=>!!r.approach?.ready)
  r.jump()
  drive(r,()=>r.state.stage===1)
  assert.equal(r.state.faults,4)
})
test('Rejoining the route cannot skip the end of the arena or the first approach',()=>{
  for(const course of courses.jump) {
    const r=new Ride(course)
    r.returnToLine()
    assert.equal(r.state.progress,0)
    r.request(3)
    for(let i=0;i<2;i++) {
      drive(r,()=>!!r.approach?.ready)
      r.jump()
      drive(r,()=>r.state.stage===i+1 && !r.overJump)
    }
    const progress=r.state.progress
    const time=r.time
    r.returnToLine()
    assert.equal(r.time,time)
    assert.ok(Math.abs(r.state.progress-progress)<.01)
    assert.equal(r.target,0)
    r.request(3)
    drive(r,()=>!!r.approach?.ready)
    assert.equal(r.state.faults,0)
    assert.ok(r.time>time+3)
  }
})
test('A mistimed jump dislodges the rail, once only',()=>{
  const r=new Ride(courses.jump[0])
  r.request(3)
  drive(r,()=>r.approach!.distance<r.approach!.earliest+.4)
  r.jump()
  drive(r,()=>r.state.stage===1)
  assert.equal(r.state.faults,4)
  assert.equal(r.fallen.size,1)
  drive(r,()=>!r.overJump)
  assert.equal(r.state.faults,4)
})
test('Free riding never steers for you and never stores a long recording',()=>{
  const r=new Ride(courses.free[0],true)
  assert.equal(r.guided,false)
  r.request(3)
  drive(r,()=>r.time>2)
  assert.equal(r.state.x,courses.free[0].track.last.x)
  r.steering=1
  drive(r,()=>r.time>2.65)
  assert.ok(r.state.heading>0.5)
  assert.ok(r.state.x>courses.free[0].track.last.x)
  r.steering=0
  drive(r,()=>r.state.speed===0)
  assert.equal(r.target,0)
  assert.ok(Math.abs(r.state.x)<=10.5)
  assert.equal(r.recording.length,0)
  r.returnToLine()
  assert.equal(r.state.heading,0)
  assert.ok(!r.completed)
})
test('Replay preserves landing, endpoints, phase wrapping and resets',()=>{
  const r=run(courses.jump[2],1/50)
  const frames=r.recording
  const last=frames.at(-1)!
  assert.deepEqual(replayAt(frames,-2),frames[0])
  assert.deepEqual(replayAt(frames,1e6),last)
  const samples=[{...last,phase:.98},{...last,phase:.02}]
  assert.ok(Math.abs(replayAt(samples,1/60).phase)<.0001)
  samples[1].reset=2
  assert.equal(replayAt(samples,1/60).phase,.98)
  assert.ok(frames.some(s=>s.jump>.48&&s.jump<.55))
  assert.equal(last.stage,6)
  assert.ok(Math.abs(last.elapsed-r.time)<.01)
})
function withStorage(t:import('node:test').TestContext,storage:object) {
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage})
  t.after(()=>{
    if(old) Object.defineProperty(globalThis,'localStorage',old)
    else Reflect.deleteProperty(globalThis,'localStorage')
  })
}
test('Score persistence across starts and Swedish formatting',t=>{
  const save=new Map<string,string>()
  withStorage(t,{getItem:(k:string)=>save.get(k),setItem:(k:string,v:string)=>save.set(k,v)})
  const p=new Player(false)
  const ride=run(courses.jump[0],1/60)
  assert.equal(p.finish(ride),true)
  assert.equal(p.finish(ride),false)
  const bad=run(courses.jump[0],1/60,2)
  assert.equal(p.finish(bad),false)
  assert.equal(p.stats.records['jump-0'].time,ride.time)
  assert.equal(p.stats.clean,12)
  p.options.evening=true
  p.options.selected.free=2
  p.save()
  const restored=new Player(true)
  assert.equal(restored.storage,true)
  assert.deepEqual(restored.stats,p.stats)
  assert.deepEqual(restored.options,p.options)
  assert.equal(elapsedText(72.63),'1:12,6')
  assert.equal(elapsedText(60,false),'1:00')
})
test('Blocked local storage still allows playing and records for the current visit',t=>{
  const blocked=()=>{throw new Error('Storage disabled')}
  withStorage(t,{getItem:blocked,setItem:blocked})
  const p=new Player(false)
  assert.equal(p.storage,false)
  assert.ok(p.finish(run(courses.jump[0],1/30)))
  assert.equal(p.stats.clean,4)
  assert.equal(p.storage,false)
})
test('Stationary turns have steps, leave the timer stopped and do not drift',()=>{
  const r=new Ride(courses.free[0])
  r.steering=-1
  const p={...r.state}
  let contacts=0
  for(let i=0;i<60;i++) {
    r.advance(1/60)
    contacts+=r.sounds.filter(e=>e.type==='step').length
  }
  assert.ok(contacts>=2)
  assert.ok(r.state.heading<-.6)
  assert.equal(r.time,0)
  assert.equal(r.state.x,p.x)
  assert.equal(r.state.z,p.z)
  r.steering=0
  for(let i=0;i<120;i++) r.advance(1/60)
  assert.ok(Math.abs(r.state.turnRate)<.001)
})
test('Group lesson keeps spacing around the oval and lets riders leave',()=>{
  const r=new Ride(courses.free[2])
  const school=r.school!
  r.followGroup()
  let beats=0
  for(let i=0;i<2400;i++){
    const s=r.advance(1/30)
    if(r.target!==school.target) r.request(school.target)
    const gap=Math.hypot(s.x-school.group[0].x,s.z-school.group[0].z)
    assert.ok(gap>=3.2&&gap<=8)
    assert.ok(Math.abs(s.x)<9.2&&Math.abs(s.z)<19)
    beats+=r.sounds.filter(e=>e.type==='school').length
  }
  assert.ok(beats>35)
  assert.ok(r.state.distance>170)
  r.steering=-1
  r.advance(.2)
  assert.ok(!school.following)
  r.returnToLine()
  assert.equal(r.state.speed,0)
  assert.ok(Math.hypot(r.state.x-school.group[0].x,r.state.z-school.group[0].z)>5)
})
test('The group stops behind a halted player and does not allow jumping into another horse',()=>{
  const r=new Ride(courses.free[2])
  r.request(3)
  drive(r,()=>r.state.speed>3)
  r.jump()
  assert.equal(r.jumpCount,0)
  assert.match(r.feedback.text,/andra hästarna/)
  r.request(0,true)
  drive(r,()=>r.time>91,100,.1)
  for(const a of r.school!.group) {
    assert.ok(Math.hypot(a.x-r.state.x,a.z-r.state.z)>2.8)
    assert.ok(a.speed<.01)
  }
})
