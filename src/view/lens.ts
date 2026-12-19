import {
  DepthTexture, HalfFloatType, LinearFilter, Matrix4, Mesh, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene,
  ShaderMaterial, UnsignedByteType, Vector2, WebGLRenderer, WebGLRenderTarget,
} from 'three'

const vertex = /* glsl */ `
varying vec2 vUv;
void main(){
  vUv=uv;
  gl_Position=vec4(position.xy,0.,1.);
}
`
const fragment = /* glsl */ `
varying vec2 vUv;
uniform mat4 invProject;
uniform mat4 viewToWorld;
uniform vec2 pixel;
uniform float focus;
uniform float bokeh;
uniform float evening;
uniform vec2 hallScale;
uniform sampler2D frame;
uniform sampler2D zMap;
const vec3 sunTint = vec3(1.0,0.683,0.358);
vec3 unproject(vec2 uv) {
  vec4 p = invProject * vec4(uv*2.-1.,texture2D(zMap,uv).r*2.-1.,1.);
  return p.xyz / p.w;
}

// A sunbeam can only pass through a window. Intersect the viewing ray
// with that slab first, then sample the transom and frame occlusion.
float shafts(vec3 origin,vec3 ray) {
  float slope = ray.y + 0.328*ray.x;
  float start = origin.y + 0.328*(origin.x+11.25);
  vec2 hit = (vec2(2.62,4.36)-start)/(abs(slope)<0.0001?0.0001:slope);
  float nearT = max(0.,min(hit.x,hit.y));
  float farT = min(1.,max(hit.x,hit.y));
  if(farT<=nearT) return 0.;
  float haze = 0.;
  for(int i=0;i<10;i++){
    float t = mix(nearT,farT,(float(i)+0.5)*0.1);
    vec3 pos = origin + ray*t;
    float x = 11.25 + pos.x;
    float h = pos.y + 0.328*x;
    float z = pos.z + 0.46*x;
    float u = abs(mod(z+21.,3.5)-1.75);
    float penumbra = max(0.052,x*0.031);
    float w = 1.-smoothstep(1.31-penumbra,1.31+penumbra,u);
    w *= 1.-smoothstep(0.71-penumbra,0.71+penumbra,abs(h-3.47));
    w *= (1.-smoothstep(20.64,21.04,abs(z)))*step(0.0,x);
    haze += w / (1. + x*0.102);
  }
  float towardsSun=max(dot(normalize(ray),normalize(vec3(-1.,0.328,0.46))),0.);
  return min(0.68,haze*length(ray)*(farT-nearT)*(0.00176+0.0095*pow(towardsSun,4.0)));
}

void main() {
  vec3 center = unproject(vUv);
  vec3 n = normalize(cross(dFdx(center), dFdy(center)));
  vec3 ray = mat3(viewToWorld)*center;
  float depth = -center.z;
  vec3 color = texture2D(frame,vUv).rgb;
  vec3 blur = color;
  vec3 glow = vec3(0.);
  float occ = 0.;
  float radius = clamp(0.23/(pixel.y*max(depth,0.1)),2.0,56.0);
  float defocus = smoothstep(0.18,1.78,abs(depth-focus)/max(focus,0.1))*bokeh;
  vec2 rot = vec2(0.639,0.77);
  for(int i=0;i<10;i++) {
    float scale = (float(i)+0.65)*0.101;
    vec2 dir=rot*pixel;
    #if QUALITY > 0
    vec3 tap = unproject(vUv+dir*(radius*scale*scale+1.55));
    vec3 delta = tap-center;
    float dist=length(delta);
    occ+=max(0.,dot(n,delta)/(dist+0.001)-0.125) * (1.-smoothstep(0.045,0.5,dist));
    #endif
    vec3 bright = texture2D(frame,vUv+dir*scale*0.041/pixel.y).rgb;
    glow+=max(vec3(0.),min(bright,vec3(3.2))-0.88);
    if (defocus>0.01) blur+=texture2D(frame,vUv+dir*(0.78+defocus*3.1)*sqrt(scale)).rgb;
    rot=mat2(-.73737,.67549,-.67549,-.73737)*rot;
  }
  if(defocus>0.01) color=mix(color,blur/11.,smoothstep(0.,0.37,defocus)*0.88);
  color*=1.-min(0.58,occ*0.149);
  vec3 worldOrigin=viewToWorld[3].xyz;
  if(evening<0.5) color+=shafts(worldOrigin/vec3(hallScale.x,1.,hallScale.y),ray/vec3(hallScale.x,1.,hallScale.y))*sunTint;
  color+=glow*vec3(0.012,0.0105,0.0084)*(1.+evening*1.7);
  // Gentle contrast roll-off in the windows and rich but readable shadows.
  float lum=dot(color,vec3(0.2126,0.7152,0.0722));
  color=mix(vec3(lum),color,0.923);
  color*=vec3(1.028,1.0,0.966);
  color=max(vec3(0.0),color-vec3(0.012,0.0095,0.0045));
  color=pow(color,vec3(1.015))*1.065;
  vec3 over=max(color-0.64,0.);
  color=min(color,vec3(0.64))+0.36*(1.-exp(-over/0.36));
  color+=vec3(0.007,0.0085,0.009);
  vec2 d=vUv-0.5;
  color*=1.-0.31*smoothstep(0.05,0.57,dot(d,d));
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}
`

export class Lens {
  private screen=new Scene()
  private plane = new OrthographicCamera(-1,1,1,-1,0,1)
  private material:ShaderMaterial
  private target:WebGLRenderTarget
  constructor(private renderer:WebGLRenderer,level:number) {
    this.target=new WebGLRenderTarget(1,1,{
      type:renderer.extensions.has('EXT_color_buffer_float')?HalfFloatType:UnsignedByteType,
      depthTexture: new DepthTexture(1,1), minFilter:LinearFilter,magFilter:LinearFilter,
      samples:level>1?4:level===1?2:0,
    })
    this.material=new ShaderMaterial({
      vertexShader:vertex, fragmentShader:fragment,
      depthTest:false, depthWrite:false, toneMapped:false,
      uniforms:{
        frame:{value:this.target.texture},zMap:{value:this.target.depthTexture},invProject:{value:new Matrix4()},
        viewToWorld:{value:new Matrix4()},pixel:{value:new Vector2()},focus:{value:5},bokeh:{value:0},evening:{value:0},hallScale:{value:new Vector2(1,1)},
      },defines:{ QUALITY:level }
    })
    this.screen.add(new Mesh(new PlaneGeometry(2,2),this.material))
  }
  resize(w:number,h:number) {
    this.target.setSize(w,h)
    this.material.uniforms.pixel.value.set(1/w,1/h)
  }
  draw(scene:Scene,camera:PerspectiveCamera,focus:number,blur:number,evening=false,scale?:{x:number,z:number}) {
    const {renderer}=this
    renderer.setRenderTarget(this.target)
    renderer.render(scene,camera)
    const uniforms=this.material.uniforms
    uniforms.invProject.value.copy(camera.projectionMatrixInverse)
    uniforms.viewToWorld.value.copy(camera.matrixWorld)
    uniforms.focus.value=focus
    uniforms.bokeh.value=blur
    uniforms.evening.value=Number(evening)
    uniforms.hallScale.value.set(scale?.x??1,scale?.z??1)
    renderer.setRenderTarget(null)
    renderer.render(this.screen,this.plane)
  }
  dispose() {
    this.target.dispose()
    this.material.dispose()
    const plane=this.screen.children[0] as Mesh
    plane.geometry.dispose()
  }
}
