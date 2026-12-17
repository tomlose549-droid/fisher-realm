"""Blender background build. Local units in mm, rod points down -Z in three.js."""
import bpy
from math import sin, cos, pi
from mathutils import Vector
from pathlib import Path

output = Path(__file__).resolve().parents[1] / 'map-assets/summer-pond'
palette = {
    'canvas': (0x403e32,.79,0), 'welt': (0x1e211f,.68,0), 'thread': (0xad9266,.65,0),
    'leather': (0x694834,.55,0), 'skin': (0xc58760,.54,0), 'nail': (0xdaa689,.43,0),
    'cork': (0xb58451,.76,0), 'alloy': (0x444956,.25,.83), 'brass': (0xd39a4e,.29,.78),
    'silver': (0xbbc5c6,.22,.84), 'braid': (0x87865f,.63,.13), 'rubber': (0x191d21,.5,0),
}
def begin():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    parts.clear()

def tube(group,mat,path,sides=12,axis=(1,0,0),oval=1):
    verts,faces=parts.setdefault((group,mat),([],[]))
    n=max(5,round(sides*detail))
    p=[Vector(row[:3]) for row in path]
    a=Vector(axis)
    start=len(verts)
    for j,(v,row) in enumerate(zip(p,path)):
        d=(p[min(j+1,len(p)-1)]-p[max(0,j-1)]).normalized()
        if abs(a.dot(d))>.999: a=d.orthogonal()
        b=d.cross(a).normalized()
        a=b.cross(d).normalized()
        for i in range(n):
            t=2*pi*i/n
            q=(v+row[3]*(a*cos(t)+b*sin(t)*(row[4] if len(row)>4 else oval)))*.001
            verts.append((q.x,-q.z,q.y))
            if j:
                k=start+j*n+i
                l=start+j*n+(i+1)%n
                faces.append((k-n,l-n,l,k))
    end=len(verts)-n
    faces.extend([tuple(reversed(range(start,start+n))),tuple(range(end,end+n))])

def shaft(mat,profile,x=0,y=0,group='Grip'):
    tube(group,mat,[(x,y,z,r) for z,r in profile],36)

def build_hands():
    # Palm and tapered cuff follow the rod seat. Fingers curl independently around it.
    for left in (False,True):
        group='Winding' if left else 'Grip'
        def hand(mat,path,n=16,axis=(1,0,0),oval=1):
            if left:
                path=[(-x*.9-162,y*.90-78,z*.89-57,*tail) for x,y,z,*tail in path]
            tube(group,mat,path,n,axis,oval)
        hand('canvas',[(26,0,-50,9),(28,0,-42,18,1.5),(30,0,-26,23,1.52),(31,-1,8,26,1.44),(35,-3,32,26,1.28),(44,-10,54,26,1.11),(59,-20,75,28)],24)
        hand('welt',[(42,-9,51,29),(45,-11,54,32),(54,-17,69,33),(57,-19,72,31)],24)
        hand('leather',[(45,-11,55,32),(47,-12,57,33),(52,-16,65,33),(54,-17,68,32)],24)
        hand('canvas',[(55,-19,70,31),(58,-21,74,37),(66,-25,82,40),(74,-32,91,36),(82,-37,100,43),(112,-57,136,46),(190,-120,210,56)],24)
        for i in range(4):
            z=-32+21*i
            s=1-i*.055
            def finger(mat,points,n=14):
                hand(mat,[(x,y,z+dz,r*s) for x,y,dz,r in points],n,(0,0,1))
            finger('canvas',[(35,-6,0,13),(24,-18,0,13),(10,-25,0,12),(-3,-25,1,11),(-11,-22,1,10)])
            finger('welt',[(-4,-25,1,11),(-8,-24,1,11.4),(-11,-22,1,10.4)])
            finger('skin',[(-7,-23,1,9),(-15,-20,1,10),(-21,-14,1,9.6),(-24,-6,0,9),(-24,4,-1,9.3),(-21,11,-2,8),(-18,14,-2,5),(-16,15,-2,1)])
            hand('nail',[(-32,-4,z,3,.22),(-32,1,z,6,.23),(-30,6,z-1,5.8,.22),(-29,8,z-1,4,.16)],12,(0,0,1))
        hand('leather',[(34,7,32,16),(31,17,12,18),(23,21,-5,17),(10,25,-17,15),(3,26,-22,14)])
        hand('welt',[(11,25,-17,15.7),(7,26,-20,16),(2,26,-23,14)])
        hand('skin',[(6,26,-20,12),(-4,26,-26,13),(-13,23,-33,12),(-20,19,-39,10),(-23,17,-42,7),(-24,16,-43,2)])
        hand('nail',[(-10,35,-30,4,.24),(-15,32,-35,7,.25),(-21,28,-40,6,.2),(-22,26,-41,4,.2)],12,(0,0,1))
        for k in range(15):
            z=k*4-30
            hand('thread',[(39,29,z,.55),(39,29,z+2,.55)],6)

def build_reel():
    shaft('cork',[(-166,12),(-162,16),(-151,17),(-100,18),(-82,16),(-80,14),(-51,14),(38,17),(72,17),(84,19),(242,18),(253,20),(259,18)])
    shaft('alloy',[(-184,9),(-182,13),(-168,14),(-165,16),(-161,16)])
    shaft('alloy',[(-85,17),(-79,19),(-67,19),(-58,16),(-43,16)])
    for z in (-168,-160,-87,-81,-69,77,81,235):
        shaft('brass',[(z,17.6 if z<0 else 19.1),(z+1.6,17.6 if z<0 else 19.1)])
    tube('Grip','alloy',[(0,-10,-50,10),(0,-25,-47,8),(0,-47,-30,6),(0,-73,-25,10)],16,oval=1.5)
    shaft('alloy',[(-87,20),(-77,32),(-48,34),(-29,31),(-7,18),(1,5)],0,-83)
    shaft('brass',[(-137,18),(-135,29),(-132,30),(-129,26),(-95,27),(-92,32),(-86,33),(-83,30)],0,-83)
    shaft('braid',[(-130,27),(-128,28),(-97,28),(-95,27)],0,-83)
    for z in range(-128,-96,3):
        shaft('silver',[(z,28.3),(z+.45,28.3)],0,-83)
    shaft('rubber',[(-148,11),(-146,17),(-137,18)],0,-83)
    tube('Grip','silver',[(39*cos(i*pi/24),-83+38*sin(i*pi/24),-83-47*sin(i*pi/24),1.65) for i in range(25)],10)
    tube('Winding','alloy',[(-19,-83,-57,10),(-42,-83,-57,12),(-50,-83,-56,9),(-66,-82,-43,5),(-80,-82,-55,7),(-107,-80,-57,7)],18,(0,1,0))
    tube('Winding','brass',[(-42,-83,-57,12.5),(-47,-83,-57,12.5)],22,(0,1,0))
    tube('Winding','silver',[(-90,-80,-57,5),(-162,-80,-57,5)],12,(0,1,0))
    shaft('rubber',[(-104,5),(-100,13),(-65,14),(-25,14),(3,8)],-162,-78,'Winding')

parts={}
for tier,detail in [('medium',.58),('high',1)]:
    begin()
    build_hands()
    build_reel()
    for (group,name),(verts,faces) in parts.items():
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(verts,[],faces)
        mesh.update()
        for f in mesh.polygons: f.use_smooth=len(f.vertices)==4
        ob=bpy.data.objects.new(group+'_'+name,mesh)
        bpy.context.collection.objects.link(ob)
        mat=bpy.data.materials.get(name) or bpy.data.materials.new(name)
        rgb,rough,metal=palette[name]
        mat.diffuse_color=tuple(((rgb>>i&255)/255)**2.2 for i in (16,8,0))+(1,)
        shader=mat.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value=mat.diffuse_color
        shader.inputs['Roughness'].default_value=rough
        shader.inputs['Metallic'].default_value=metal
        mat.roughness=rough
        mat.metallic=metal
        mesh.materials.append(mat)
    bpy.ops.export_scene.gltf(filepath=str(output/('tackle-'+tier+'.glb')),export_format='GLB',
        export_draco_mesh_compression_enable=True,export_draco_position_quantization=14,
        export_draco_normal_quantization=10,export_draco_mesh_compression_level=6)
