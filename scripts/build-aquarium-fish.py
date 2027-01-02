"""Build the aquarium's metre-scale, rigged fish in Blender 5.
blender -b --factory-startup --python-exit-code 1 -P scripts/build-aquarium-fish.py
Build the photo-based peacock bass separately with aquarium_photo.py.
Append -- --pilot for tilapia only, -- --ambush for pickerels, Jack Dempsey and gars, -- --nine for backwater species,
-- --seven for the river collection, -- --trio for Nile tilapia, carp and black crappie.
The UV paintings are synthesized here in the .blend, independent of inventory art.
"""
from math import cos, exp, pi, sin, sqrt
from pathlib import Path
import json
import struct
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import aquarium_backwater as lake
import aquarium_mouths as mouth
from aquarium_river import RIVER, CATS, river_fans, barbels, ambush
from aquarium_surfaces import (EYES, FIN_UV, PLECO_EYE, SPINY, TILAPIA_EYE, fin_atlas,
                               iris_map, operculum, scute_tip, skin_maps)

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
    (0,-.031,-.033,.001),(.003,-.018,-.043,.019),(.013,-.005,-.051,.037),
    (.03,.009,-.057,.054),(.1,.051,-.061,.094),
    (.17,.084,-.06,.112),(.26,.112,-.058,.119),(.36,.112,-.055,.107),
    (.49,.084,-.048,.081),(.64,.05,-.039,.05),(.76,.036,-.03,.029),
    (.825,.039,-.029,.016),(.85,0,-.011,.002)]
CICHLID = [
    (0,.016,-.028,.023),(.028,.034,-.055,.044),(.067,.062,-.079,.058),
    (.117,.102,-.091,.074),(.157,.126,-.103,.083),
    (.21,.142,-.129,.094),(.27,.162,-.147,.101),(.39,.176,-.162,.106),
    (.52,.158,-.148,.092),(.63,.123,-.117,.07),(.73,.073,-.068,.041),
    (.79,.055,-.05,.023),(.835,.059,-.052,.014),(.85,.012,-.01,.002)]


FRESHWATER={
    'nile-tilapia':[
        (0,.005,-.022,.016),(.041,.057,-.068,.051),(.117,.101,-.118,.079),
        (.21,.15,-.155,.108),(.34,.184,-.173,.119),(.45,.185,-.18,.115),
        (.57,.157,-.175,.088),(.68,.115,-.143,.064),(.766,.068,-.084,.038),
        (.81,.061,-.07,.024),(.85,.015,-.015,.002)],
    'common-carp':[
        (0,.003,-.025,.022),(.026,.038,-.051,.045),(.095,.078,-.068,.064),
        (.205,.129,-.094,.087),(.33,.166,-.121,.109),(.454,.173,-.129,.118),
        (.564,.154,-.12,.098),(.68,.104,-.086,.067),(.768,.063,-.057,.041),
        (.827,.057,-.054,.021),(.85,.009,-.008,.002)],
    'blackberry':[
        (0,.004,-.025,.015),(.04,.030,-.063,.029),(.112,.067,-.104,.049),
        (.218,.156,-.165,.066),(.348,.186,-.179,.076),(.45,.183,-.182,.075),
        (.57,.175,-.172,.061),(.676,.102,-.118,.041),(.745,.065,-.076,.029),
        (.814,.055,-.059,.016),(.85,.009,-.01,.002)]
}


def mix(a,b,t):
    return a+(b-a)*t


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


def eye_data(name):
    return EYES.get(name,PLECO_EYE if name=='leopard-pleco' else TILAPIA_EYE)


# Dorsal taper, shoulder, throat pinch and caudal compression. The longitudinal
# landmarks, jaw curves and fin insertions remain individual to each species.
SECTIONS = {
    'deep': (.154,.075,.27,.24),
    'fusiform': (.117,.048,.19,.29),
    'catfish': (.089,.028,.115,.26),
    'flexible': (.043,.015,.058,.19),
    'lance': (.077,.042,.125,.31),
    'armoured': (0,0,0,.12),
}


def family(name):
    if name=='leopard-pleco':
        return 'armoured'
    if name in lake.FLEX:
        return 'flexible'
    if name in CATS:
        return 'catfish'
    if name in ambush.GARS or name in ambush.PIKES:
        return 'lance'
    if name in ('grass-carp','common-carp',lake.SUCKER,lake.BASS,'bowfin','european-perch','peacock-bass'):
        return 'fusiform'
    return 'deep'


def width_at(name,x,y,c,beam):
    """Half-section at height c. Use the same fitted surface for every facial insert."""
    taper,shoulder,pinch,compression=SECTIONS[family(name)]
    top=max(0,c)
    keel=exp(-((x-.76)/.103)**2)
    neck=exp(-((x-.164)/.068)**2)
    shape=1-taper*top**2+shoulder*exp(-((c-.41)/.28)**2)
    shape-=pinch*neck*max(-c,0)**1.32+compression*keel*c*c
    if name=='leopard-pleco':
        return beam*(shape-.16*c)
    if x<.34:
        eye,h,r,_,_=eye_data(name)
        # Supraorbital ridge, nasal depression, cheek and the maxillary bar.
        dx=(x-eye)/r
        dy=(y-h)/r
        shape+=.096*exp(-.43*dx*dx-3.2*(dy-.99+.21*dx*dx)**2)
        shape-=.094*exp(-1.3*(dx+1.96)**2-2.7*(dy-.18)**2)
        shape+=.085*exp(-.44*(dx-1.14)**2-.92*(dy+1.46)**2)
        if name in mouth.MOUTHS and name not in ambush.GARS:
            reach=mouth.MOUTHS[name][0]
            shape+=.081*exp(-((x-.73*reach)/(.51*reach))**2-((y-mouth.seam(name,x)-.012)/.009)**2)
    return beam*shape


def material(name,armour,kind='Face'):
    mat=bpy.data.materials.new(name+' '+kind)
    mat.use_nodes=True
    nodes,links=mat.node_tree.nodes,mat.node_tree.links
    shader=nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value={'Eye':.17,'Face':.64 if armour else .48,
                                               'Fins':.62 if armour else .52,'Skin':.53}[kind]

    def texture(label,pixels,y=220,raw=False):
        h,w,channels=pixels.shape
        image=bpy.data.images.new(name+' '+label,w,h,alpha=channels==4)
        if raw:
            image.colorspace_settings.name='Non-Color'
        rgba=np.ones((h,w,4),dtype=np.float32)
        rgba[:,:,:channels]=np.clip(pixels,0,1)
        image.pixels.foreach_set(rgba.ravel())
        image.update()
        image.pack()
        tex=nodes.new('ShaderNodeTexImage')
        tex.image=image
        tex.location=(-920,y)
        return tex.outputs

    if kind=='Skin':
        pigment,relief,orm=skin_maps(armour,name)
        color=texture('Pigment',pigment)
        normal=nodes.new('ShaderNodeNormalMap')
        normal.location=(-526,-494)
        normal.inputs['Strength'].default_value=1.14 if armour else .98
        links.new(texture('Relief',relief,-500,True)['Color'],normal.inputs['Color'])
        links.new(normal.outputs['Normal'],shader.inputs['Normal'])
        split=nodes.new('ShaderNodeSeparateColor')
        split.location=(-526,-150)
        links.new(texture('Cavity Roughness Metal',orm,-140,True)['Color'],split.inputs['Color'])
        output=nodes.new('ShaderNodeGroup')
        group=bpy.data.node_groups.get('glTF Material Output')
        if not group:
            group=bpy.data.node_groups.new('glTF Material Output','ShaderNodeTree')
            group.interface.new_socket(name='Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
        output.node_tree=group
        output.location=(-240,-350)
        links.new(split.outputs['Red'],output.inputs['Occlusion'])
        for channel,key in [('Green','Roughness'),('Blue','Metallic')]:
            links.new(split.outputs[channel],shader.inputs[key])
    elif kind=='Eye':
        color=texture('Iris',iris_map(armour,name))
    elif kind=='Fins':
        color=texture('Fin rays',fin_atlas(armour,name))
        mat.surface_render_method='BLENDED'
        links.new(color['Alpha'],shader.inputs['Alpha'])
    else:
        vertex=nodes.new('ShaderNodeVertexColor')
        vertex.layer_name='Tint'
        vertex.location=(-550,240)
        color=vertex.outputs
    links.new(color['Color'],shader.inputs['Base Color'])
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
    joint('Jaw',mouth.MOUTHS.get(group.name,(.06,))[0],-.047 if armour else -.015)
    joint('Back',.46 if armour else .36)
    joint('Loin',.503,parent='Back')
    joint('Peduncle',.623,parent='Loin')
    joint('Wrist',.725,parent='Peduncle')
    joint('Caudal',.809,parent='Wrist')
    joint('FanTip',.897,parent='Caudal')
    joint('Dorsal',.36,.095 if armour else .142,parent='Back')
    lake.rig(group.name,joint)
    if group.name=='blackberry':
        for label,height in [('Sail',.173),('Anal',-.153)]:
            for i in range(3):
                joint(label+str(i),.485+.091*i,height,parent='Back')
    for side,k in [('L',1),('R',-1)]:
        hinge=.172+(.103 if group.name==ambush.LONG else .026 if group.name==ambush.FL else 0)
        joint('Gill'+side,hinge,0,k*.045,parent='Wave3' if group.name in lake.FLEX else 'Head')
        if group.name in ambush.AMBUSH:
            p,v=ambush.roots(group.name)
            path=RIVER[group.name][1]
            joint('Pectoral'+side,p,sections(path,p)[1]*.34,k*sections(path,p)[2]*.88)
            joint('Ventral'+side,v,sections(path,v)[1]*.87,k*.016,parent='Back' if v>.5 else 'Head')
            continue
        if group.name in CATS:
            joint('Whisker'+side,.041,-.025,k*.052)
        if group.name==lake.EEL:
            joint('Pectoral'+side,.151,-.011,k*.033,parent='Wave1')
        else:
            joint('Pectoral'+side,.23 if armour else .252,-.03,k*(.086 if armour else .097))
        joint('Ventral'+side,.39 if armour else .315,-.043 if armour else -.113,k*.034)
    for side,k in [('L',1),('R',-1)]:
        base='Pectoral'+side
        joint(base+'Tip',.354,-.037,k*.119,parent=base)
        root=data.edit_bones[base]
        tip=data.edit_bones[base+'Tip']
        tip.head=root.head+Vector(point(.593,-.019,.038*k))
        tip.tail=tip.head+Vector(point(.5,0,-.041))
    bpy.ops.object.mode_set(mode='OBJECT')
    arm.data.display_type='STICK'
    arm.show_in_front=True
    arm.hide_render=True
    return arm


def spine(x,armour):
    for a,b,start,end in [('Head','Back',.413 if armour else .29,.485),
                          ('Back','Loin',.485,.578),('Loin','Peduncle',.578,.69),
                          ('Peduncle','Wrist',.69,.774),('Wrist','Caudal',.774,.862),
                          ('Caudal','FanTip',.862,.959)]:
        if x<end:
            k=max(0,(x-start)/(end-start))
            return {a:1-k,b:k}
    return {'FanTip':1}


def hinged(weights,bone,factor):
    return {**{k:v*(1-factor) for k,v in weights.items()},bone:factor}


class Mesh:
    def __init__(self):
        self.points,self.faces,self.weights,self.colors,self.uv=[],[],[],[],[]

    def grid(self,n,m,fn,reverse=False,texcoord=None,projected=False):
        start=len(self.points)
        for i in range(n+1):
            for j in range(m+1):
                a=start+i*(m+1)+j
                if projected:
                    (pos,tint,weights),uv=fn(i/n,j/m)
                else:
                    pos,tint,weights=fn(i/n,j/m)
                    uv=texcoord(i/n,j/m) if texcoord else (i/n,j/m)
                self.points.append(pos)
                if tint is not None:
                    self.colors.append((*tint,1))
                self.uv.append(uv)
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
        if not mat.name.endswith('Face'):
            uv=data.uv_layers.new(name='UVMap')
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



def fins_for(armour,path,name):
    fins=Mesh()
    carp=name=='common-carp'
    bass=name=='blackberry'
    def ripple(label,u,v,x):
        # Blend three successive rays. Keep the bases attached to the spine.
        t=u*2
        j=min(1,int(t))
        k=v**1.5
        weights={b:w*(1-k) for b,w in spine(x,False).items()}
        weights[label+str(j)]=k*(1-t+j)
        weights[label+str(j+1)]=k*(t-j)
        return weights
    def fan(n,fn,kind='pair'):
        x,y,w,h=FIN_UV[kind]
        base,base_weights=fn(.5,0,1)
        side=next((b for b in base_weights if b.startswith('Pectoral')),None)
        # Paired membranes share the atlas; their roots have independent pivots.
        if not side:
            _,distal=fn(.5,.9,1)
            side=next((b for b in distal if b.startswith('Pectoral')),None)
        spiny=kind=='sail' and base[1]>0 and base[0]<.54 and name in SPINY
        def ray(u,v):
            ridge=max(0,cos(2*pi*u*n))**3
            tooth=.112 if spiny and u<.55 else .024
            pos,weights=fn(u,v*(1-tooth*(1-ridge)),ridge)
            if side and v>.5:
                weights=hinged(weights,side+'Tip',((v-.5)*2)**1.36)
            return pos,None,weights
        def uv(u,v):
            return ((x+3.5+u*(w-7))/512,(y+3.5+v*(h-7))/512)
        fins.grid(n*(2 if n>=32 else 4),6,ray,texcoord=uv)
        if side:
            # The fleshy base emerges through the flank and tapers into the web.
            sign=1 if side.endswith('L') else -1
            def shoulder(u,v):
                # Match the actual insertion angle, including the bottom dwellers.
                theta=2*pi*v
                f=.5+.47*sin(theta)*sqrt(1-u*u)
                (xx,yy,zz),_,weights=ray(f,u*(.094+.012*cos(18*pi*f)))
                radius=.0055*sqrt(1-u*u)
                z=zz+sign*(radius*cos(theta)-.012*(1-u)**2)
                return ((xx-.009*(1-u),yy,z),None,weights),uv(f,.04+.075*u)
            fins.grid(7,16,shoulder,reverse=sign<0,projected=True)
        if spiny:
            for j in range(1,int(n*.55)+1):
                def spine_ray(u,v):
                    (xx,yy,zz),_,weights=ray(j/n,u)
                    rad=.0023*(1-u)**.72
                    return (xx+rad*cos(2*pi*v),yy+.004*u,zz+rad*sin(2*pi*v)),None,weights
                fins.grid(5,5,spine_ray,texcoord=lambda u,v:uv(j/n,u))

    if name in RIVER:
        river_fans(name,path,fan,sections,spine,hinged)
        return fins

    def tail(u,v,r):
        a=2*u-1
        if name in FRESHWATER:
            notch=.089 if carp else .032 if bass else -.016
            edge=1-max(0,-notch)-notch*(1-abs(a)**.91)
            # Account for the protruding lips in snout-to-tail length.
            edge-=.011 if carp else .004 if bass else .009
            y=a*mix(.05,.166 if bass else .143,v)*(1-.09*v*abs(a)**9)
            x=mix(.798,edge-.009*abs(a)**14,v)
            return (x,y,.005*(r-.5)*v),spine(x,False)
        x=mix(.797,.957+.043*a*a if armour else 1-.047*a*a,v)
        y=a*mix(.032 if armour else .048,(.078 if a<0 else .141) if armour else .145,v)+.008*sin(v*pi)
        return (x,y,.004*(r-.5)*v),spine(x,armour)
    fan(18,tail,'tail')

    def dorsal(u,v,r):
        if bass or carp:
            base=.398+.28*u if bass else .372+.323*u
            x=base+v*(.091+.085*sin(pi*u) if bass else .047+.039*sin(pi*u))
            h=.130*sin(pi*u)**.63+.024 if bass else .122*exp(-((u-.197)/.187)**2)+.062*sin(pi*u)+.01
            y=sections(path,base)[0]-.013+v*h
            weights=ripple('Sail',u,v,base) if bass else hinged(spine(base,False),'Dorsal',v*.94)
            return (x,y,.004*r),weights
        base=.24+u*.39 if armour else .22+u*.48
        y=sections(path,base)[0]-.014
        h=(.17*(1-u**2.23)+.077*sin(u*pi)+.012 if armour else
           (.03+.081*(1-exp(-14*u))+.012*sin(u*9))*(1-.56*u**6))
        x=base+v*(.132-.088*u if armour else .029+.114*u)
        return (x,y+h*v,.009*sin(u*6)*v+.004*r),hinged(spine(base,armour),'Dorsal',v*.94)
    fan(13 if armour else 21,dorsal,'sail')

    def anal(u,v,r):
        if bass or carp:
            base=.449+.24*u if bass else .602+.112*u
            x=base+v*(.117+.055*sin(pi*u) if bass else .062)
            y=sections(path,base)[1]+.008-v*(.023+(.129 if bass else .098)*sin(pi*u)**.68)
            return (x,y,.004*r),ripple('Anal',u,v,base) if bass else spine(base,False)
        x=.52+.18*u+v*(.116+.048*sin(u*pi))
        y=sections(path,.52+.18*u)[1]+.012-v*(.038 if armour else .065+.052*sin(u*pi)-.022*u)
        return (x,y,.004*sin(u*pi)*v+.002*r),spine(x,armour)
    fan(21 if bass else 9,anal,'sail' if bass else 'pair')

    if armour:
        def adipose(u,v,r):
            x=.68+.085*u+.013*v
            return (x,sections(path,x)[0]-.006+.034*v*(1-u),.002*r),spine(x,True)
        fan(4,adipose)
    for side,k in [('L',1),('R',-1)]:
        def pectoral(u,v,r):
            t=sin(u*pi)
            if name in FRESHWATER:
                x=.246+v*(.131+.073*t-.049*u)
                y=-.02-.048*u+v*((-.062 if carp else .023)-.036*u+.03*t)
                z=k*((.063 if bass else .085 if carp else .098)+v*(.083+.04*t))
                return (x,y,z),hinged({'Head':1},'Pectoral'+side,min(1,v*3))
            x=(.225 if armour else .252)+v*(.078+.175*u if armour else .157+.09*t-.045*u)
            y=(-.026 if armour else -.018)-u*(.036 if armour else .032)
            y+=v*(.004*u-.007 if armour else -.035*u+.03*t)+.003*r
            z=k*((.094 if armour else .097)+v*(.153-.083*u if armour else .082+.039*t))
            return (x,y,z),hinged({'Head':1},'Pectoral'+side,min(1,v*3))
        fan(11,pectoral)

        def ventral(u,v,r):
            if name in FRESHWATER:
                base=(.425 if carp else .289)+.078*u
                y=sections(path,base)[1]+.018-v*((.103 if carp else .142)-.049*u)
                return (base+.094*v,y,k*(.027+.044*v)),hinged(spine(base,False),'Ventral'+side,min(1,v*3))
            x=(.394 if armour else .315)+.075*u+v*(.083+.06*sin(pi*u))
            y=(-.043 if armour else -.113)-v*(.021 if armour else .117-.063*u)
            z=k*(.034+v*(.129-.064*u if armour else .046))
            return (x,y,z),hinged(spine(x,armour),'Ventral'+side,min(1,v*3))
        fan(7,ventral)
    return fins


def eye_pair(face,armour,path,name):
    """Blend the outer socket into the cheek. Dome the iris towards the viewer."""
    eyes=Mesh()
    cx,cy,r,rim,_=eye_data(name)
    def flank(x,y):
        top,low,beam=sections(path,x)
        c=max(-1,min(1,(2*y-top-low)/(top-low)))
        if armour and c<0:
            c=(sqrt(1.61**2+2.44*c)-1.61)/1.22
        return width_at(name,x,y,c,beam)*sqrt(1-c*c)

    for sign in (-1,1):
        def locus(u,t,depth):
            a=2*pi*u
            x,y=cx+cos(a)*t*r,cy+sin(a)*t*r*.958
            return x,y,sign*(flank(x,y)+depth*r)

        def cornea(u,v):
            # A spherical cap over a virtual recessed iris (see gallery shader).
            return locus(u,v,.166+sqrt(1.39-v*v)-sqrt(.39)),None,{'Head':1}
        eyes.grid(40,8,cornea,reverse=sign<0,
                  texcoord=lambda u,v:(.5+.499*v*cos(2*pi*u),.5+.499*v*sin(2*pi*u)))

        def socket(u,v):
            angle=2*pi*u
            fleck=sin(21*angle+v*3)*cos(38*angle-v*7)
            t=.89+v*(rim/r-.89+.029*cos(2*angle)+.034*fleck)
            depth=.19+.072*sin(v*pi*2)-.236*v*v+.012*v*fleck+.072*max(0,sin(angle))*(1-v)
            color=rgb(0x1d1612 if armour else 0x10222a)
            edge=rgb(0x604930 if armour else 0x658192)
            shade=(.63-.29*sin(angle))*(.92+.19*cos(angle*25)+.21*cos(6*angle+5*v)+.36*fleck)
            return locus(u,t,depth),color.lerp(edge,v**.75)*shade,{'Head':1}
        face.grid(56,6,socket,reverse=sign<0)
    return eyes


def face_for(armour,path,name):
    face=Mesh()

    def oval(x,y,z,w,h,d,tint,bone='Head'):
        def sphere(u,v):
            t=pi*(v-.5)
            return (x+w*cos(t)*cos(2*pi*u),y+h*sin(t),z+d*cos(t)*sin(2*pi*u)),rgb(tint),{bone:1}
        face.grid(16,9,sphere)

    for k in (-1,1):
        if armour:
            def barbel(u,v):
                w=.0045*(1-.98*u)
                x=.041-.022*u+.007*u*u+w*cos(2*pi*v)
                y=-.047-.024*u-.003*sin(pi*u)+w*sin(2*pi*v)
                z=k*(.039+.048*u)
                return (x,y,z),rgb(0x98683d).lerp(rgb(0x3a291d),u),{'Jaw':1}
            face.grid(12,8,barbel,reverse=k<0)
        else:
            if name in ambush.GARS+ambush.PIKES:
                oval(.026,sections(path,.026)[0]*.75,sections(path,.026)[2]*.64*k,.003,.0014,.0013,0x34261a)
            else:
                ex,ey,rad,_,_=eye_data(name)
                nx,ny=ex-1.96*rad,ey+.18*rad
                a,b,r=sections(path,nx)
                c=max(-1,min(1,(2*ny-a-b)/(a-b)))
                lateral=width_at(name,nx,ny,c,r)*sqrt(1-c*c)
                oval(nx,ny,(lateral+.0004)*k,.17*rad,.106*rad,.079*rad,0x34261a)
            if name in CATS:
                barbels(face,k,rgb,name)
            if name=='common-carp':
                for size in (.59,1):
                    def whisker(u,v):
                        radius=.004*(1-.96*u)
                        x=.027*size+u*u*.062*size+radius*cos(2*pi*v)
                        y=-.024-.051*u*size+radius*sin(2*pi*v)
                        z=k*(.029+.01*size+.019*sin(2.31*u))
                        return (x,y,z),rgb(0xc88a42).lerp(rgb(0x80401c),u),{'Jaw':1}
                    face.grid(16,8,whisker,reverse=k<0)
    if name==lake.SUCKER:
        lake.sucker_disc(face,rgb)
    elif armour:
        def sucker(u,v):
            a=2*pi*u
            muscle=sin(v*pi)
            r=.38+.62*v
            y=-.056-.016*muscle+.0012*sin(52*a)*muscle
            lip=rgb(0x3d281b).lerp(rgb(0xa57d52),muscle*(.86+.14*cos(52*a)))
            return (.036+.038*cos(a)*r,y,.054*sin(a)*r),lip,{'Jaw':1}
        face.grid(108,8,sucker)
        oval(.036,-.055,0,.025,.004,.031,0x211817,'Jaw')
    elif name in ambush.GARS:
        mouth.palate(face,name,lambda x:sections(path,x),rgb)
    else:
        mouth.folds(face,name,lambda x:sections(path,x),rgb,lambda x,y,c,r:width_at(name,x,y,c,r))
    eyes=eye_pair(face,armour,path,name)
    return face,eyes


def scutes(mesh,surface):
    """Only the armoured catfish retains overlapping physical plates."""
    for side in (-1,1):
        for row in range(5):
            for col in range(1,21):
                seed=sin(row*35.71+col*4.9+side*.22)
                def flap(u,v):
                    b=(v-.5)*.994
                    x=.221+(col-.32*(row%2)+scute_tip(b)+.96*u-.995)/34
                    h=(row+.5+b-.11*sin(7*x))/6.2+.078
                    breadth=.54+.46*cos(2*pi*b)
                    height=(.0021+.0032*breadth)*sin(pi*u*.71)
                    height+=.0026*breadth*u*u+.00049*seed
                    height*=min(1,(.85-x)*9,.40+(x-.20)*13)
                    height*=.28 if row==4 else .74 if row==0 else .9
                    if u==0 or v==0 or v==1:
                        height=-.00049
                    uv=(x/.85,.5*h if side>0 else 1-.5*h)
                    return surface(*uv,height),uv
                mesh.grid(3,5,flap,reverse=side<0,projected=True)


def gill_covers(mesh,name,surface):
    # The trailing edge doubles back into the dark slot, with a fixed hinge
    # under the cheek. Both sides sample the skin UVs along the actual rim.
    length=.967 if name==lake.EEL else .85
    for sign,bone in [(1,'GillL'),(-1,'GillR')]:
        def cover(u,v):
            h=.238+.53*v
            strength=sin(pi*v)**.72
            station=operculum(h)+(.103 if name==ambush.LONG else .026 if name==ambush.FL else 0)
            x=station-.055*(1-u)**2-.004*u**12
            uv=(x/length,h*.5 if sign>0 else 1-h*.5)
            (px,y,z),_,weights=surface(*uv)
            depth=.0055 if name not in lake.FLEX else .0022
            lift=depth*(strength*(1.36*sin(pi*u*.87)-1.1*u**8)-.21)
            weight=strength*u**1.5
            return ((px,y,z+sign*lift),None,hinged(weights,bone,weight)),uv
        mesh.grid(9,26,cover,projected=True,reverse=sign<0)


def build(name,length,armour):
    path=RIVER[name][1] if name in RIVER else FRESHWATER.get(name,ARMOUR if armour else CICHLID)
    group=bpy.data.collections.new(name)
    scene.collection.children.link(group)
    def point(x,y,z):
        return ((x-.5)*length,-z*length,y*length)
    rig=rig_for(group,point,armour)
    body=Mesh()

    def ring(u,v,lift=0):
        x=u*(.967 if name==lake.EEL else .85)
        a,b,r=sections(path,x)
        c,s=cos(2*pi*v),sin(2*pi*v)
        arch=c*(1.61+.61*c) if armour and c<0 else c
        if name in mouth.MOUTHS:
            a,b,r=mouth.muzzle(name,x,(a,b,r))
        elif name in RIVER and x<.018:
            # Close the muzzle under the lips, including the frontal view.
            f=sqrt(max(0,1-((x-.018)/.018)**2))
            a,b,r=mix(-.009,a,f),mix(-.009,b,f),r*f
        if name in RIVER and name!=lake.EEL and x>.788:
            # Round off the caudal peduncle inside the web of the tail.
            f=sqrt(max(0,1-((x-.788)/.062)**2))
            a,b,r=a*f,b*f,r*f
        y=(a+b+arch*(a-b))/2+c*lift
        z=(width_at(name,x,y,c,r)+lift)*s
        if not armour and name not in lake.FLEX:
            side=min(v,1-v)*2
            d=x-operculum(side)-(.103 if name==ambush.LONG else .026 if name==ambush.FL else 0)
            flare=.005*exp(-((d+.015)/.021)**2)-.003*exp(-(d/.008)**2)
            flare+=.003*exp(-((d+.061)/.012)**2)-.002*exp(-((d+.048)/.008)**2)
            z+=s*flare
        weights=lake.chain_weight(x) if name in lake.FLEX else spine(x,armour)
        if name in mouth.MOUTHS and x<mouth.MOUTHS[name][0]:
            w=mouth.jaw_weight(name,x,y)
            weights={'Head':1-w,'Jaw':w}
        return (x,y,z),None,weights
    # Pack extra rings into the snout to keep the lip root flush in close-up.
    def station(u):
        return .029*(u/.1)**2 if u<.1 else .029+.971*((u-.1)/.9)**1.28
    if armour:
        body.grid(114,40,ring)
    elif name in ambush.GARS:
        # Separate lip loops: no stretched skin across the open bill.
        reach=mouth.MOUTHS[name][0]
        for strip,count in enumerate((12,24,12)):
            def half(u,v):
                x=reach*u**1.5
                edge=mouth.gape_angle(name,x,sections(path,x))
                cuts=(0,edge,1-edge,1)
                uv=x/.85,mix(cuts[strip],cuts[strip+1],v)
                pos,_,_=ring(*uv)
                w=mouth.bill_weight(x,reach) if strip==1 else 0
                return (pos,None,{'Head':1-w,'Jaw':w}),uv
            body.grid(31,count,half,projected=True)
        def trunk(u,v):
            return mix(reach/.85,1,u),v
        body.grid(76,36,lambda u,v:ring(*trunk(u,v)),texcoord=trunk)
    else:
        body.grid(104,28 if name in lake.FLEX else 40,lambda u,v:ring(station(u),v),texcoord=lambda u,v:(station(u),v))
    if armour:
        scutes(body,ring)
    gill_covers(body,name,ring)
    face,eyes=face_for(armour,path,name)
    for geo,kind in [(body,'Skin'),(fins_for(armour,path,name),'Fins'),(face,'Face'),(eyes,'Eye')]:
        geo.finish(rig,group,point,material(name,armour,kind))
    bpy.ops.object.select_all(action='DESELECT')
    for obj in group.objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active=rig
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',
                              use_selection=True,export_animations=False,export_skins=True,
                              export_yup=True,export_image_format='WEBP',export_image_quality=88,
                              export_materials='EXPORT')
    pack_attributes(OUT/(name+'.glb'))
    return rig


def pack_attributes(path):
    """Use core glTF normalized attributes, keeping positions and normals intact."""
    raw=path.read_bytes()
    end=20+struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:end])
    views=doc['bufferViews']
    binary=raw[end+8:]
    chunks=[binary[v['byteOffset']:v['byteOffset']+v['byteLength']] for v in views]
    for mesh in doc['meshes']:
        for primitive in mesh['primitives']:
            for key,index in primitive['attributes'].items():
                if key not in ('WEIGHTS_0','TEXCOORD_0'):
                    continue
                a=doc['accessors'][index]
                i=a['bufferView']
                assert a['componentType']==5126 and not a.get('byteOffset') and 'byteStride' not in views[i]
                data=np.frombuffer(chunks[i],dtype='<f4').reshape(a['count'],-1)
                if key=='WEIGHTS_0':
                    assert np.allclose(data.sum(axis=1),1,atol=1e-5)
                    w=np.rint(data*255).astype(np.int32)
                    w[np.arange(len(w)),w.argmax(axis=1)]+=255-w.sum(axis=1)
                    assert w.min()>=0 and w.max()<=255
                    chunks[i]=w.astype('u1').tobytes()
                    a.update(componentType=5121,normalized=True)
                elif data.min()>=0 and data.max()<=1:
                    chunks[i]=np.rint(data*65535).astype('<u2').tobytes()
                    a.update(componentType=5123,normalized=True)
    blob=bytearray()
    for view,chunk in zip(views,chunks):
        view.update(byteOffset=len(blob),byteLength=len(chunk))
        blob.extend(chunk)
        blob.extend(bytes(-len(blob)%4))
    doc['buffers'][0]['byteLength']=len(blob)
    meta=json.dumps(doc,separators=(',',':')).encode()
    meta+=b' '*(-len(meta)%4)
    header=struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(blob),len(meta),b'JSON')
    path.write_bytes(header+meta+struct.pack('<I4s',len(blob),b'BIN\0')+blob)


trio='--trio' in sys.argv
seven='--seven' in sys.argv
nine='--nine' in sys.argv
six='--ambush' in sys.argv
pilot='--pilot' in sys.argv
if pilot:
    build('tilapia',.35,False)
elif six:
    for i,(name,spec) in enumerate(ambush.AMBUSH.items()):
        if name==ambush.BASS:
            continue  # Keep the photographic reconstruction intact.
        rig=build(name,spec[0],False)
        rig.location=(.48*(2*(i%2)-1),0,.29-.29*(i//2))
elif nine:
    for i,(name,spec) in enumerate(lake.BACKWATER.items()):
        rig=build(name,spec[0],False)
        rig.location=(.354*(2*(i%2)-1) if i!=8 else 0,0,.51-.246*(i//2))
elif seven:
    for i,name in enumerate(n for n in RIVER if n not in lake.BACKWATER and n not in ambush.AMBUSH):
        rig=build(name,RIVER[name][0],False)
        rig.location=(.33*(2*(i%2)-1) if i!=6 else 0,0,.42-.28*(i//2))
elif trio:
    build('nile-tilapia',.40,False).location.z=.284
    build('common-carp',.55,False).location.z=0
    build('blackberry',.28,False).location.z=-.26
else:
    build('tilapia',.35,False).location.z=.132
    build('leopard-pleco',.42,True).location.z=-.136
bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.overlay.show_overlays=False
        space.shading.color_type='TEXTURE'
        space.shading.type='MATERIAL'
        space.region_3d.view_rotation=(sqrt(.5),sqrt(.5),0,0)
        space.region_3d.view_perspective='ORTHO'
        space.region_3d.view_distance=1.43 if six else .64
if pilot:
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/'tilapia-pilot.blend'),compress=True)
elif six:
    legacy=[n for n in ambush.AMBUSH if n!=ambush.BASS and n not in ambush.GARS]
    lake.save_sources(bpy,SOURCE,[('ambush',legacy),('gars',ambush.GARS)])
elif nine:
    lake.save_sources(bpy,SOURCE)
else:
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/('river.blend' if seven else 'freshwater.blend' if trio else 'residents.blend')),compress=True)
