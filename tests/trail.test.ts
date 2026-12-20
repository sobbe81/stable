import test from 'node:test'
import assert from 'node:assert/strict'
import { courses } from '../src/sim/course'
import { Ride,replayAt } from '../src/sim/ride'
import { horses } from '../src/sim/stable'
import { Player } from '../src/ui/player'

function finish(ride:Ride,dt:number) {
  let peak=0
  for(let i=0;i<650/dt && !ride.completed;i++) {
    ride.advance(dt)
    peak=Math.max(peak,ride.deviated)
    if(!ride.target && !ride.finishing) assert.fail('Unexpected stop · '+ride.feedback.text)
  }
  assert.ok(ride.completed)
  assert.ok(peak<.72,'off line by '+peak)
  assert.equal(ride.state.speed,0)
  assert.equal(ride.state.reset,0)
  assert.equal(ride.jumpCount,0)
  assert.equal(ride.state.faults,0)
}
for(const [i,c] of courses.trail.entries()) {
  const trail=c.trail!
  test(c.name+' · traversable ground, water, bridge and signs agree with the route',()=>{
    trail.populate()
    const {bridge,lake}=trail
    assert.ok(trail.trees.length>500)
    assert.ok(trail.track.length>250)
    assert.ok(Math.hypot(trail.track.last.x,trail.track.last.z)<.01)
    assert.equal(trail.blocked(lake.x,lake.z),'Vattenbrynet')
    assert.ok(trail.ground(bridge.x,bridge.z)<-.18)
    assert.equal(trail.height(bridge.x,bridge.z),.6)
    assert.equal(trail.blocked(bridge.x+1.5,bridge.z),'Broräcket')
    assert.equal(trail.blocked(bridge.x-1.5,bridge.z),'Broräcket')
    for(const {point:p} of trail.signs) assert.equal(trail.blocked(p.x,p.z),'Vägskylten')
    for(const p of trail.track.points) {
      assert.equal(trail.blocked(p.x,p.z),'')
      const {y,gx,gz}=trail.slope(p.x,p.z)
      assert.ok(Number.isFinite(y) && Math.hypot(gx,gz)<.25)
      assert.ok(y>.07,'Water above the path at '+p.s+' m')
    }
    const first=trail.trees[0],count=trail.trees.length
    trail.populate()
    assert.equal(trail.trees[0],first)
    assert.equal(trail.trees.length,count)
  })
  for(const gait of [1,2,3] as const) test(c.name+' · complete at gait '+gait+' on a different mount',()=>{
    const r=new Ride(c,true,(i*3+gait-1)%horses.length,gait!==2)
    assert.ok(r.guided)
    r.request(gait)
    r.jump()
    assert.ok(!r.preparing&&!r.overJump)
    finish(r,gait===1?.2:gait===2?1/45:1/30)
    assert.equal(r.state.stage,trail.marks.length)
    assert.deepEqual(r.results.map(v=>v.name),trail.marks.map(m=>m.name))
    assert.ok(Math.abs(r.state.distance-c.track.length)<c.track.length*.008)
    assert.ok(Math.hypot(r.state.x,r.state.z)<.56)
    assert.equal(r.landmark,undefined)
    assert.ok(r.recording.length>r.time*29)
    for(const [index,result] of r.results.entries()) {
      const frame=replayAt(r.recording,result.at)
      const mark=trail.marks[index]
      assert.ok(Math.hypot(mark.x-frame.x,mark.z-frame.z)<.75)
    }
  })
}
test('Trail · a turn away from the trail cannot shortcut to the end or cross the yard',()=>{
  const r=new Ride(courses.trail[0],false,1,true)
  const {state:s,course:c}=r
  assert.ok(!r.guided)
  s.heading=Math.PI
  r.request(1)
  for(let i=0;i<34;i++) r.advance(.2)
  assert.equal(s.stage,0)
  assert.equal(s.progress,0)
  assert.ok(s.z<-7)
  const distance=s.distance
  r.returnToLine()
  assert.equal(s.distance,distance)
  assert.equal(s.z,0)
  s.heading=Math.PI/2
  r.request(2)
  for(let i=0;i<18;i++) r.advance(.2)
  assert.equal(s.speed,0)
  assert.ok(s.x<3 && s.x>1)
  assert.match(r.feedback.text,/Stallplanen/)
  r.returnToLine()
  r.assist=true
  r.request(3)
  for(let i=0;i<70;i++) r.advance(.2)
  const stage=s.stage,progress=s.progress
  assert.ok(stage>0 && progress>35)
  r.returnToLine()
  assert.equal(s.stage,stage)
  assert.equal(s.progress,progress)
  assert.equal(s.speed,0)
  assert.ok(c.trail!.distance(s.x,s.z)<.05)
})
test('Trail · completed tours are counted locally without a competitive record',t=>{
  let storage=JSON.stringify({options:{mode:'jump',selected:{jump:1}},stats:{sessions:2,distance:32}})
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>storage,setItem:(_:string,x:string)=>storage=x}})
  t.after(()=>old?Object.defineProperty(globalThis,'localStorage',old):Reflect.deleteProperty(globalThis,'localStorage'))
  const p=new Player(false)
  assert.equal(p.options.bareback,false)
  assert.equal(p.options.selected.jump,1)
  p.options.bareback=true
  p.options.mode='trail'
  p.options.selected.trail=1
  const r=new Ride(p.course,true,0,true)
  r.request(3)
  r.advance(.2)
  assert.equal(p.finish(r),false)
  assert.equal(p.stats.sessions,3)
  assert.equal(p.stats.outings[p.course.id],undefined)
  const other=new Ride(p.course,true,0,true)
  other.request(3)
  finish(other,.1)
  assert.equal(p.finish(other),false)
  const q=new Player(false)
  assert.ok(q.options.bareback)
  assert.equal(q.options.mode,'trail')
  assert.equal(q.options.selected.trail,1)
  assert.equal(q.stats.sessions,4)
  assert.deepEqual(q.stats.outings,{[p.course.id]:1})
  assert.deepEqual(q.stats.records,{})
  assert.ok(q.stats.distance>p.course.track.length+31)
})
