"""Blender background job. Create four red mangrove sprays and bake from +Z.
Run from the repo root. Intermediate meshes and textures remain under .qa.
"""
from pathlib import Path
from random import Random
from math import pi, sin, cos
import bpy
import numpy as np
from mathutils import Vector as V

out = Path.cwd() / ".qa/lake/bynoe106"
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = Random(549)
random = rng.uniform
points, faces, data = [], [], []
N = 1024

def vertex(p, color, rough, transmit, ao):
    points.append(tuple(p))
    data.append((*color, rough, transmit, ao))

def strip(start, sides, tube=False):
    for i in range(sides if tube else sides-1):
        a, b = start+i, start+(i+1)%sides
        faces.extend([(a,b,b+sides),(b+sides,a+sides,a)])

def twig(p,q,r):
    v = (q-p).normalized()
    u = v.cross(V((0,0,1))).normalized()
    w = u.cross(v)
    for k in range(5):
        n = len(points)
        for i in range(8):
            t = pi*i/4
            vertex(p.lerp(q,k/4)+(cos(t)*u+sin(t)*w)*r*(1-.11*k),
                   (.36,.279,.117),.88,.06,.72)
        if k:
            strip(n-8,8,True)

def leaf(root, a, length):
    forward = V((sin(a),cos(a),random(-.58,.68))).normalized()
    right = V((cos(a),-sin(a),random(-.8,.8))).normalized()
    up = right.cross(forward).normalized()
    width = length*random(.155,.255)
    bend, twist = random(-.29,.28),random(-.64,.64)
    hue = random(.68,1.22)
    base = np.array([.273*hue,.443,.129/hue])*random(.80,1.15)
    for i in range(17):
        t = i/16
        mid = root+forward*length*t+up*length*(bend*t*t+.076*sin(pi*t))
        n = len(points)
        for j,s in enumerate([-1,-.74,-.48,-.22,-.045,0,.045,.22,.48,.74,1]):
            w = width*(.018+sin(t*pi)**.73)*(.87+.25*t)
            vein = max(0,cos(2*pi*(t*7-abs(s)*.66)))**4
            h = .29*abs(s)+s*twist*t+.033*vein+.055*(j==5)+.047*sin(14*t+s*3)
            col = base*(.78+.23*t+.07*abs(s)+vein*.092)
            if j==5:
                col = col*1.22+(.082,.055,.0)
            vertex(mid+w*(right*s+up*h),col,.46+.22*abs(s),.75-.31*(j==5),.55+.45*t)
        if i:
            strip(n-11,11)

for tile in range(4):
    origin = V((tile%2+.5,tile//2+.048,0))
    top = origin+V((random(-.065,.065),.69,.08))
    twig(origin,top,.013)
    for k in range(10):
        t = .11+k*.084
        s = 1 if k%2 else -1
        foot = origin.lerp(top,t)
        tip = foot+V((s*(.14+.14*sin(pi*t))*random(.7,1.0),random(.08,.18),random(-.12,.09)))
        twig(foot,tip,.0065)
        for j in range(6):
            leaf(foot.lerp(tip,.24+j*.152),s*random(.18,1.29)+(-.58 if j%2 else .45),random(.107,.19))
    for i in range(6):
        leaf(top,random(-1.5,1.5),random(.122,.168))
    # Fit the whole spray inside its tile and leave a mip gutter.
    start = 0 if tile==0 else last
    ex = max(abs(p[0]-origin.x) for p in points[start:])
    ey = max(p[1]-origin.y for p in points[start:])
    for j in range(start,len(points)):
        x,y,z = points[j]
        points[j] = (origin.x+(x-origin.x)*.464/ex,origin.y+(y-origin.y)*.907/ey,z)
    last = len(points)

mesh = bpy.data.meshes.new("Rhizophora leaves and tapered twigs")
mesh.from_pydata(points,[],faces)
mesh.update()
obj = bpy.data.objects.new("Four sprays",mesh)
bpy.context.collection.objects.link(obj)
mat = mesh.color_attributes.new(name="Pigment",type='FLOAT_COLOR',domain='POINT')
mat.data.foreach_set("color",np.column_stack((np.array(data)[:,:3]**2.2,np.ones(len(points)))).astype('f').ravel())
bpy.ops.wm.save_as_mainfile(filepath=str(out/"sprays.blend"))

# Orthographic Z-buffer bake from the evaluated Blender mesh. Interpolate
# smooth split-leaf normals in the tangent space of the receiving XY plane.
xyz = np.array([v.co[:] for v in mesh.vertices])*N/2
norm = np.array([v.normal[:] for v in mesh.vertices])
norm[norm[:,2]<0] *= -1
attrs = np.column_stack((data,norm))
buf = np.zeros((N,N,9),'f')
depth = np.full((N,N),-1e6)
layers = np.zeros((N,N),'i')
for tri in np.asarray(faces):
    p,q,r = xyz[tri]
    x0,y0 = np.floor(np.minimum(np.minimum(p,q),r)[:2]).astype(int)
    x1,y1 = np.ceil(np.maximum(np.maximum(p,q),r)[:2]).astype(int)
    a,b = q-p,r-p
    det = a[0]*b[1]-b[0]*a[1]
    if abs(det)<.001:
        continue
    y,x = np.ogrid[y0:y1,x0:x1]
    x,y = x+.5-p[0],y+.5-p[1]
    s,t = (x*b[1]-y*b[0])/det,(y*a[0]-x*a[1])/det
    inside = (s>=0)&(t>=0)&(s+t<=1)
    z = p[2]+a[2]*s+b[2]*t
    box = np.s_[y0:y1,x0:x1]
    layers[box] += inside
    keep = inside & (z>depth[box])
    if keep.any():
        depth[box][keep] = z[keep]
        u,v,w = attrs[tri]
        buf[box][keep] = u+(v-u)*s[keep,None]+(w-u)*t[keep,None]
alpha = layers>0
# A local hemisphere visibility estimate from the projected high-poly surface.
ao = np.zeros_like(depth)
for i in range(16):
    d = 4+i%4*4
    delta = np.roll(depth,(round(d*sin(i*2.4)),round(d*cos(i*2.4))),(0,1))-depth
    ao += np.clip(delta/d,0,1)*np.exp(-np.maximum(0,delta)/64)
buf[:,:,5] *= (1-.55*ao/16)
buf[:,:,4] /= np.maximum(1,layers)**.26
valid = alpha.copy()
for i in range(9):
    for axis in (0,1):
        for step in (-1,1):
            border = np.roll(valid,step,axis)&~valid
            buf[border] = np.roll(buf,step,axis)[border]
            valid |= border

def bake(name, rgb, mask):
    img = bpy.data.images.new(name,width=N,height=N,alpha=True,float_buffer=False)
    img.colorspace_settings.name = 'Non-Color'
    img.alpha_mode = 'CHANNEL_PACKED'
    img.pixels.foreach_set(np.dstack((rgb,mask)).astype('f').ravel())
    img.filepath_raw = str(out/(name+'.png'))
    img.file_format = 'PNG'
    img.save()

bake('sprays',buf[:,:,:3],alpha)
bake('relief',.5+.5*buf[:,:,6:9],np.ones_like(depth))
bake('tissue',buf[:,:,[5,3,4]],np.ones_like(depth))
print('BAKED',len(faces),'triangles, coverage',alpha.mean())
