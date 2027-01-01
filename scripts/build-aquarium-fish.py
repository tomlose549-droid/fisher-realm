"""Build the aquarium's two metre-scale, rigged fish in Blender 5.
blender -b --factory-startup --python-exit-code 1 -P scripts/build-aquarium-fish.py
The UV paintings are synthesized here in the .blend, independent of inventory art.
"""
from math import cos, exp, pi, sin, sqrt
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'aquarium-models'
OUT.mkdir(exist_ok=True)
SOURCE = ROOT / 'art' / 'aquarium'
SOURCE.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.length_unit = 'CENTIMETERS'
bpy.context.preferences.filepaths.save_version = 0

# Station, dorsal line, ventral line, beam radius. Positive height is Blender Z.
ARMOUR = [
    (0,-.017,-.046,.012),(.03,.009,-.057,.054),(.1,.051,-.061,.094),
    (.17,.084,-.06,.112),(.26,.112,-.058,.119),(.36,.112,-.055,.107),
    (.49,.084,-.048,.081),(.64,.05,-.039,.05),(.76,.036,-.03,.029),
    (.825,.039,-.029,.016),(.85,0,-.011,.002)]
CICHLID = [
    (0,.004,-.019,.014),(.035,.032,-.054,.039),(.1,.083,-.098,.063),
    (.17,.123,-.112,.083),(.27,.163,-.145,.101),(.39,.176,-.162,.106),
    (.52,.158,-.148,.092),(.63,.123,-.117,.07),(.73,.073,-.068,.041),
    (.79,.055,-.05,.023),(.835,.059,-.052,.014),(.85,.012,-.01,.002)]


def mix(a,b,t):
    return a+(b-a)*t


def smooth(a,b,s):
    t=np.clip((s-a)/(b-a),0,1)
    return t*t*(3-2*t)


def sections(path,x):
    i=0
    while i<len(path)-2 and x>path[i+1][0]:
        i+=1
    a,b=path[i:i+2]
    prev,nxt=path[max(0,i-1)],path[min(len(path)-1,i+2)]
    w=b[0]-a[0]
    u=(x-a[0])/w
    return [mix(a[k],b[k],u*u*(3-2*u))+w*u*(1-u)*(
        (1-u)*(b[k]-prev[k])/(b[0]-prev[0])-u*(nxt[k]-a[k])/(nxt[0]-a[0])) for k in (1,2,3)]


def pigment(armour):
    # One seamless wrap across both flanks, with a second map for relief.
    v,u=np.mgrid[0:512,0:1024]
    u,v=u/1023*.85,v/511
    h=np.cos(2*pi*v)
    side=np.arccos(h)/pi
    fade=smooth(.06,.19,u)
    if armour:
        rng=np.random.default_rng(924)
        x=u*33
        y=side*9
        x+=.26*np.sin(y*1.1+u*8)+.09*np.sin(3.7*y+x)
        y+=.22*np.sin(x*.9)+.12*np.cos(x*2.2+y)
        # Irregular amber edges around the dark centres of the armour plates.
        seeds=rng.random((39,18,2))
        i,j=np.floor(x).astype(int),np.floor(y).astype(int)
        r,t=np.full_like(x,10),np.full_like(x,10)
        for a in (-1,0,1):
            for b in (-1,0,1):
                delta=seeds[i+a,j+b]
                d=np.hypot(x-i-a-.5-.81*(delta[:,:,0]-.5),y-j-b-.5-.81*(delta[:,:,1]-.5))
                t=np.minimum(t,np.maximum(r,d))
                r=np.minimum(r,d)
        spot=1-smooth(.02,.21+.045*np.sin(x*3.1),t-r)
        tone=mix(np.array([.039,.032,.025]),np.array([.63,.381,.152]),spot[...,None])
        plate=(30*u+np.abs((side*6)%1-.5)*.47)%1
        tone*=(1+fade*(.27*np.sin(side*37)-.38*smooth(.78,1,plate)))[...,None]
        tone=mix(tone,np.array([.56,.39,.22]),.68*smooth(.7,1,side)[...,None])
        relief=fade*(.36*np.sin(side*37)-.45*smooth(.63,1,plate))-.22*spot
    else:
        y=side*14
        x=34*u+.5*(np.floor(y)%2)
        edge=(x+1.52*(y%1-.5)**2)%1
        shine=smooth(.17,.27,u)
        scales=1+shine*(.36*(1-smooth(.01,.27,edge))-.48*smooth(.62,1,edge))
        bars=(.5+.5*np.cos(58*u+1.55*h))**2
        tone=mix(np.array([.044,.089,.093]),np.array([.42,.54,.5]),smooth(.03,.61,side)[...,None])
        tone=mix(tone,np.array([.85,.71,.52]),smooth(.51,.84,side)[...,None])
        tone*=((1-.61*bars*fade*(1-smooth(.5,.79,side)))*scales)[...,None]
        tone+=np.array([.103,.052,.003])*np.sin(side*8+u*12)[...,None]*shine[...,None]
        tone+=np.array([.024,.068,.095])*(smooth(.05,.16,u)*(1-smooth(.2,.26,u)))[...,None]
        tone+=np.array([.135,.038,.006])*(smooth(.25,.6,side)*(1-smooth(.2,.32,u)))[...,None]
        relief=shine*(.35*np.sin(edge*pi)-.38*smooth(.68,.97,edge))
    dy,dx=np.gradient(relief)
    normal=np.stack([-dx,-dy,np.full_like(dx,.92)],axis=2)
    normal=.5+.5*normal/np.linalg.norm(normal,axis=2)[...,None]
    return tone,normal


def material(name,armour,skin=False,fins=False):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    nodes,links=mat.node_tree.nodes,mat.node_tree.links
    shader=nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=.48 if skin else .53 if fins else .29
    shader.inputs['Metallic'].default_value=.11 if skin else .03
    if skin:
        for is_normal,pixels in enumerate(pigment(armour)):
            image=bpy.data.images.new(name+(' Relief' if is_normal else ' Pigment'),1024,512,alpha=False)
            if is_normal:
                image.colorspace_settings.name='Non-Color'
            rgba=np.ones((512,1024,4),dtype=np.float32)
            rgba[:,:,:3]=np.clip(pixels,0,1)**(1 if is_normal else 1/2.2)
            image.pixels.foreach_set(rgba.ravel())
            image.update()
            image.pack()
            texture=nodes.new('ShaderNodeTexImage')
            texture.image=image
            texture.location=(-860,260-is_normal*430)
            if is_normal:
                normal=nodes.new('ShaderNodeNormalMap')
                normal.location=(-520,-240)
                normal.inputs['Strength'].default_value=.63
                links.new(texture.outputs['Color'],normal.inputs['Color'])
                links.new(normal.outputs['Normal'],shader.inputs['Normal'])
            else:
                links.new(texture.outputs['Color'],shader.inputs['Base Color'])
    else:
        color=nodes.new('ShaderNodeVertexColor')
        color.layer_name='Tint'
        color.location=(-550,240)
        links.new(color.outputs['Color'],shader.inputs['Base Color'])
        if fins:
            mat.surface_render_method='BLENDED'
            shader.inputs['Alpha'].default_value=.91
    return mat


def rgb(value):
    return Vector(tuple((((value>>k)&255)/255)**2.2 for k in (16,8,0)))


def rig_for(group,point,armour):
    data=bpy.data.armatures.new(group.name+' • anatomy')
    arm=bpy.data.objects.new(group.name+' • swim',data)
    group.objects.link(arm)
    bpy.context.view_layer.objects.active=arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    def joint(name,x,y=0,z=0,parent='Head'):
        b=data.edit_bones.new(name)
        # Local Z bends the spine sideways. Local Y pitches the fin rays.
        b.head=point(x,y,z)
        b.tail=point(x,y,z-.041)
        if parent:
            b.parent=data.edit_bones[parent]
    joint('Head',.18,parent=None)
    joint('Jaw',.06,-.047 if armour else -.015)
    joint('Back',.46 if armour else .39)
    joint('Peduncle',.64,parent='Back')
    joint('Caudal',.809,parent='Peduncle')
    joint('Dorsal',.36,.095 if armour else .142,parent='Back')
    for side,k in [('L',1),('R',-1)]:
        joint('Pectoral'+side,.23,-.03 if armour else 0,k*.086)
        joint('Ventral'+side,.39 if armour else .315,-.043 if armour else -.113,k*.034)
    bpy.ops.object.mode_set(mode='OBJECT')
    arm.data.display_type='STICK'
    arm.show_in_front=True
    arm.hide_render=True
    return arm


def spine(x,armour):
    for a,b,start,end in [('Head','Back',.415 if armour else .28,.55),
                          ('Back','Peduncle',.55,.732),('Peduncle','Caudal',.732,.86)]:
        if x<end:
            k=max(0,(x-start)/(end-start))
            return {a:1-k,b:k}
    return {'Caudal':1}


def hinged(weights,bone,factor):
    return {**{k:v*(1-factor) for k,v in weights.items()},bone:factor}


class Mesh:
    def __init__(self):
        self.points,self.faces,self.weights,self.colors,self.uv=[],[],[],[],[]

    def grid(self,n,m,fn,reverse=False):
        start=len(self.points)
        for i in range(n+1):
            for j in range(m+1):
                a=start+i*(m+1)+j
                pos,tint,weights=fn(i/n,j/m)
                self.points.append(pos)
                self.colors.append((*tint,1))
                self.uv.append((i/n,j/m))
                self.weights.append(weights)
                if i<n and j<m:
                    face=(a,a+1,a+m+2,a+m+1)
                    self.faces.append(face[::-1] if reverse else face)

    def finish(self,rig,group,point,mat):
        data=bpy.data.meshes.new(mat.name)
        data.from_pydata([point(*p) for p in self.points],[],self.faces)
        data.update()
        for f in data.polygons:
            f.use_smooth=True
        if 'Skin' in mat.name:
            uv=data.uv_layers.new(name='Flanks')
            for loop in data.loops:
                uv.data[loop.index].uv=self.uv[loop.vertex_index]
        else:
            color=data.color_attributes.new(name='Tint',domain='POINT',type='BYTE_COLOR')
            for i,v in enumerate(self.colors):
                color.data[i].color=v
        obj=bpy.data.objects.new(mat.name,data)
        group.objects.link(obj)
        obj.data.materials.append(mat)
        obj.parent=rig
        mod=obj.modifiers.new('Swim','ARMATURE')
        mod.object=rig
        for bone in rig.data.bones:
            vertex_group=obj.vertex_groups.new(name=bone.name)
            for i,w in enumerate(self.weights):
                if w.get(bone.name,0)>1e-6:
                    vertex_group.add([i],w[bone.name],'REPLACE')
        return obj



def fins_for(armour,path):
    fins=Mesh()
    palette=(0x412c21,0xd3ad6c,0xaf8349) if armour else (0x254351,0xccc9ab,0xde653f)

    def fan(n,fn,colors=palette):
        base,tip,rim=map(rgb,colors)
        def ray(u,v):
            ridge=max(0,cos(2*pi*u*n))**3
            band=(.5+.5*sin(v*34+sin(u*pi)*3+sin(u*34)+sin(u*67+v*16)))**2
            tone=base.lerp(tip,.52*ridge+.4*band).lerp(rim,max(0,(v-.895)*9))
            pos,w=fn(u,v*(.958+ridge*.042),ridge)
            return pos,tone,w
        fins.grid(n*4,16,ray)

    def tail(u,v,r):
        a=2*u-1
        x=mix(.797,.957+.043*a*a if armour else 1-.047*a*a,v)
        y=a*mix(.032 if armour else .048,(.069 if a<0 else .141) if armour else .145,v)+.008*sin(v*pi)
        return (x,y,.004*(r-.5)*v),spine(x,armour)
    fan(18,tail)

    def dorsal(u,v,r):
        base=.24+u*.39 if armour else .22+u*.48
        y=sections(path,base)[0]-.014
        h=(.20*(1-u**1.75)+.052*sin(u*pi)+.014 if armour else
           (.04+.072*(1-exp(-17*u))+.013*sin(u*9))*(1-.72*u**6))
        x=base+v*(.132-.088*u if armour else .046+.099*u)
        return (x,y+h*v,.009*sin(u*6)*v+.004*r),hinged(spine(base,armour),'Dorsal',v*.94)
    fan(13 if armour else 21,dorsal)

    def anal(u,v,r):
        x=.52+.18*u+v*(.116+.048*sin(u*pi))
        y=sections(path,.52+.18*u)[1]+.012-v*(.038 if armour else .065+.052*sin(u*pi)-.022*u)
        return (x,y,.004*sin(u*pi)*v+.002*r),spine(x,armour)
    fan(9,anal)

    if armour:
        def adipose(u,v,r):
            x=.68+.085*u+.013*v
            return (x,sections(path,x)[0]-.006+.034*v*(1-u),.002*r),spine(x,True)
        fan(4,adipose)
    for side,k in [('L',1),('R',-1)]:
        def pectoral(u,v,r):
            t=sin(u*pi)
            x=.225+v*(.078+.175*u if armour else .155+.112*t-.052*u)
            y=(-.026 if armour else .007)-u*(.036 if armour else .046)
            y+=v*(.004*u-.007 if armour else -.061*u+.031*t)+.003*r
            z=k*((.082 if armour else .064)+v*(.165-.083*u if armour else .092+.039*t))
            return (x,y,z),hinged({'Head':1},'Pectoral'+side,min(1,v*3))
        fan(11,pectoral,palette if armour else (0x77432d,0xe6bf7e,0xba7248))

        def ventral(u,v,r):
            x=(.394 if armour else .315)+.075*u+v*(.083+.06*sin(pi*u))
            y=(-.043 if armour else -.113)-v*(.021 if armour else .117-.063*u)
            z=k*(.034+v*(.129-.064*u if armour else .046))
            return (x,y,z),hinged(spine(x,armour),'Ventral'+side,min(1,v*3))
        fan(7,ventral)
    return fins


def face_for(armour,path):
    face=Mesh()

    def oval(x,y,z,w,h,d,tint,bone='Head'):
        def sphere(u,v):
            t=pi*(v-.5)
            return (x+w*cos(t)*cos(2*pi*u),y+h*sin(t),z+d*cos(t)*sin(2*pi*u)),rgb(tint),{bone:1}
        face.grid(16,9,sphere)

    def tube(points,r,tint):
        path=[Vector(p) for p in points]
        def ring(u,v):
            j=round(u*(len(path)-1))
            forward=(path[min(len(path)-1,j+1)]-path[max(0,j-1)]).normalized()
            a=forward.cross(Vector((0,0,1))).normalized()
            b=forward.cross(a)
            return path[j]+r*(a*cos(2*pi*v)+b*sin(2*pi*v)),rgb(tint),{'Head':1}
        face.grid(len(path)-1,6,ring)
    for k in (-1,1):
        x,y,z,r=(.146,.045,.087,.019) if armour else (.118,.036,.065,.026)
        oval(x,y,k*z,1.14*r,1.14*r,.58*r,0x22211b)
        oval(x,y,k*(z+.25*r),r,r,.5*r,0xc7a667 if armour else 0xef9640)
        oval(x,y,k*(z+.52*r),r*.72,r*.77,r*.36,0x060f17)
        oval(x-.24*r,y+.34*r,k*(z+.84*r),.22*r,.19*r,.09*r,0xffffec)
        if armour:
            tube([(.045,-.046,k*.044),(.038,-.054,k*.06),(.021,-.071,k*.078)],.003,0x795632)
            for i in range(3):
                tube([(.175,.04-i*.014,k*.108),(.206,.029-i*.012,k*.116),(.238,.022-i*.012,k*.119)],.0023,0xad8349)
        else:
            gill=[]
            for i in range(20):
                u=i/19
                x,y=.148+sin(u*pi)*.079,.094-u*.201
                a,b,r=sections(path,x)
                gill.append((x,y,k*(.001+r*sqrt(max(0,1-((2*y-a-b)/(a-b))**2)))))
            tube(gill,.0022,0x6e5241)
            tube([(x-.006,y,z) for x,y,z in gill],.0018,0xdfb183)
            oval(.054,.018,.045*k,.0055,.003,.002,0x34261a)
            tube([(.002,-.014,.021*k),(.022,-.019,.031*k),(.055,-.024,.049*k)],.0027,0x552f25)
    if armour:
        oval(.032,-.057,0,.042,.013,.056,0xb8905a,'Jaw')
        oval(.031,-.065,0,.028,.009,.039,0x49352a,'Jaw')
    else:
        oval(.015,-.005,0,.022,.011,.037,0xad7260)
        oval(.016,-.022,0,.019,.009,.032,0xdeae86,'Jaw')
    return face


def build(name,length,armour):
    path=ARMOUR if armour else CICHLID
    group=bpy.data.collections.new(name)
    scene.collection.children.link(group)
    def point(x,y,z):
        return ((x-.5)*length,-z*length,y*length)
    rig=rig_for(group,point,armour)
    body=Mesh()

    def ring(u,v):
        x=u*.85
        a,b,r=sections(path,x)
        c,s=cos(2*pi*v),sin(2*pi*v)
        arch=-sqrt(-c) if armour and c<0 else c
        # Low keels behind the head on the plated posterior flanks.
        ridges=1+.045*max(0,cos(2*pi*v*14))**3*min(1,max(0,8*(x-.19))) if armour else 1
        z=r*s*(1-.16*c if armour else 1)*ridges
        return (x,(a+b+arch*(a-b))/2,z),(1,1,1),spine(x,armour)
    body.grid(64,48 if armour else 36,ring)
    body.finish(rig,group,point,material(name+' Skin',armour,skin=True))
    fins_for(armour,path).finish(rig,group,point,material(name+' Fins',armour,fins=True))
    face_for(armour,path).finish(rig,group,point,material(name+' Face',armour))
    bpy.ops.object.select_all(action='DESELECT')
    for obj in group.objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active=rig
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',
                              use_selection=True,export_animations=False,export_skins=True,
                              export_yup=True,export_image_format='AUTO',export_materials='EXPORT')
    return rig


tilapia=build('tilapia',.35,False)
pleco=build('leopard-pleco',.42,True)
tilapia.location.z=.132
pleco.location.z=-.136
bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.overlay.show_overlays=False
        space.shading.color_type='TEXTURE'
        space.shading.type='MATERIAL'
        space.region_3d.view_rotation=(sqrt(.5),sqrt(.5),0,0)
        space.region_3d.view_perspective='ORTHO'
        space.region_3d.view_distance=.64
bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/'residents.blend'),compress=True)
