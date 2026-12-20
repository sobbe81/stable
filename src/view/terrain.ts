import {
  BackSide, BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshLambertMaterial, PlaneGeometry,
  Matrix4, PerspectiveCamera, Plane, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry,
  SRGBColorSpace, TextureLoader, Vector3, Vector4, WebGLRenderTarget, type WebGLRenderer,
} from 'three'
import { clamp, smooth } from '../sim/math'
import type { Trail } from '../sim/trail'
import ground from '../../assets/woods/ground.webp'
import dirt from '../../assets/woods/path.webp'
import litter from '../../assets/woods/leaves.webp'
import bark from '../../assets/woods/bark.webp'
import birch from '../../assets/woods/birch.webp'
import atlas from '../../assets/woods/atlas.webp'
import distant from '../../assets/woods/distant.webp'
import moss from '../../assets/woods/moss.webp'

/** Vite resolves the URLs for both the standalone game and Pages. No woodland
 * textures are requested or decoded before the first outdoor ride. */
export async function woodlandTextures() {
  const loader=new TextureLoader()
  const images=await Promise.all([ground,dirt,litter,bark,birch,atlas,distant,moss].map(url=>loader.loadAsync(url)))
  for(const image of images) {
    image.colorSpace=SRGBColorSpace
    if(image!==images[5] && image!==images[6]) {
      image.wrapS=image.wrapT=RepeatWrapping
      image.anisotropy=4
    }
  }
  return {ground:images[0],dirt:images[1],litter:images[2],bark:images[3],birch:images[4],
    atlas:images[5],distant:images[6],moss:images[7]}
}
export type WoodsTextures=Awaited<ReturnType<typeof woodlandTextures>>

function floorMaterial(maps:WoodsTextures) {
  const mat=new MeshLambertMaterial({map:maps.ground})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.dirt={value:maps.dirt}
    shader.uniforms.leaves={value:maps.litter}
    shader.vertexShader=`attribute vec3 weights;
      varying vec3 terrain;
      ${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
        terrain=weights;`)
    shader.fragmentShader=`uniform sampler2D dirt;
      uniform sampler2D leaves;
      varying vec3 terrain;
      ${shader.fragmentShader}`.replace('#include <map_fragment>',`
        vec2 uv0=vMapUv;
        vec3 moss=texture2D(map,uv0*.301).rgb;
        vec3 mulch=texture2D(leaves,uv0*.265).rgb;
        vec3 path=texture2D(dirt,uv0*.38).rgb;
        vec3 grain=texture2D(map,mat2(.038,.065,-.065,.038)*uv0).rgb;
        float groundCover=clamp(.27+grain.g*2.-mulch.r*1.6+.47*terrain.y,0.,1.);
        float irregular=grain.r*.83+moss.g*.68+mulch.r*.71-.32;
        float edge=terrain.x+irregular;
        float road=1.-smoothstep(1.05,1.71,edge);
        float verge=smoothstep(.82,1.6,edge)*(1.-smoothstep(1.6,2.52,edge));
        float rut=1.-smoothstep(.0,.48,abs(terrain.x-.66)+.24*irregular);
        vec3 turf=mix(mulch*vec3(.96,1.12,.84),moss*vec3(.56,.91,.35),groundCover);
        turf=mix(turf,mulch*1.55,verge*.64);
        vec3 sand=mix(path*vec3(.92,.93,.91),mulch*1.25,clamp(.21+.21*edge-.14*rut,.05,.82));
        sand*=.85+.22*rut+.6*grain.r;
        vec3 base=mix(turf,sand,road);
        base*=.88+.48*grain.g;
        diffuseColor.rgb*=base*terrain.z;`)
  }
  return mat
}

/** Tile so distant terrain is frustum culled. Share border heights across all
 * tiles so seams never open up beside the path. */
export function terrain(scene:Scene,trail:Trail,maps:WoodsTextures) {
  trail.populate()
  const {left,right,top,bottom}=trail.bounds
  const side=32,steps=48
  const mat=floorMaterial(maps)
  for(let ix=Math.floor((left-67)/side);ix<=(right+67)/side;ix++)
    for(let iz=Math.floor((bottom-67)/side);iz<=(top+67)/side;iz++) {
      const geometry=new BufferGeometry()
      const vertices:number[]=[],uv:number[]=[],weights:number[]=[],indices:number[]=[]
      for(let j=0;j<=steps;j++) for(let i=0;i<=steps;i++) {
        const x=(ix+i/steps)*side,z=(iz+j/steps)*side
        const height=trail.ground(x,z)
        vertices.push(x,height,z)
        uv.push(x,z)
        const gap=trail.distance(x,z)
        const edge=Math.min(trail.bank(x,z),trail.shore(x,z))
        const meadow=trail.glade(x,z)
        const width=1+.088*Math.sin(x*.472+z*.098)+.119*Math.cos(x*.155-z*.327)
        const shade=.91+.094*Math.sin(x*.45-z*.38)*Math.cos(x*.181+z*.162)
        const light=shade*(.77+.22*smooth(5,2,gap)+.26*meadow)
        weights.push(Math.min(4,gap/width),meadow,clamp(light,.52,1.24)*(.67+.33*smooth(0,1.7,edge))*trail.shade(x,z))
        if(i && j) {
          const n=j*(steps+1)+i
          indices.push(n-steps-2,n-1,n,n-steps-2,n,n-steps-1)
        }
      }
      geometry.setAttribute('position',new Float32BufferAttribute(vertices,3))
      geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
      geometry.setAttribute('weights',new Float32BufferAttribute(weights,3))
      geometry.setIndex(indices)
      geometry.computeVertexNormals()
      const tile=new Mesh(geometry,mat)
      tile.receiveShadow=true
      scene.add(tile)
    }
}

const noise=`
  float hash(vec2 p) {
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float noise2(vec2 uv) {
    vec2 p=floor(uv);
    vec2 f=fract(uv);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(p),hash(p+vec2(1.,0.)),f.x),
      mix(hash(p+vec2(0.,1.)),hash(p+1.),f.x),f.y);
  }
`
const vertexShader=`
  varying vec3 world;
  void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    world=p.xyz;
    gl_Position=projectionMatrix*viewMatrix*p;
  }`
const skyShader=`
  ${noise}
  varying vec3 world;
  uniform vec3 lightDir, horizon;
  uniform float dusk, time;
  void main() {
    vec3 d=normalize(world-cameraPosition);
    float h=max(.0,d.y);
    float sun=clamp(dot(d,lightDir),0.,1.);
    vec3 top=mix(vec3(.18,.48,.8),vec3(.075,.118,.24),dusk);
    vec3 c=mix(horizon,top,smoothstep(.0,.69,h));
    vec2 uv=d.xz/(.12+h)*2.1+time*.0028;
    float n=noise2(uv)+.54*noise2(uv*2.4)+.17*noise2(uv*8.);
    vec3 warm=mix(vec3(1.,.928,.74),vec3(1.,.41,.2),dusk);
    c=mix(c,warm*1.13,smoothstep(.91,1.41,n)*.72*smoothstep(.02,.23,h));
    c+=warm*(pow(sun,9.)*.24+pow(sun,142.)*.68+smoothstep(.9991,.99994,sun)*2.2);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }`
const waterShader=`
  ${noise}
  varying vec3 world;
  uniform vec3 lightDir, horizon;
  uniform float time, dusk, reflectivity;
  uniform sampler2D reflected;
  uniform mat4 mirror;
  void main() {
    vec3 delta=cameraPosition-world;
    vec3 viewDir=normalize(delta);
    vec2 p=world.xz;
    float swell=noise2(p*vec2(1.4,4.)+time*vec2(.31,-.85));
    vec2 u=p*vec2(3.2,12.)+time*vec2(-.37,1.47)+swell;
    float r=noise2(u);
    vec3 n=normalize(vec3((noise2(u+.78)-.53)*.21,1.,(r-.48)*.35));
    vec3 refl=reflect(-viewDir,n);
    float sun=max(dot(refl,lightDir),0.);
    float f=pow(1.-clamp(dot(n,viewDir),0.,1.),3.);
    vec3 deep=mix(vec3(.036,.16,.155),vec3(.041,.077,.089),dusk);
    vec3 colour=mix(deep*(.86+.25*swell),horizon*(.65+.19*r),.16+.79*f);
    if(reflectivity>.001) {
      vec4 mirrored=mirror*vec4(world,1.);
      vec2 uv=mirrored.xy/mirrored.w*.5+.5;
      float edge=smoothstep(.0,.06,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
      vec3 image=texture2D(reflected,clamp(uv+n.xz*vec2(.045,.13),.001,.999)).rgb;
      colour=mix(colour,image,edge*reflectivity*(.41+.38*f));
    }
    colour+=mix(vec3(1.,.94,.76),vec3(1.,.53,.21),dusk)*(pow(sun,85.)*.67+pow(sun,710.)*2.);
    colour=mix(colour,horizon,smoothstep(48.,154.,length(delta)));
    gl_FragColor=vec4(colour,1.);
    #include <colorspace_fragment>
  }`

export function skyAndWater(scene:Scene,trail:Trail) {
  const {left,right,top,bottom}=trail.bounds
  const uniforms={time:{value:0},lightDir:{value:new Vector3()},horizon:{value:new Color()},dusk:{value:0}}
  const sky=new Mesh(new SphereGeometry(188,28,14),new ShaderMaterial({
    side:BackSide,uniforms,vertexShader,fragmentShader:skyShader,depthWrite:false,
  }))
  sky.renderOrder=-10
  const reflection=new Reflection()
  const water=new Mesh(new PlaneGeometry(right-left+160,top-bottom+160),
    new ShaderMaterial({uniforms:{...uniforms,...reflection.uniforms},vertexShader,fragmentShader:waterShader}))
  water.position.set((right+left)/2,-.18,(top+bottom)/2)
  water.rotation.x=-Math.PI*.5
  water.renderOrder=2
  scene.add(sky,water)
  return {sky,uniforms,water,reflection}
}

/** A reduced-resolution planar reflection near the shore. Adapted from
 * Three.js Reflector (MIT) for a horizontal surface. Moving the near plane
 * onto the waterline keeps the bed of the lake out of the reflection. */
class Reflection {
  private image=new WebGLRenderTarget(1,1)
  private camera=new PerspectiveCamera()
  private plane=new Plane()
  private normal=new Vector3(0,1,0)
  private v=new Vector3()
  private corner=new Vector4()
  private clip=new Vector4()
  readonly uniforms={reflected:{value:this.image.texture},mirror:{value:new Matrix4()},reflectivity:{value:0}}
  draw(renderer:WebGLRenderer,scene:Scene,eye:PerspectiveCamera,water:Mesh,level:number,amount:number) {
    this.uniforms.reflectivity.value=level?amount:0
    if(!level || amount<.001) return
    const {camera:cam,plane,v,clip,corner,normal}=this
    const width=level>1?512:288
    this.image.setSize(width,Math.round(clamp(width/eye.aspect,144,560)))
    cam.position.copy(eye.position)
    cam.position.y=2*water.position.y-eye.position.y
    cam.up.set(0,1,0).applyQuaternion(eye.quaternion).reflect(normal)
    cam.lookAt(eye.getWorldDirection(v).reflect(normal).add(cam.position))
    cam.far=eye.far
    cam.updateMatrixWorld()
    cam.projectionMatrix.copy(eye.projectionMatrix)
    const m=cam.projectionMatrix.elements
    m[8]*=-1
    this.uniforms.mirror.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    plane.setFromNormalAndCoplanarPoint(normal,water.position).applyMatrix4(cam.matrixWorldInverse)
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
    corner.set((Math.sign(clip.x)+m[8])/m[0],(Math.sign(clip.y)+m[9])/m[5],-1,(1+m[10])/m[14])
    clip.multiplyScalar(2/clip.dot(corner))
    m[2]=clip.x
    m[6]=clip.y
    m[10]=clip.z+1-.0003
    m[14]=clip.w
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    const old=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate
    water.visible=false
    renderer.shadowMap.autoUpdate=false
    try {
      renderer.setRenderTarget(this.image)
      renderer.render(scene,cam)
    } finally {
      renderer.setRenderTarget(old)
      renderer.shadowMap.autoUpdate=shadows
      water.visible=true
    }
  }
  dispose() {this.image.dispose()}
}
