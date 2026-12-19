import {
  AdditiveBlending, BackSide, CanvasTexture, Color, CylinderGeometry, DirectionalLight,
  FogExp2, Group, HemisphereLight, LinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  RepeatWrapping, Scene, Sprite, SpriteMaterial, SRGBColorSpace, Texture,
  TextureLoader, Vector2,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { halls, type Hall } from '../sim/stable'
import { randomSeed, smooth } from '../sim/math'
import arenaURL from '../../assets/models/arena.glb?url'
import lightURL from '../../assets/materials/light.webp'
import eveningURL from '../../assets/materials/evening.webp'
import pineURL from '../../assets/materials/pine.webp'
import sandURL from '../../assets/materials/sand.webp'
import sandNormalURL from '../../assets/materials/sand-normal.webp'
import skyURL from '../../assets/materials/outside.webp'

export function painted(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  paint(ctx)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function radial(stops: [number, number][], size=128) {
  return painted(size,size,ctx=>{
    const r = size/2
    const grad = ctx.createRadialGradient(r,r,0,r,r,r)
    for (const [pos,alpha] of stops) grad.addColorStop(pos,`rgba(255,255,255,${alpha})`)
    ctx.fillStyle=grad
    ctx.fillRect(0,0,size,size)
  })
}

// Riding sand is displaced by the hooves. The track is more heavily worked
// near the boards and breaks up the repeating small-scale grain in the sand.
function sandMaterial(ground: Texture, relief: Texture, lightMap: Texture, gain: number) {
  const mat = new MeshStandardMaterial({
    map: ground, normalMap: relief, normalScale: new Vector2(0.65,0.65),
    lightMap, lightMapIntensity: gain, roughness: 0.96, metalness: 0,
  })
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vSand;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nvSand = position;')
    shader.fragmentShader = 'varying vec3 vSand;\n'+shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>','#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 sandP = vSand.xz;
        vec2 bend = abs(sandP) - vec2(5.5,15.5);
        float rail = length(max(bend,0.0)) + min(max(bend.x,bend.y),0.0) - 3.82;
        vec3 coarse = texture2D(map, (mat2(.347,.572,-.572,.347)*vMapUv)*0.43).rgb;
        diffuseColor.rgb = diffuseColor.rgb * vec3(1.34,1.22,1.22) *
          (0.778 + coarse.r*1.41) * (1.0 - 0.17 * exp(-rail*rail*2.7));
        diffuseColor.rgb *= 1.0 - 0.055*exp(-rail*rail*1.4) *sin(rail*21.0 + coarse.g*12.0);
      `)
      .replace('#include <opaque_fragment>', `
        // Baked bounce light + the moving horse and pole shadows.
        vec3 lmap = texture2D(lightMap, vLightMapUv).rgb * lightMapIntensity * RECIPROCAL_PI;
        vec3 nrm = inverseTransformDirection(normal,viewMatrix);
        float facing = dot(nrm,normalize(vec3(-1.,0.43,0.46)));
        float shadow = getShadowMask();
        float daylight = smoothstep(0.52,1.19,lmap.r);
        vec3 shade = mix(vec3(0.45,0.43,0.45),vec3(0.19,0.205,0.23),daylight);
        outgoingLight = diffuseColor.rgb * (lmap + vec3(0.031,0.026,0.023)) *
          mix(shade, vec3(1.0), shadow) * clamp(0.836 + facing * 0.5,0.38,1.5);
        outgoingLight += totalSpecular * 0.26 * daylight;
        #include <opaque_fragment>
      `)
  }
  return mat
}

function boards(lightMap: Texture, gain: number) {
  const random = randomSeed(1282)
  const patina = painted(1536,512,ctx=>{
    const grad=ctx.createLinearGradient(0,0,0,512)
    grad.addColorStop(0,'#fffcf6')
    grad.addColorStop(0.73,'#f4f1e8')
    grad.addColorStop(0.95,'#d7cabc')
    grad.addColorStop(1,'#b3a38e')
    ctx.fillStyle=grad
    ctx.fillRect(0,0,1536,512)
    for(let i=0;i<8;i++){
      const x = i*192
      ctx.fillStyle='rgba(77,65,56,.52)'
      ctx.fillRect(x,0,1.45,512)
      ctx.fillStyle='rgba(255,255,255,.55)'
      ctx.fillRect(x+1.5,0,2,512)
      ctx.fillStyle=`rgba(108,96,72,${random()*0.061})`
      ctx.fillRect(x,0,192,512)
      ctx.fillStyle='#ab9e92'
      for(const y of [26,452]) for(const dx of [13,178]) ctx.fillRect(x+dx,y,2,2)
    }
    for(let i=0;i<7200;i++) {
      const t = random()
      const y = 520 - t**4*490
      ctx.fillStyle=`rgba(97,74,55,${random()*0.22})`
      ctx.fillRect(random()*1536,y,random()*7,random()*3.56)
    }
    for(let i=0;i<73;i++) {
      ctx.strokeStyle=`rgba(101,83,60,${random()*0.18})`
      const x=random()*1536, y=492-random()**2*282
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.lineTo(x+random()*54,y-6+random()*12)
      ctx.stroke()
    }
  })
  patina.wrapS = RepeatWrapping
  const mat = new MeshBasicMaterial({ lightMap, lightMapIntensity: gain, map:patina, color:0xf9f7f3 })
  mat.onBeforeCompile = shader=>{
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vMapUv = vec2((position.x + position.z)*0.164, position.y*0.593);
    `)
  }
  return mat
}

function lighting(scene: Scene, quality: number) {
  const sun = new DirectionalLight(0xffe6be,2.1)
  sun.position.set(-11,9,5.06)
  sun.castShadow = true
  const res = quality>0 ? 2048 : 1024
  sun.shadow.mapSize.set(res,res)
  Object.assign(sun.shadow.camera,{left:-10, right:10, top:10, bottom:-10,near:0.1,far:36})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00014
  sun.shadow.normalBias = 0.012
  sun.shadow.radius = 3.2
  const skylight = new HemisphereLight(0xfffaff,0xe4b68d,1.58)
  const bounce = new DirectionalLight(0xfff6f1,0.9)
  bounce.position.set(6,5,-4)
  scene.add(sun,sun.target,skylight,bounce)
  scene.background = new Color(0xfff6e2)
  scene.fog = new FogExp2(0xf7d5aa,0.0105)
  return {sun,skylight,bounce}
}

function lampGlow(scene: Group) {
  const bloom = radial([[0,1],[0.093,0.63],[0.351,0.141],[0.65,0.043],[1,0]])
  const material = new SpriteMaterial({ map:bloom, opacity:0.245, color:0xffe7be, depthWrite:false, blending:AdditiveBlending })
  for(let n=1;n<12;n+=2) for(const x of [-6.34,0,6.34]) {
    const light = new Sprite(material)
    light.scale.set(3.21,2.46,1)
    light.position.set(x,6.5-Math.max(0,Math.abs(x)-3.4)*0.341,-21+3.5*n)
    scene.add(light)
  }
  return material
}

export class Arena {
  readonly sun: DirectionalLight
  private shell=new Group()
  wood!:Texture
  skyMap!:Texture
  private rig: ReturnType<typeof lighting>
  private glow!: SpriteMaterial
  private sky!: MeshBasicMaterial
  private maps!: Texture[]
  private lit: Array<MeshBasicMaterial|MeshStandardMaterial>=[]
  private lamps:MeshBasicMaterial[]=[]
  evening=false
  private constructor(private scene: Scene, quality: number) {
    this.rig=lighting(scene,quality)
    this.sun=this.rig.sun
  }
  static async create(scene: Scene, quality: number) {
    const arena = new Arena(scene, quality)
    await arena.build()
    return arena
  }
  private async build() {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const texture = new TextureLoader()
    const {scene} = this
    const [building, lightMap, wood, ground, relief, outside, night] = await Promise.all([
      loader.loadAsync(arenaURL),texture.loadAsync(lightURL),texture.loadAsync(pineURL),
      texture.loadAsync(sandURL),texture.loadAsync(sandNormalURL),texture.loadAsync(skyURL),texture.loadAsync(eveningURL)
    ])
    for(const tex of [lightMap,wood,ground,relief,outside,night]) {
      tex.colorSpace = tex===relief ? '' : SRGBColorSpace
      tex.anisotropy = tex===ground || tex===relief ? 8 : 4
      tex.wrapS = tex.wrapT = RepeatWrapping
    }
    this.wood=wood
    this.skyMap=outside
    this.maps=[lightMap,night]
    for(const tex of this.maps) {
      tex.flipY=false
      tex.channel=1
      tex.anisotropy=1
      tex.generateMipmaps=false
      tex.minFilter=LinearFilter
    }
    const gain = Math.PI * 2**1.85
    const panel = boards(lightMap,gain)
    const sand = sandMaterial(ground,relief,lightMap,gain)
    const woodNames = ['Timber','Laminate','Rafter','Plank','DarkWood','Siding','Gallery','Door','Pine','PaleWood']
    building.scene.traverse(obj => {
      if (!(obj instanceof Mesh)) return
      const name: string = obj.material.name
      const mat = new MeshBasicMaterial({color:obj.material.color, lightMap, lightMapIntensity:gain})
      if(woodNames.includes(name)) {
        mat.map = wood
        mat.color.multiply(new Color(4.29,6.46,9.25))
      }
      obj.material.dispose()
      obj.material = mat
      if(name==='Lamp') {
        mat.lightMap=null
        mat.color = new Color(2.94,2.81,2.56)
        this.lamps.push(mat)
      }
      if(name==='Panel') obj.material=panel
      if(name==='Sand') {
        obj.material=sand
        obj.receiveShadow=true
      }
      if(obj.material.lightMap) this.lit.push(obj.material)
    })
    scene.add(this.shell)
    this.shell.add(building.scene)
    const treeLine = new Mesh(new CylinderGeometry(58,58,77,64,1,true),new MeshBasicMaterial({
      color:new Color(4.1,3.54,2.68),map:outside,side:BackSide,fog:false
    }))
    outside.repeat.set(2,0.71)
    outside.offset.set(0.49,0.17)
    treeLine.position.y = -4
    this.sky=treeLine.material
    scene.add(treeLine)
    this.glow=lampGlow(this.shell)
  }
  hall(id:Hall) {
    const {width,length}=halls[id]
    this.shell.scale.set(width/22,1,length/42)
  }
  get scale() {return this.shell.scale}
  setEvening(evening:boolean) {
    if(this.evening===evening) return
    this.evening=evening
    for(const mat of this.lit) mat.lightMap=this.maps[evening?1:0]
    for(const mat of this.lamps) {
      if(evening) mat.color.setRGB(6.7,6.45,5.95)
      else mat.color.setRGB(2.94,2.81,2.56)
    }
    this.glow.opacity=evening?0.57:0.245
    const {skylight,bounce,sun}=this.rig
    if(evening) this.sky.color.setRGB(0.085,0.154,0.337)
    else this.sky.color.setRGB(4.1,3.54,2.68)
    sun.color.set(evening?0xffeed8:0xffe6be)
    sun.shadow.radius=evening?5.8:3.2
    skylight.intensity=evening?1.18:1.58
    skylight.color.set(evening?0xf9f4f3:0xfffaff)
    bounce.intensity=evening?.47:.9
    this.scene.fog!.color.set(evening?0xd4c19e:0xf7d5aa)
  }
  update(x: number, z: number) {
    const target = this.sun.target
    const {x:sx,z:sz}=this.shell.scale
    const u = Math.round(x*8)/8
    const w = Math.round(z*8)/8
    target.position.set(u,0,w)
    if(this.evening) {
      const fall=Math.cos(x*Math.PI/(3.17*sx))+Math.cos((z/sz+17.5)*Math.PI/3.5)
      this.sun.position.set(u-2.9,12.9,w+1.85)
      this.sun.intensity=1.89+0.14*fall
      return
    }
    this.sun.position.set(u-11*sx,9,w+5.06*sz)
    const window = (x/sx + 11.25) * 0.328 + 1.08
    const bright = smooth(2.21,3.08,window) * (1-smooth(4.09,4.87,window))
    this.sun.intensity=1.69 + 1.9*bright
  }
}
