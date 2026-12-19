import test from 'node:test'
import assert from 'node:assert/strict'
import { courses, type Course } from '../src/sim/course'
import { Ride, replayAt } from '../src/sim/ride'
import { aidWindow, back, canterMask, leg, legs, rein, reins } from '../src/sim/signals'
import { opposite, type Direction } from '../src/sim/stable'
import { suggestion } from '../src/ui/riding'

function step(r:Ride,seconds:number) {
  for(let i=0;i<Math.round(seconds*60);i++) r.advance(1/60)
}
function tap(r:Ride,mask:number) {
  r.hands.press(mask)
  r.hands.release(mask)
}
function pair(r:Ride,a:number,b:number,delay=.3) {
  tap(r,a)
  step(r,delay)
  tap(r,b)
}
function moving(gait=1,course=courses.free[0]) {
  const r=new Ride(course)
  tap(r,legs)
  step(r,.62)
  if(gait>1) {
    tap(r,legs)
    step(r,.7)
  }
  return r
}

test('Two individual taps, one shortcut and both thumbs give identical gaits',()=>{
  for(const style of ['separate','together','shortcut']) {
    const r=new Ride(courses.free[0])
    for(const [a,b,gait] of [[4,8,1],[8,4,2],[1,2,1],[2,1,0]]) {
      if(style==='separate') pair(r,a,b)
      else if(style==='shortcut') tap(r,a|b)
      else {
        r.hands.press(a)
        r.hands.press(b)
        r.hands.release(b)
        r.hands.release(a)
      }
      assert.equal(r.target,gait,style)
      step(r,.2)
      assert.equal(r.state.signals,a|b)
      assert.equal(r.hands.pending,0)
      assert.equal(r.state.turnRate,0)
      assert.equal(r.state.lateral,0)
      step(r,.55)
      assert.equal(r.gait,gait)
    }
  }
})

test('Pairing starts on release, expires predictably and offers a slower setting',()=>{
  for(const slow of [false,true]) {
    const r=new Ride(courses.jump[0])
    r.extraTime=slow
    tap(r,4)
    step(r,aidWindow(slow)/2)
    assert.ok(Math.abs(r.hands.remaining-.5)<.02)
    step(r,aidWindow(slow)/2+.05)
    assert.equal(r.hands.pending,0)
    tap(r,8)
    assert.equal(r.target,0)
    assert.equal(r.time,0)
    step(r,aidWindow(slow)-.05)
    tap(r,4)
    assert.equal(r.target,1)
    r.hands.press(16)
    step(r,3)
    r.hands.release(16)
    assert.equal(r.hands.pending,16)
    step(r,aidWindow(slow)-.05)
    tap(r,8)
    assert.equal(r.target,3)
    assert.equal(r.hands.lead,-1)
  }
})

test('A slow swipe never initiates a turn or lateral steps while crossing the shortcut buttons',()=>{
  for(const first of [1,4]) {
    const r=moving()
    r.hands.press(first)
    step(r,.15)
    r.hands.glide(first,true)
    step(r,2)
    assert.equal(r.state.turnRate,0)
    assert.equal(r.state.lateral,0)
    assert.equal(r.target,1)
    tap(r,first*2)
    r.hands.release(first)
    assert.equal(r.target,first===1?0:2)
  }
})
test('Pausing or losing capture discards all pending pressure without changing the gait',()=>{
  const r=moving()
  r.hands.press(4)
  step(r,.4)
  assert.ok(r.hands.yielding)
  r.hands.cancel()
  tap(r,8)
  step(r,1.3)
  assert.equal(r.target,1)
  assert.equal(r.hands.active,0)
  assert.equal(r.hands.pending,0)
  assert.ok(Math.abs(r.state.lateral)<.01)
  assert.equal(r.state.signals,0)
})

for(const side of [1,-1] as const) {
  test('Rein '+side+' · a tap flexes, a hold steers and release straightens',()=>{
    const r=moving()
    tap(r,rein(side))
    step(r,.16)
    assert.equal(r.state.turnRate,0)
    assert.ok(side*r.state.flexion>.28)
    r.hands.press(rein(side))
    step(r,.8)
    assert.ok(r.hands.turning)
    assert.ok(side*r.state.turnRate>1)
    assert.ok(side*r.state.heading>.49)
    r.hands.release(rein(side))
    step(r,.6)
    assert.ok(Math.abs(r.state.turnRate)<.01)
    assert.ok(Math.abs(r.state.flexion)<.01)
    assert.equal(r.hands.pending,0)
  })
  test('Leg yield '+side+' · forward and sideways with neck away from travel',()=>{
    for(const hold of [true,false]) {
      const r=moving(2)
      const calf=leg(-side)
      const start={...r.state}
      if(hold) r.hands.press(calf)
      else pair(r,calf,rein(side))
      step(r,1)
      assert.ok(r.state.lateral*side>.7)
      assert.ok(side*r.state.flexion<-.54)
      assert.ok((r.state.x-start.x)*side>.48)
      assert.ok(r.state.z-start.z>3)
      assert.equal(r.state.turnRate,0)
      assert.ok(Math.abs(Math.hypot(r.state.x-start.x,r.state.z-start.z)-(r.state.distance-start.distance))<.035)
      if(hold) r.hands.release(calf)
      step(r,1)
      assert.ok(Math.abs(r.state.lateral)<.01)
    }
  })
  test('Departure '+side+' · either order, then trot before changing leads',()=>{
    for(const [first,last] of [[back(-side),leg(side)],[leg(side),back(-side)]]) {
      const r=moving(2)
      tap(r,first)
      step(r,.86)
      assert.equal(r.target,2)
      assert.equal(r.state.lateral,0)
      tap(r,last)
      step(r,.24)
      assert.equal(r.state.signals,canterMask(side))
      assert.ok((side===1?r.state.backR:r.state.backL)>.8)
      step(r,.8)
      assert.equal(r.gait,3)
      assert.equal(r.state.lead,side)
      r.hands.tap(canterMask(opposite(side)))
      assert.equal(r.hands.effect,'wrong')
      assert.equal(r.hands.lead,side)
      tap(r,reins)
      step(r,.75)
      assert.equal(r.gait,2)
      r.hands.tap(canterMask(opposite(side)))
      step(r,1)
      assert.equal(r.state.lead,-side)
    }
  })
}
test('An impossible request cannot jump straight from halt to canter',()=>{
  const r=new Ride(courses.jump[0])
  pair(r,16,8)
  assert.equal(r.hands.effect,'wrong')
  assert.equal(r.target,0)
  assert.equal(suggestion(r),legs)
  pair(r,4,16)
  assert.equal(r.hands.pending,16)
  assert.equal(r.target,0)
  tap(r,legs)
  assert.equal(r.hands.pending,0)
  assert.equal(r.target,1)
})
test('Half halt rebalances the current gait, holding both reins stops completely',()=>{
  const r=moving(2)
  const {collection}=r.state
  pair(r,reins,legs,.21)
  assert.equal(r.hands.effect,'balance')
  assert.equal(r.target,2)
  step(r,.21)
  assert.ok(r.state.collection>collection+.15)
  assert.equal(r.state.signals,legs|reins)
  step(r,1)
  r.hands.tap(canterMask(-1))
  step(r,1)
  pair(r,reins,legs,.22)
  assert.equal(r.target,3)
  assert.equal(r.hands.lead,-1)
  r.hands.press(reins)
  step(r,1.7)
  assert.equal(r.target,0)
  assert.equal(r.state.speed,0)
  r.hands.release(reins)
})
test('A real turn leaves the riding group, a preparatory touch does not',()=>{
  const r=new Ride(courses.free[2])
  r.followGroup()
  tap(r,1)
  step(r,.3)
  assert.ok(r.school?.following)
  r.hands.press(1)
  step(r,.53)
  assert.equal(r.school?.following,false)
  assert.ok(r.hands.turning)
})

/** Complete a ride from the same hints as a player. Only touch the actual
 * pads. Never force a gait, steer the horse by code or reposition it. */
function round(course:Course,wrong=false) {
  const r=new Ride(course)
  let allow=0
  for(let i=0;i<60*200 && !r.completed;i++) {
    const a=r.approach
    if(a?.ready && a.distance<=a.ideal+.64 && !r.preparing && !r.overJump) r.jump()
    else if(allow<=i && !r.preparing && !r.overJump && !r.finishing) {
      let mask=suggestion(r)
      if(wrong && r.figure?.lead) {
        if(r.target===3) mask=0
        else if(r.target===2) mask=canterMask(opposite(r.figure.lead))
      }
      if(mask) {
        if(mask===legs || mask===reins) tap(r,mask)
        else if(mask&legs && mask&reins) {
          pair(r,mask&legs,mask&reins,.22)
          assert.ok(r.hands.shaping)
          assert.equal(r.hands.yielding,false)
        } else {
          const side:Direction=mask===canterMask(1)?1:-1
          pair(r,back(-side),leg(side),.22)
        }
        allow=i+22
      }
    }
    r.advance(1/60)
    assert.ok(!r.recovering,course.id+' '+r.state.stage+' '+r.feedback.text)
  }
  assert.ok(r.completed,course.id+' '+r.state.stage+' '+r.feedback.text)
  assert.equal(r.state.reset,0)
  return r
}
for(const c of courses.jump) {
  test(c.name+' · walk, trot, canter and clear every fence with the pads',()=>{
    const r=round(c)
    assert.equal(r.state.faults,0)
    assert.equal(r.clean,c.fences.length)
    const frame=r.recording.find(f=>f.response==='gallop' && f.signals&48)!
    assert.ok(frame)
    assert.equal(replayAt(r.recording,frame.elapsed).signals,frame.signals)
    assert.ok(r.recording.some(f=>f.response==='jump' && f.jump>=0))
  })
}
for(const c of courses.dressage) {
  test(c.name+' · use both reins at X and individual leg positions for each departure',()=>{
    const r=round(c)
    assert.equal(r.results.length,c.figures.length)
    assert.ok(r.score>9,c.name+' '+r.score)
    for(const [i,f] of c.figures.entries()) {
      if(f.gait===0) assert.ok(r.results[i].at-r.results[i-1].at>=2.999)
      if(f.lead) assert.ok(r.recording.some(s=>s.stage===i && s.lead===f.lead && s.speed>4.5))
    }
    assert.ok(r.recording.some(f=>f.signals===reins && f.response==='halt'))
    assert.ok(r.recording.some(f=>f.response==='bend' && Math.abs(f.flexion)>.36 && Math.abs(f.lateral)<.01))
  })
}
test('The wrong lead changes the grade and gives specific feedback',()=>{
  const c=courses.dressage[1]
  const i=c.figures.findIndex(f=>f.lead)
  const good=round(c),wrong=round(c,true)
  assert.ok(good.results[i].score>wrong.results[i].score+2)
  assert.match(wrong.results[i].result,/höger galopp/)
})

test('The same contacts support a deliberate turn and give a leg yield on the straight',()=>{
  const r=moving()
  r.hands.press(1)
  step(r,.56)
  r.hands.release(1)
  step(r,.16)
  assert.equal(r.hands.corner,1)
  pair(r,4,2,.87)
  step(r,.2)
  assert.ok(r.hands.shaping)
  assert.ok(!r.hands.yielding)
  assert.ok(r.state.flexion>.28 && r.state.backR>.5)
  step(r,1.35)
  assert.equal(r.hands.corner,0)
  pair(r,2,4,.3)
  step(r,.2)
  assert.ok(!r.hands.shaping)
  assert.ok(r.hands.yielding)
  assert.ok(r.state.lateral<-.44)
})

test('Lifting just one thumb releases a sustained pair, without starting an accidental halt',()=>{
  const r=moving(2)
  r.hands.press(1)
  r.hands.press(2)
  step(r,.2)
  r.hands.release(1)
  step(r,.7)
  assert.equal(r.target,1)
  assert.equal(r.state.turnRate,0)
  r.hands.release(2)
  assert.equal(r.hands.active,0)
})

test('Extra time tolerates slower touches as well as a wider gap between taps',()=>{
  const r=moving()
  r.extraTime=true
  r.hands.press(4)
  step(r,.31)
  r.hands.release(4)
  step(r,2.1)
  assert.equal(r.state.lateral,0)
  tap(r,8)
  assert.equal(r.target,2)
})

test('The guided lead change happens during suspension on the diagonal of Mästarbanan',()=>{
  const r=round(courses.jump[2])
  const change=r.recording.filter((s,i,a)=>i && s.lead!==a[i-1].lead && s.jump>0)
  assert.equal(change.length,1)
  assert.equal(change[0].lead,1)
  assert.ok(change[0].jump>=.66 && change[0].jump<.71)
  assert.ok(r.recording.some(s=>s.landingLead===1 && s.lead===-1 && s.jump>.45))
})

test('Independent steering preserves a rider-selected lead over a jump',()=>{
  const r=new Ride(courses.jump[0],false)
  tap(r,legs)
  step(r,.56)
  r.hands.tap(canterMask(1))
  for(let i=0;i<60*6 && !r.clean;i++) {
    if(r.approach?.ready) r.jump()
    r.advance(1/60)
  }
  assert.equal(r.clean,1)
  step(r,.85)
  assert.equal(r.hands.lead,1)
  assert.equal(r.state.lead,1)
})

test('Keyboard shortcuts animate the same aids as the touch pads',()=>{
  const r=new Ride(courses.jump[0])
  r.hands.selectGait(3)
  step(r,.2)
  assert.equal(r.state.signals,canterMask(-1))
  assert.equal(r.state.response,'gallop')
  r.hands.selectGait(2)
  step(r,.15)
  assert.equal(r.state.signals,reins)
  step(r,.6)
  r.steering=1
  step(r,.2)
  assert.ok(r.state.handL>.7)
  assert.equal(r.state.signals,1)
  assert.equal(r.state.response,'turn')
})
