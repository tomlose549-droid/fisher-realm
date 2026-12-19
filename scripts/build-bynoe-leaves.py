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

import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from foliage_bake import project
project(mesh, faces, data, N, out, ('sprays', 'relief', 'tissue'))
