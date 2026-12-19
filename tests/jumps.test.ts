import assert from 'node:assert/strict'
import test from 'node:test'
import { courses } from '../src/sim/course'
import { jumpInfo, Ride, takeoffSpeed } from '../src/sim/ride'
import { horseGeometry } from './geometry'
import { landing } from '../src/sim/motion'

test('All four animated hooves clear the actual rails, including the back of an oxer',async()=>{
  const {clearance}=await horseGeometry()
  for(const mount of [0,1]) for(const course of courses.jump) {
    const ride=new Ride(course,true,mount)
    for(const fence of course.fences.slice(0,2)) {
      for(const speed of fence.height<=.6?[3.35,5.45]:[5.08,5.45,6.14]) {
        const a=jumpInfo({...ride.state,speed},fence)
        for(const z of fence.oxer?[0,.522]:[0]) {
          for(const d of [a.ideal,a.latest]) {
            const drop=(fence.oxer&&!z)?.087:0
            const {gap}=clearance(fence.height,takeoffSpeed(speed),d,z,.4,drop,ride.state.size)
            assert.ok(gap.every(n=>Number.isFinite(n)&&n>0),
              `height factor ${ride.state.size}, ${fence.height} m, width ${z}, speed ${speed}, takeoff ${d}, clearance ${gap}`)
          }
        }
      }
    }
  }
})

test('Takeoff keeps both hind feet on the sand and landing meets the forefoot beat',async()=>{
  const {horse}=await horseGeometry()
  for(const mount of [0,1]) for(const course of courses.jump) {
    const r=new Ride(course,true,mount)
    r.request(3)
    let impulses=0,landings=0
    let feet:number[]=[]
    for(let i=0;i<120*35&&!r.completed;i++) {
      if(r.approach?.ready) r.jump()
      const s=r.advance(1/120)
      if(!r.overJump) {feet=[];continue}
      horse.pose(s)
      if(s.jump>.111 && s.jump<.154) {
        const z=horse.legs.slice(2).map(({hoof})=>{
          assert.ok(Math.abs(hoof.y-.02)<.003,'missing hind support')
          return hoof.z*1.085*s.size+s.distance
        })
        if(!feet.length) {feet=z;impulses++}
        assert.ok(z.every((point,i)=>Math.abs(point-feet[i])<.003),'sliding hind foot')
      }
      const event=r.sounds.find(e=>e.type==='land')
      if(event) {
        const fore=event.leg!
        assert.ok(s.jump>=landing && s.jump<landing+.011)
        assert.ok(horse.legs[fore].hoof.y<.032,'landing sound should coincide with contact')
        assert.ok(horse.legs[1-fore].hoof.y>.05,'other foreleg should land later')
        landings++
      }
    }
    assert.ok(r.completed)
    assert.equal(impulses,course.fences.length)
    assert.equal(landings,course.fences.length)
  }
})
