"""Build the aquarium's metre-scale, rigged fish in Blender 5.
blender -b --factory-startup --python-exit-code 1 -P scripts/build-aquarium-fish.py
Append -- --ambush for pickerels, cichlids and gars, -- --nine for backwater species,
-- --seven for the river collection, -- --trio for Nile tilapia, carp and black crappie.
The UV paintings are synthesized here in the .blend, independent of inventory art.
"""
from math import cos, exp, pi, sin, sqrt
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import aquarium_backwater as lake
import aquarium_mouths as mouth
from aquarium_river import RIVER, CATS, river_fans, barbels, ambush
from aquarium_surfaces import (EYES, FIN_UV, PLECO_EYE, TILAPIA_EYE, fin_atlas,
                               iris_map, operculum, scale_tip, scute_tip, skin_maps)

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
    (0,.004,-.019,.014),(.035,.041,-.055,.042),(.1,.083,-.098,.063),
    (.17,.123,-.112,.083),(.27,.163,-.145,.101),(.39,.176,-.162,.106),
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
        links.new(texture('Roughness Metal',orm,-140,True)['Color'],split.inputs['Color'])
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
    joint('Back',.46 if armour else .39)
    joint('Peduncle',.64,parent='Back')
    joint('Caudal',.809,parent='Peduncle')
    joint('Dorsal',.36,.095 if armour else .142,parent='Back')
    lake.rig(group.name,joint)
    if group.name=='blackberry':
        for label,height in [('Sail',.173),('Anal',-.153)]:
            for i in range(3):
                joint(label+str(i),.485+.091*i,height,parent='Back')
    for side,k in [('L',1),('R',-1)]:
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
        def ray(u,v):
            ridge=max(0,cos(2*pi*u*n))**3
            tooth=.068 if kind=='sail' and not armour else .026
            pos,weights=fn(u,v*(1-tooth*(1-ridge)),ridge)
            return pos,None,weights
        def uv(u,v):
            return ((x+3.5+u*(w-7))/512,(y+3.5+v*(h-7))/512)
        fins.grid(n*4,16,ray,texcoord=uv)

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
    cx,cy,r,rim,_=EYES.get(name,PLECO_EYE if armour else TILAPIA_EYE)
    def flank(x,y):
        top,low,beam=sections(path,x)
        c=max(-1,min(1,(2*y-top-low)/(top-low)))
        if armour and c<0:
            c=(sqrt(1.61**2+2.44*c)-1.61)/1.22
        return beam*sqrt(1-c*c)*(1-.16*c if armour else 1)

    for sign in (-1,1):
        def locus(u,t,depth):
            a=2*pi*u
            x,y=cx+cos(a)*t*r,cy+sin(a)*t*r*.958
            return x,y,sign*(flank(x,y)+depth*r)

        def cornea(u,v):
            # A single convex surface carries the iris. The highlight comes from lighting.
            return locus(u,v,.146+.492*(1-v*v)),None,{'Head':1}
        eyes.grid(48,10,cornea,reverse=sign<0,
                  texcoord=lambda u,v:(.5+.499*v*cos(2*pi*u),.5+.499*v*sin(2*pi*u)))

        def socket(u,v):
            angle=2*pi*u
            fleck=sin(21*angle+v*3)*cos(38*angle-v*7)
            t=.89+v*(rim/r-.89+.029*cos(2*angle)+.034*fleck)
            depth=.189+.044*sin(v*pi*2)-.21*v*v+.013*v*fleck
            color=rgb(0x1d1612 if armour else 0x10222a)
            edge=rgb(0x604930 if armour else 0x658192)
            shade=(.63-.29*sin(angle))*(.92+.19*cos(angle*25)+.21*cos(6*angle+5*v)+.36*fleck)
            return locus(u,t,depth),color.lerp(edge,v**.75)*shade,{'Head':1}
        face.grid(96,9,socket,reverse=sign<0)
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
                oval(.054,.018,sections(path,.054)[2]*.924*k,.0045,.0028,.0017,0x34261a)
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
        mouth.folds(face,name,lambda x:sections(path,x),rgb)
    eyes=eye_pair(face,armour,path,name)
    return face,eyes


def body_plates(mesh,armour,surface):
    """Sculpt each exposed edge and bind it to the same spine as the skin.
    At both ends of each plate the membrane dives slightly into the underlying
    flank. A raised posterior edge casts a narrow lip over the next root.
    """
    if armour:
        columns=range(1,21)
        rows=range(5)
    else:
        columns=range(9,37)
        rows=range(1,16)

    for side in (-1,1):
        for row in rows:
            for col in columns:
                seed=sin(row*35.71+col*4.9+side*.22)
                if armour:
                    def position(t,b):
                        # The chevron edge follows the longitudinal keel.
                        x=.221+(col-.32*(row%2)+scute_tip(b)+t-.995)/34
                        return x,(row+.5+b-.11*sin(7*x))/6.2+.078
                else:
                    def position(t,b):
                        x=(col-.5*(row%2)+scale_tip(b)+t-.995)/45
                        return x,(row+.5+b-.55*sin(6*x+.4))/17
                    x,h=position(.5,0)
                    if x<operculum(h)+.015 or x>.798:
                        continue

                def flap(u,v):
                    b=(v-.5)*.994
                    t=(.96 if armour else .97)*u
                    x,h=position(t,b)
                    if armour:
                        breadth=.54+.46*cos(2*pi*b)
                        height=(.0021+.0032*breadth)*sin(pi*u*.71)
                        height+=.0026*breadth*u*u+.00049*seed
                        height*=min(1,(.85-x)*9,.40+(x-.20)*13)
                        height*=.28 if row==4 else .74 if row==0 else .9
                    else:
                        breadth=1-3.85*b*b
                        height=.00246*(.95+.16*seed)*breadth*(u**1.4)
                        height*=min(1,(.85-x)*11)
                    if u==0 or v==0 or v==1:
                        height=-.00049
                    angle=.5*h if side>0 else 1-.5*h
                    uv=(x/.85,angle)
                    return surface(*uv,height),uv

                mesh.grid(3,6 if armour else 4,flap,reverse=side<0,projected=True)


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
        z=(r*(1-.16*c if armour else 1)+lift)*s
        if not armour and name not in lake.FLEX:
            side=min(v,1-v)*2
            d=x-operculum(side)-(.103 if name==ambush.LONG else .026 if name==ambush.FL else 0)
            flare=.006*exp(-((d+.015)/.021)**2)-.002*exp(-(d/.008)**2)
            z+=s*flare
        weights=lake.chain_weight(x) if name in lake.FLEX else spine(x,armour)
        y=(a+b+arch*(a-b))/2+c*lift
        if name in mouth.MOUTHS and x<mouth.MOUTHS[name][0]:
            w=mouth.jaw_weight(name,x,y)
            weights={'Head':1-w,'Jaw':w}
        return (x,y,z),None,weights
    # Pack extra rings into the snout to keep the lip root flush in close-up.
    def station(u):
        return .026*(u/.125)**2 if u<.125 else .026+.974*(u-.125)/.875
    if armour:
        body.grid(160,48,ring)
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
            body.grid(45,count,half,projected=True)
        def trunk(u,v):
            return mix(reach/.85,1,u),v
        body.grid(94,48,lambda u,v:ring(*trunk(u,v)),texcoord=trunk)
    else:
        body.grid(112,48,lambda u,v:ring(station(u),v),texcoord=lambda u,v:(station(u),v))
    if name not in CATS and name!=lake.EEL and name not in ambush.GARS:
        body_plates(body,armour,ring)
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
                              export_yup=True,export_image_format='WEBP',export_image_quality=94,
                              export_materials='EXPORT')
    return rig


trio='--trio' in sys.argv
seven='--seven' in sys.argv
nine='--nine' in sys.argv
six='--ambush' in sys.argv
if six:
    for i,(name,spec) in enumerate(ambush.AMBUSH.items()):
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
if six:
    lake.save_sources(bpy,SOURCE,[('ambush',list(ambush.AMBUSH)[:4]),('gars',ambush.GARS)])
elif nine:
    lake.save_sources(bpy,SOURCE)
else:
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/('river.blend' if seven else 'freshwater.blend' if trio else 'residents.blend')),compress=True)
