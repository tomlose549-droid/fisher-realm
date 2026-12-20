"""Blender background job. Create four Okeechobee or Amazon sprays and bake from +Z.
Run from the repo root. Intermediate meshes and textures remain under .qa.
Append -- --amazon for the river atlas or -- --coast for the Australian coasts.
"""
import sys
from pathlib import Path
from random import Random
from math import pi, sin, cos
import bpy
import numpy as np
from mathutils import Vector as V

amazon = '--amazon' in sys.argv
coast = '--coast' in sys.argv
out = Path.cwd() / ".qa/lake" / ("coast109" if coast else "rain108" if amazon else "crown107")
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = Random(9303 if coast else 5731 if amazon else 917)
random = rng.uniform
points, faces, data = [], [], []
N = 1536 if coast else 2048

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

def leaf(root, a, length, tile):
    axis = V((sin(a),cos(a),random(-.56,.52))).normalized()
    across = V((cos(a),-sin(a),random(-.95,.95))).normalized()
    up = across.cross(axis).normalized()
    widths = [.24,.154,.367,.215] if amazon else [.265,.093,.109,.32]
    if coast:
        widths = [.225,.194,.069,.286]
    width = length*widths[tile]*random(.81,1.17)
    bend, twist = random(-.4,.14), random(-.64,.74)
    tone = random(.66,1.16)
    pigment = [.258*tone,.393,.172/tone] if amazon else [.30*tone,.405,.174/tone]
    if coast:
        # Glossy mangrove shoots, weathered tips, fine sheoak sprays and salt scrub.
        pigment = np.array([[.291,.401,.219],[.352,.438,.205],
                            [.322,.403,.236],[.274,.372,.213]][tile])*[tone,1,1/tone]
    tint = np.array(pigment)*random(.77,1.18)
    if rng.random()<.018:
        tint = np.array([.52,.421,.155])
    rows = 10 if tile==1 else 16
    for i in range(rows+1):
        t = i/rows
        mid = root+axis*length*t+up*length*(bend*t*t+.098*sin(pi*t))
        shape = [.67,.8,.51,.74] if amazon else [.76,.46,.93,.67]
        w = width*(.014+sin(pi*t)**shape[tile])*(.8+.39*t)
        if coast:
            w *= 1.15-.43*t if tile==2 else .81+.47*t
        if amazon:
            # Broad climbing leaves widen at the petiole. Canopy blades
            # narrow into a drip tip and the understory curls at its edge.
            w *= (1.43-.89*t if tile==2 else 1.13-.25*t)*(1-.42*t**7)
        start = len(points)
        for j,s in enumerate([-1,-.72,-.46,-.19,-.042,0,.042,.19,.46,.72,1]):
            vein = max(0,cos(2*pi*(t*7-abs(s)*.78)))**4
            rib = float(j==5)
            z = .31*abs(s)+s*twist*t+.033*vein+.052*rib+.044*sin(17*t+s*3)
            if amazon:
                z += abs(s)**3*(.083*sin(23*t+s*4)-.12)+.064*vein
            color = tint*(.78+.23*t+.08*abs(s)+vein*.115)+rib*np.array([.136,.129,.02])
            vertex(mid+w*(across*s+up*z),color,.49+.24*abs(s)-.09*t,
                   .76-.4*rib+.15*abs(s),.65+.35*t)
        if i:
            strip(start-11,11)

for tile in range(4):
    start = len(points)
    origin = V((tile%2+.5,tile//2+.045,0))
    top = origin+V((random(-.066,.066),.733,.08))
    twig(origin,top,.007)
    stem_end = len(points)
    for i in range(16):
        t = .057+i*.06
        sign = 1 if i%2 else -1
        foot = origin.lerp(top,t)
        span = (.113+.193*sin(pi*t))*random(.77,1)
        end = foot+V((sign*span,random(.09,.21),random(-.124,.10)))
        twig(foot,end,.004)
        for k in range(5):
            joint = foot.lerp(end,.13+k*.215)
            angle = sign*random(.63,1.1)+(.87 if k%2 else -.87)
            shoot = joint+V((sin(angle),cos(angle),random(-.6,.64)))*random(.071,.13)
            twig(joint,shoot,.0026)
            count = ([6,8,4,5] if amazon else [5,11,7,5])[tile]
            if coast:
                count = [4,5,9,5][tile]
            for j in range(count):
                direction = angle+(-1 if j%2 else 1)*random(.24,1.31)
                lengths = [.089,.105,.117,.123] if amazon else [.085,.068,.128,.084]
                if coast:
                    lengths = [.122,.108,.155,.102]
                    if tile==2:
                        direction = .43*direction+.26*sign
                length = lengths[tile]*random(.67,1.23)
                leaf(joint.lerp(shoot,.11+j*.89/(count-1)),direction,length,tile)
    for j in range(6):
        leaf(top,random(-1.48,1.48),random(.06,.103),tile)
    # Fit the silhouette to the same four cross sections as the in-game card.
    span = np.asarray(points[start:])-np.asarray(origin)
    if amazon or coast:
        # Long leaf tips can extend below the stem. Raise those shoots
        # together to keep both the stem anchor and the atlas gutters.
        branches = span[stem_end-start:]
        branches[:,1] += max(0, .006-branches[:,1].min())
    span[:,1] *= .91/span[:,1].max()
    t = span[:,1]/.91
    width = np.interp(t,[0,.31,.69,1],[.13,1,1,.48])
    span[:,0] *= .472/max(abs(span[:,0]))
    span[:,0] = np.sign(span[:,0])*np.minimum(abs(span[:,0]),.39*width+.16*abs(span[:,0]))
    if amazon or coast:
        span[:,0] = np.clip(span[:,0],-.486*width,.486*width)
    points[start:] = (span+np.asarray(origin)).tolist()

mesh = bpy.data.meshes.new("Rainforest canopy, compound leaves, climbers and understorey"
                           if amazon else "Oak, cypress, willow and understorey")
mesh.from_pydata(points,[],faces)
mesh.update()
obj = bpy.data.objects.new("Amazon branch studies" if amazon else "Lake branch studies",mesh)
if coast:
    obj.name = mesh.name = "Australian tidal woodland"
bpy.context.collection.objects.link(obj)
pigment = mesh.color_attributes.new(name="Pigment",type='FLOAT_COLOR',domain='POINT')
pigment.data.foreach_set("color",np.column_stack((np.array(data)[:,:3]**2.2,np.ones(len(points)))).astype('f').ravel())
bpy.ops.wm.save_as_mainfile(filepath=str(out/"woodland.blend"))

sys.path.insert(0, str(Path(__file__).resolve().parent))
from foliage_bake import project
project(mesh, faces, data, N, out, ('crowns', 'crowns-normal', 'crowns-tissue'))
