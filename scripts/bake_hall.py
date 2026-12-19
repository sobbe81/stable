"""Generate the static riding hall, bake diffuse irradiance and export two UV sets.
Run in Blender 4.5 / Python 3.11 with bpy. No scans or user files are used.
The game ships with the packed results, so Blender is optional.
"""
import os
import math
import random
import sys
import time
from pathlib import Path
import bpy
from mathutils import Vector

output = Path(os.environ.get("HALL_OUTPUT", "/tmp/lindangen-bake"))
output.mkdir(parents=True, exist_ok=True)
size = int(os.environ.get("LIGHTMAP_SIZE", "3072"))
samples = int(os.environ.get("SAMPLES", "336"))
evening = os.environ.get("LIGHTING") == "evening"
random.seed(11)
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
O = V((0, 0, 0))
def convert(a):
    return V((a.x, -a.z, a.y))
# Base colours are used by Cycles for indirect bounces and are picked up by
# the web renderer. Grain and sand are sampled from repeating detail textures.
colors = {
    'Pine': 'bf8e5e', 'Timber': 'a97446', 'Laminate': 'dfad76', 'Plank': '9e734c',
    'DarkWood': '67432f', 'Siding': 'cd9b69', 'Panel': 'e8e4d8', 'White': 'f5f0e2',
    'Metal': '554a40', 'Bolt': '362f2b', 'Roof': '615751', 'Rafter': '947350',
    'Silver': 'a39d92', 'Glass': '323733','Door': '846041', 'Sand': 'b99569',
    'Frame': 'ece3ce', 'Black': '27251e', 'Trim': '824f29', 'Lamp': 'ffeedc',
    'Gallery': 'c29970', 'Green': '253e38', 'PaleWood': 'e1c0a3'
}
def linear(value):
    return tuple(((int(value[i:i+2],16)/255+0.055)/1.055)**2.4 for i in [0,2,4])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=samples
scene.cycles.max_bounces=4
scene.cycles.diffuse_bounces=3
scene.cycles.use_adaptive_sampling=True
scene.cycles.adaptive_threshold=0.018
scene.cycles.use_denoising=True
scene.render.bake.margin=4
scene.render.bake.margin_type='EXTEND'
scene.render.bake.use_clear=True
scene.render.bake.use_pass_color=False
scene.render.bake.use_pass_indirect=True
scene.render.bake.use_pass_direct=True
scene.render.bake.use_selected_to_active=False
scene.world=bpy.data.worlds.new('Frosted daylight')
scene.world.use_nodes=True
world=scene.world.node_tree.nodes.get('Background')
world.inputs[0].default_value=(0.25,0.45,0.85,1.0) if evening else (0.79,0.87,1.0,1.0)
world.inputs[1].default_value=0.17 if evening else 0.94
if sys.platform=='darwin' and not os.getenv('BAKE_CPU'):
    pref=bpy.context.preferences.addons['cycles'].preferences
    pref.compute_device_type='METAL'
    for device in pref.get_devices_for_type('METAL'):
        device.use=device.type=='METAL'
    scene.cycles.device='GPU'

lm=bpy.data.images.new('Warm daylight',width=size,height=size,alpha=False,float_buffer=True)
materials={}
for tag, hexcolor in colors.items():
    color=linear(hexcolor)
    m=bpy.data.materials.new(name=tag)
    m.diffuse_color=(*color,1)
    m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF")
    p.inputs['Roughness'].default_value=0.8
    p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Specular IOR Level'].default_value=0.0
    if tag=='Lamp':
        p.inputs['Emission Color'].default_value=(1,0.92,0.77,1)
        p.inputs['Emission Strength'].default_value=8.5 if evening else 4.2
    tex=m.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image=lm
    tex.select=True
    m.node_tree.nodes.active=tex
    materials[tag]=m

faces=[]
def quad(tag,origin,u,w,scale=1,grain=0):
    width,height=u.length,w.length
    if width>height:
        grain=grain or 1
    else:
        grain=grain or 2
    dims=(width,height)
    du=width*.5
    dv=height*.5
    if tag=='Sand': du=width/3.54;dv=height/3.54
    if tag in ['Siding','Plank','Gallery','Door','Pine']:
        du=width/2.95
        dv=height/2.95
    elif tag!='Sand':
        # The grain in structural members uses a narrow, uninterrupted portion of the texture.
        du=width*(0.39 if grain==1 else 0.044)
        dv=height*(0.044 if grain==1 else 0.39)
    off=(random.random(),(random.randrange(10)+0.13)*0.1)
    uv=[(0,0),(du,0),(du,dv),(0,dv)]
    if grain==2: uv=[(b,a) for a,b in uv]
    uv=[(a+off[0],b+off[1]) for a,b in uv]
    faces.append((tag,[origin,origin+u,origin+u+w,origin+w],dims,scale,uv))

def box(tag,center,dims,scale=0.63,axes=(X,Y,Z),skip='',grain=0):
    center=V(center)
    edges=[a*b for a,b in zip(axes,dims)]
    for i,axis in enumerate(edges):
        u,w=edges[(i+1)%3],edges[(i+2)%3]
        name='xyz'[i]
        for s in [-1,1]:
            if (name.upper() if s==1 else name) in skip: continue
            quad(tag,center+(s*axis-s*u-w)*0.5,s*u,w,scale,grain)

def beam(tag,a,b,width,depth,scale=0.65):
    a=V(a);b=V(b)
    axis=(b-a).normalized()
    x=axis.cross(Y if abs(axis.y)<0.98 else Z).normalized()
    y=axis.cross(x).normalized()
    box(tag,(a+b)*0.5,(width,depth,(b-a).length),scale,(x,y,axis),'zZ')

def light(kind,pos,color,strength,width=0.3,length=1.25):
    bulb=bpy.data.lights.new('Light',kind)
    obj=bpy.data.objects.new('Light',bulb)
    bpy.context.collection.objects.link(obj)
    obj.location=convert(V(pos))
    bulb.energy=strength
    bulb.color=color
    if kind=='AREA':
        bulb.shape='RECTANGLE'
        bulb.size=width
        bulb.size_y=length
    return obj,bulb

sun,bulb=light('SUN',(-18,10,7),(1,0.785,0.55),0 if evening else 13.8)
sun.rotation_euler=convert(V((1,-0.328,-0.46))).to_track_quat('-Z','Y').to_euler()
bulb.angle=0.028
# 22 x 42 m of riding surface, with one metre around the dressage rectangle.
quad('Sand',V((-11.08,0,21.08)),X*22.16,-Z*42.16,1.45)
def roof(x): return 7.47 - max(0,abs(x)-3.4)*0.341
stations=[-21+3.5*i for i in range(13)]
for s in (-1,1):
    # Side walls, kickboard and a continuous timber cap.
    axis=V((1,-0.121*s,0)).normalized()
    tilt=V((0.121*s,1,0)).normalized()
    box('Panel',(s*11.063,0.81,0),(0.081,1.713,42.72),1.32,(axis,tilt,Z),'X' if s==1 else 'x')
    box('DarkWood',(s*10.925,0.053,0),(0.074,0.145,42.2),0.66)
    box('Laminate',(s*11.145,1.662,0),(0.17,0.075,42.24),0.9)
    box('Siding',(s*11.40,2.127,0),(0.12,1.207,42.48),1.03,skip='X' if s==1 else 'x',grain=1)
    box('Siding',(s*11.40,4.52,0),(0.12,0.56,42.48),1.0,skip='X' if s==1 else 'x',grain=1)
    for h in (1.785,2.636,4.318):
        box('Timber',(s*11.302,h,0),(0.126,0.115,42.34),0.85)
    for j in range(len(stations)-1):
        z=stations[j]+1.75
        # Narrow panes, an opening sash and an angled sill.
        for dz in (-1.554,1.554):
            box('Plank',(s*11.39,3.485,z+dz),(0.12,1.535,0.415),0.81)
            box('Frame',(s*11.264,3.484,z+dz*0.878),(0.119,1.639,0.077),0.93)
        for h in (2.711,4.243):
            box('Frame',(s*11.268,h,z),(0.15,0.084,2.831),0.88)
        box('Frame',(s*11.18,2.663,z),(0.256,0.047,2.942),0.8)
        for dz in (-0.458,0.458):
            box('Frame',(s*11.289,3.484,z+dz),(0.065,1.461,0.052),0.83)
        box('Frame',(s*11.288,3.858,z),(0.071,0.046,2.691),0.79)
    # Inclined ceiling and longitudinal purlins
    a=V((s*3.37,roof(3.37),0))
    b=V((s*11.63,roof(11.63),0))
    beam('Roof',a,b,42.72,0.125,0.76)
    for x in (4.11,5.76,7.44,9.12,10.82):
        box('Rafter',(s*x,roof(x)-0.141,0),(0.116,0.195,42.45),0.67)
box('Roof',(0,7.475,0),(6.86,0.127,42.72),0.72,skip='Y')
for x in (-2.259,-0.664,0.664,2.259):
    box('Rafter',(x,7.319,0),(0.12,0.19,42.35),0.71)
for n,z in enumerate(stations):
    for s in (-1,1):
        box('Timber',(s*11.177,3.06,z),(0.292,3.087,0.238),0.92)
        beam('Laminate',(s*11.306,4.274,z),(s*3.287,7.01,z),0.252,0.496,1.12)
        beam('Timber',(s*11.11,3.86,z),(s*9.56,4.861,z),0.198,0.254,0.93)
        box('Metal',(s*11.006,4.139,z),(0.05,0.456,0.302),0.97)
        box('Metal',(s*3.44,6.807,z),(0.28,0.095,0.298),0.81)
    box('Laminate',(0,7.023,z),(6.87,0.486,0.252),1)
    box('Silver',(0,4.382,z),(21.93,0.024,0.023),0.44)
    if n%2==1:
        for x in [-6.34,0,6.34]:
            h=roof(x)-0.892
            box('Silver',(x,h+0.096,z),(0.399,0.12,1.61),0.77)
            box('Lamp',(x,h+0.014,z),(0.37,0.052,1.576),0.63)
            for offset in (-0.54,0.54):
                box('Metal',(x,h+0.387,z+offset),(0.017,0.47,0.017),0.45)
            light('AREA',(x,h-0.042,z),(1,0.94,0.84),124 if evening else 73,0.41,1.61)
# The short sides have a deep, glazed viewing gallery at C and white cladding at A.
for s in [-1,1]:
    box('Panel',(0,0.806,s*21.063),(22.81,1.72,0.084),1.34,
        (X,V((0,1,s*0.121)).normalized(),V((0,-s*0.121,1)).normalized()),'Z' if s==1 else 'z')
    box('DarkWood',(0,0.056,s*20.924),(22,0.146,0.06),0.71)
    box('Laminate',(0,1.659,s*21.144),(22.35,0.076,0.172),1)
    # Stepped infill has no exposed upper edges below the sloping roof.
    for i in range(-23,24):
        x=i*0.487
        h=roof(x)+0.103
        box('Siding',(x,(h+1.569)/2,s*21.27),(0.489,h-1.569,0.12),0.87,skip='xyzXYZ'.replace('z' if s==1 else 'Z',''))
    for x in (-10.9,-8.2,-5.35,-3.42,0,3.42,5.35,8.2,10.9):
        h=roof(x)-0.47
        box('Timber',(x,(h+1.47)/2,s*21.14),(0.19,h-1.47,0.192),0.89)
    for y in [2.043,3.63]:
        box('Plank',(0,y,s*21.103),(22.34,0.106,0.147),0.83)
    for x in [-7.99,7.99]:
        box('DarkWood',(x,2.61,s*20.994),(2.876,2.149,0.129),0.89)
        for dx in [-0.639,0.639]:
            box('Door',(x+dx,2.582,s*20.92),(1.251,1.948,0.064),1.07,grain=2)
            beam('Timber',(x+dx*0.12,1.78,s*20.87),(x+dx*1.83,3.428,s*20.87),0.048,0.123)
            for y in [1.804,3.39]:
                box('Timber',(x+dx,y,s*20.859),(1.25,0.11,0.045),0.85)
    if s==1:
        box('White',(0,4.104,21.01),(9.63,4.917,0.253),1.33,skip='Z')
        for x in (-4.835,4.835):
            box('Frame',(x,4.041,20.873),(0.172,4.904,0.081),1.09)
        box('Frame',(0,4.737,20.833),(3.733,1.538,0.125),1.14)
        for i in (-1,0,1):
            box('Glass',(i*1.206,4.737,20.759),(1.133,1.374,0.036),1.24)
        box('White',(0,3.95,20.775),(3.836,0.082,0.361),1.24)
    else:
        box('DarkWood',(0,2.418,-21.03),(12.48,1.43,0.249),0.8)
        for i in range(3):
            y=1.803+0.428*i
            box('Gallery',(0,y,-20.873-0.003*i),(12.453,0.348,0.092),1.2)
            box('Timber',(0,y+0.178,-20.767),(12.5,0.074,0.267),0.92)
        for i in range(-4,5):
            box('Timber',(i*1.516,2.4,-20.622),(0.088,1.76,0.097),0.85)
        for y in [2.617,3.243]:
            box('Laminate',(0,y,-20.571),(12.51,0.084,0.093),0.91)
        box('DarkWood',(0,4.467,-21.016),(12.519,2.375,0.16),0.86)
        for i in range(-3,4):
            box('Glass',(i*1.72,4.395,-20.906),(1.602,1.904,0.096),1.07)

# Axis-aligned islands with padding allow anisotropic filtering on the lightmap.
def pack(density):
    blocks=[]
    pad=4 if size>=3072 else 3
    for i,(_,_,dims,m,_) in enumerate(faces):
        a,b=[max(3,round(length*m*density)) for length in dims]
        if max(a,b)>size-2*pad: return
        blocks.append((min(a,b)+2*pad,max(a,b)+2*pad,i,b>a))
    blocks.sort(reverse=True)
    shelves=[]
    res={}
    h=0
    for height,width,i,rot in blocks:
        pos=next((k for k,shelf in enumerate(shelves) if shelf[1]+width<=size and shelf[0]>=height),-1)
        if pos<0:
            if h+height>size: return
            pos=len(shelves)
            shelves.append([height,0,h])
            h+=height
        _,x,y=shelves[pos]
        shelves[pos][1]+=width
        a=(x+pad+.5)/size;b=(y+pad+.5)/size
        c=(x+width-pad-.5)/size;d=(y+height-pad-.5)/size
        res[i]=[(a,b),(a,d),(c,d),(c,b)] if rot else [(a,b),(c,b),(c,d),(a,d)]
    return res
low,high=0,120
for _ in range(14):
    mid=(low+high)/2
    if pack(mid):low=mid
    else:high=mid
print('Baking',len(faces),'quads at',round(low,2),'texels per metre in',size,flush=True)
atlas=pack(low)
if not atlas: raise RuntimeError('Atlas is too small')
mesh=bpy.data.meshes.new('Ridhus')
verts=[convert(v) for f in faces for v in f[1]]
mesh.from_pydata(verts,[],[[i*4+j for j in range(4)] for i in range(len(faces))])
mesh.update()
obj=bpy.data.objects.new('Ridhus',mesh)
bpy.context.collection.objects.link(obj)
for mat in materials.values():mesh.materials.append(mat)
uv=mesh.uv_layers.new(name='Surface')
uv2=mesh.uv_layers.new(name='Light')
for poly, i in zip(mesh.polygons, range(len(faces))):
    poly.material_index=list(materials).index(faces[i][0])
    for n,li in enumerate(poly.loop_indices):
        uv.data[li].uv=faces[i][-1][n]
        uv2.data[li].uv=atlas[i][n]
mesh.uv_layers.active_index=1
uv2.active_render=True
bpy.context.view_layer.objects.active=obj
obj.select_set(True)
start=time.monotonic()
print('Start',time.ctime(),flush=True)
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},uv_layer='Light',margin=4)
print('Baked in',time.monotonic()-start,flush=True)
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.render.image_settings.color_depth='8'
scene.view_settings.view_transform='Standard'
scene.view_settings.exposure=-1.85
if os.getenv('BAKE_RAW'):
    lm.save_render(str(output/'light.png'),scene=scene)
else:
    # Cycles ignores the standard denoising setting for diffuse bakes.
    # Run Blender's OIDN pass on the linear lighting buffer before colour management.
    scene.use_nodes=True
    tree=scene.node_tree
    tree.nodes.clear()
    source=tree.nodes.new('CompositorNodeImage')
    source.image=lm
    denoise=tree.nodes.new('CompositorNodeDenoise')
    denoise.use_hdr=True
    sink=tree.nodes.new('CompositorNodeComposite')
    tree.links.new(source.outputs[0],denoise.inputs[0])
    tree.links.new(denoise.outputs[0],sink.inputs[0])
    cam=bpy.data.objects.new('Bake',bpy.data.cameras.new('Bake'))
    bpy.context.collection.objects.link(cam)
    scene.camera=cam
    obj.hide_render=True
    scene.render.resolution_x=size
    scene.render.resolution_y=size
    scene.render.resolution_percentage=100
    scene.cycles.samples=1
    scene.cycles.use_denoising=False
    scene.render.filepath=str(output/'light.png')
    bpy.ops.render.render(write_still=True)
    obj.hide_render=False
mesh.uv_layers.active_index=0
uv.active_render=True
for mat in materials.values():
    for node in list(mat.node_tree.nodes):
        if node.type=='TEX_IMAGE':mat.node_tree.nodes.remove(node)
bpy.ops.export_scene.gltf(filepath=str(output/'arena.glb'),export_format='GLB',use_selection=True,
    export_texcoords=True,export_normals=True,export_materials='EXPORT',export_yup=True)
print('Ready',output,flush=True)
