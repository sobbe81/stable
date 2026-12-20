import {
  BoxGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial,
  PlaneGeometry, Scene, type Texture,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { randomSeed } from '../sim/math'
import type { Trail } from '../sim/trail'
import { painted } from './arena'

/** Board by board construction, merged into one draw call for each structure. */
class Timber {
  pieces:BoxGeometry[]=[]
  board(x:number,y:number,z:number,w:number,h:number,d:number,colour:number|string,roll=0,pitch=0) {
    const piece=new BoxGeometry(w,h,d)
    const rgb=new Color(colour),colors:number[]=[]
    for(let i=0;i<24;i++) colors.push(rgb.r,rgb.g,rgb.b)
    piece.setAttribute('color',new Float32BufferAttribute(colors,3))
    piece.rotateZ(roll)
    piece.rotateX(pitch)
    piece.translate(x,y,z)
    this.pieces.push(piece)
  }
  finish(parent:Group,wood:Texture) {
    const geo=mergeGeometries(this.pieces)
    const mat=new MeshLambertMaterial({vertexColors:true,map:wood})
    mat.color.setScalar(1.48)
    const mesh=new Mesh(geo,mat)
    mesh.castShadow=mesh.receiveShadow=true
    parent.add(mesh)
    this.pieces=[]
  }
}
function plate(group:Group,label:string,w:number,h:number,y:number,z:number,colour:string) {
  const map=painted(768,186,ctx=>{
    ctx.fillStyle='#192e26'
    ctx.fillRect(0,0,768,186)
    ctx.strokeStyle='#d5c79e'
    ctx.lineWidth=4
    ctx.strokeRect(12,12,744,162)
    ctx.fillStyle=colour
    ctx.beginPath()
    ctx.arc(72,93,26,0,Math.PI*2)
    ctx.fill()
    ctx.fillStyle='#fff4d8'
    ctx.textBaseline='middle'
    ctx.font='bold 83px Georgia, serif'
    ctx.textAlign='center'
    ctx.fillText(label,418,99,589)
  })
  const mesh=new Mesh(new PlaneGeometry(w,h),new MeshLambertMaterial({map}))
  mesh.position.set(0,y,z)
  group.add(mesh)
}

function stable(scene:Scene,wood:Texture) {
  const group=new Group()
  group.position.set(10,1.58,-1)
  group.rotation.y=-Math.PI*.5
  const b=new Timber(),red=0x9b251c,trim=0xfff3dc,roof=0x393e3d
  b.board(0,1.42,0,14,4.52,7.8,red)
  b.board(0,-.08,0,14.18,.49,8,0x95948c)
  for(let i=-34;i<=34;i++) b.board(i*.202,1.94,3.913,.032,3.52,.045,0x7d1f17)
  for(const s of [-1,1]) {
    b.board(7*s,1.92,3.92,.17,3.65,.17,trim)
    b.board(0,4.63,s*2.15,15.2,.19,4.9,roof,0,.47*s)
    b.board(0,3.54,4.29*s,15.1,.16,.15,trim)
    b.board(0,5.75,0,15.3,.14,.29,roof)
    for(let j=0;j<20;j++) {
      const z=j*.196,h=(20-j)*.1
      b.board(7*s,3.67+h*.5,z,.1,h,.2,red)
      b.board(7*s,3.67+h*.5,-z,.1,h,.2,red)
    }
    for(const side of [-1,1]) b.board(7.56*s,4.58,2.1*side,.17,.22,4.93,trim,0,.47*side)
    for(let i=0;i<2;i++) {
      const x=s*(2.94+2.57*i)
      b.board(x,2,3.98,1.62,1.52,.15,trim)
      b.board(x,2,4.07,1.44,1.37,.05,0x36505a)
      for(const j of [0,1]) b.board(x,2+(j-.5)*.454,4.11,1.53,.042,.04,trim)
      b.board(x,2,4.11,.056,1.42,.045,trim)
      b.board(x,1.24,4.12,1.75,.089,.23,trim)
    }
    b.board(s*.86,1.42,4,1.677,2.81,.16,0x3e382e)
    for(const j of [-1,1]) b.board(s*.86,1.42,4.1,.087,3.17,.094,trim,.53*j)
    b.board(s*1.73,1.42,4.084,.13,2.86,.13,trim)
  }
  b.board(0,2.83,4.097,3.56,.14,.13,trim)
  plate(group,'LINDÄNGEN',2.45,.59,3.205,4.054,'#ecd18e')
  for(const side of [-1,1]) {
    for(let i=0;i<=3;i++) {
      const x=side*(2.23+2*i)
      b.board(x,.39,6.26,.15,1.65,.15,0xbcaa8b)
      if(i) for(const h of [.48,.99]) b.board(x-side,h,6.26,2.03,.12,.064,0xc9bd9e)
    }
  }
  b.finish(group,wood)
  scene.add(group)
}
function bridge(scene:Scene,trail:Trail,wood:Texture) {
  const g=new Group(),b=new Timber(),rnd=randomSeed(918)
  g.position.set(trail.bridge.x,.6,trail.bridge.z)
  for(let i=0;i<46;i++) b.board(0,-.067,(i-22.5)*.235,3.524,.134,.231,
    rnd()>.56?0xb6936f:rnd()>.46?0xc6a480:0xa58869)
  for(const side of [-1,1]) {
    const x=side*1.658
    b.board(x,-.247,0,.22,.316,10.82,0x876846)
    for(let j=-3;j<=3;j++) {
      b.board(x,.22,j*1.76,.154,1.9,.154,0x886141)
      b.board(x,1.17,j*1.76,.181,.045,.181,0x514438)
      for(const h of [.48,.99]) b.board(x-side*.109,h,j*1.76,.046,.039,.037,0x292a20)
      if(j<3) b.board(x,.74,j*1.76+.88,.07,.092,1.953,0x987754,0,j%2?.484:-.484)
    }
    b.board(x,1.067,0,.155,.134,10.78,0xb58a5d)
    b.board(x,.46,0,.129,.124,10.78,0x947451)
    b.board(x,.073,0,.14,.13,10.78,0x614d39)
  }
  b.finish(g,wood)
  scene.add(g)
}
function jetty(scene:Scene,trail:Trail,wood:Texture) {
  const p=trail.marks.find(m=>m.kind==='lake')!
  const {lake:l}=trail
  const angle=Math.atan2(l.x-p.x,l.z-p.z)
  const dx=Math.sin(angle),dz=Math.cos(angle)
  let d=0
  while(trail.shore(p.x+dx*d,p.z+dz*d)>2.1) d+=.1
  const g=new Group(),b=new Timber()
  g.position.set(p.x+d*dx,.17,p.z+d*dz)
  g.rotation.y=angle
  for(let j=0;j<33;j++) b.board(0,-.054,j*.212,j>25?4.12:1.75,.11,.203,j%3?0xb69572:0xc2a17a)
  for(const s of [-1,1]) for(const j of [0,1,2,3]) {
    const x=s*(j===3?1.95:.81),z=j*2.18+.08
    b.board(x,-.24,z,.135,1.42,.135,0x896746)
    b.board(x,.46,z,.146,.06,.146,0x594735)
    b.board(x,.34,z,.142,.08,.142,0xd4c59f)
  }
  // An upturned little red rowing boat on the waterward side.
  for(let j=0;j<24;j++) {
    const z=j/23,h=Math.sin(z*Math.PI)**.62
    b.board(1.94,-.296,1.4+3.46*z,.18+1.12*h,.25*h+.12,.157,0x9e3724)
    for(const s of [-1,1]) b.board(1.94+s*(.07+.526*h),-.236+.034*h,1.4+3.46*z,.093,.052,.164,0xf0e3c6)
  }
  b.finish(g,wood)
  scene.add(g)
}
export function landmarks(scene:Scene,trail:Trail,wood:Texture) {
  stable(scene,wood)
  bridge(scene,trail,wood)
  jetty(scene,trail,wood)
  for(const {label,point:p} of trail.signs) {
    const g=new Group(),b=new Timber()
    g.rotation.y=p.heading+Math.PI-.17
    g.position.set(p.x,trail.ground(p.x,p.z),p.z)
    b.board(0,.66,0,.118,1.78,.118,0x8e704c)
    b.board(0,1.288,.057,1.5,.4,.086,0x584939)
    b.board(0,.947,0,.13,.127,.13,trail.route.colour)
    plate(g,label,1.448,.354,1.288,.105,trail.route.colour)
    b.finish(g,wood)
    scene.add(g)
  }
  const route=new Group()
  // Painted trail blazes sit on the side of the path, leaving the view of
  // the ground free. Their bright band matches the one on the route map.
  const posts=new Timber()
  for(let s=8;s<trail.track.length-10;s+=15) {
    if(trail.marks.some(m=>Math.abs(s-m.s)<9)) continue
    const p=trail.track.at(s),dx=Math.cos(p.heading),dz=-Math.sin(p.heading)
    const x=p.x-1.88*dx,z=p.z-1.88*dz,y=trail.ground(x,z)
    posts.board(x,y+.36,z,.11,1.11,.11,0x88694f)
    posts.board(x,y+.72,z,.116,.166,.116,0xfff4dd)
    posts.board(x,y+.72,z,.121,.121,.121,trail.route.colour)
  }
  posts.finish(route,wood)
  scene.add(route)
  return route
}
