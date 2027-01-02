"""Blender 5.3 • photographic reconstruction of the peacock bass.

Install opencv-python-headless for Blender's Python (also accepts .qa/photo/deps).
blender -b --factory-startup --python-exit-code 1 -P scripts/aquarium_photo.py
Measurements and occlusion boundaries below are in the original image, +Y down.
"""
import json
import struct
import sys
from math import sin, cos, pi, exp, sqrt
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.append(str(ROOT / '.qa/photo/deps'))
import cv2

ID = 'peacock-bass'
source = cv2.imdecode(np.frombuffer((ROOT/'fish-images/cutouts'/f'{ID}.png').read_bytes(),
                                    np.uint8), cv2.IMREAD_UNCHANGED)
assert source.shape == (1086, 1448, 4), 'Re-register landmarks for changed reference'
H, W = source.shape[:2]
valid = source[:, :, 3] > 120
x0, y0, width, height = cv2.boundingRect(valid.astype('uint8'))
unit = .46/(width-1)
X = np.arange(W)
Y = np.arange(H)[:, None]


def trace(mask):
    return np.argmax(mask, axis=0), H-1-np.argmax(mask[::-1], axis=0)


def line(knots, x=X):
    return np.interp(x, *zip(*knots))


def smooth(a, r):
    return cv2.GaussianBlur(a.astype(np.float32), (0, 0), r)


def saturate(x):
    return np.clip(x, 0., 1.)


def mask_for(points):
    return cv2.fillPoly(np.zeros((H, W), np.uint8), [np.array(points, np.int32)], 255)


# Alpha defines every exposed edge. At fin insertions, trace the visible
# scale sheath instead of treating the extremities of the rays as the trunk.
top, bottom = trace(valid)
back, belly = top.astype(float), bottom.astype(float)
back[398:1052] = line([(397,310),(465,308),(560,310),(658,319),(763,336),
    (846,342),(912,355),(960,377),(1002,413),(1026,441),(1052,450)])[398:1052]
belly[421:604] = line([(420,727),(455,719),(482,717),(536,726),(604,732)])[421:604]
belly[857:1049] = line([(857,717),(905,710),(945,696),(986,667),(1026,633),(1049,626)])[857:1049]
# Isolate detached lobes where a column crosses several alpha islands.
back[1052:1151] = 520-np.argmax(~valid[520:400:-1,1052:1151],axis=0)+1
back[1052:1151] = np.minimum(back[1052:1151],line([(1052,451),(1090,464),(1130,472)])[1052:1151])
belly[1049:1120] = 540+np.argmax(~valid[540:,1049:1120],axis=0)-1
belly[604:620] = 540+np.argmax(~valid[540:,604:620],axis=0)-1
back[28:58] = line([(28,524),(34,516),(52,506),(58,504)])[28:58]
back[28:1160] = smooth(back[28:1160][None,:], 2.4)[0]
belly[7:1160] = smooth(belly[7:1160][None,:], 2.2)[0]
# Independent paired pectoral, including its small scalloped trailing edge.
pectoral = [(442,579),(452,570),(479,564),(533,546),(574,536),(621,530),
    (663,531),(698,535),(719,541),(738,555),(731,564),(718,567),(708,576),
    (689,588),(674,600),(660,618),(639,641),(622,658),(597,670),(568,673),
    (546,670),(512,667),(492,657),(469,644),(458,641),(452,624),(448,602)]
pec = mask_for(pectoral)
p_top, p_bot = trace(pec>0)
jaw_line = line([(7,586),(18,570),(24,569),(45,577),(72,589),(94,596),
                 (126,620),(148,629),(166,615),(181,596)])
palate = line([(28,525),(44,539),(72,565),(106,599),(130,615),(148,623),(166,615),(181,596)])


def textures():
    # Extend real colour over transparent edge pixels before filtering.
    raw = source[:,:,:3].copy()
    pad = cv2.dilate(valid.astype('uint8'), np.ones((19,19),np.uint8)).astype(bool)
    raw[~pad] = (48,127,153)
    raw = cv2.inpaint(raw, (pad & ~valid).astype('uint8'), 4, cv2.INPAINT_TELEA)
    # Separate fixed white reflections from chromatic markings using local
    # luminance and saturation. Retain measured scale relief before relighting.
    lum = cv2.cvtColor(raw,cv2.COLOR_BGR2GRAY).astype(np.float32)/255
    specular = saturate((lum-smooth(lum,6)-.055)*3.2)*saturate((raw.min(2).astype(float)-55)/116)
    light = smooth(lum,23)
    broad = smooth(lum,55)
    gain = np.clip(((broad+.15)/(light+.15))**.46,.82,1.21)
    # Remove the fixed white strip above the eye, including broad glints
    # that survive a high pass. Reconstruct chroma from nearby scale cells.
    reflection = saturate((raw.min(2).astype(float)-75)/125)*saturate((lum-.38)/.36)
    shade = (1-.4*reflection)*gain
    photo = saturate((raw/255.-.26*specular[:,:,None])*shade[:,:,None])
    donor_color = smooth(photo*(1-reflection[:,:,None]),9)/np.maximum(.01,1-smooth(reflection,9))[:,:,None]
    photo += .62*reflection[:,:,None]*(donor_color-photo)
    # Align donor scales with the stripes. Pull the first bar down from its
    # visible shoulder, blend into adjacent lower-flank yellow scales.
    clone = photo.copy()
    y,x = np.where(cv2.dilate(pec,np.ones((9,9),np.uint8))>0)
    sx = x+np.rint(1.5*np.sin((y-530)/18)).astype(int)
    sy = 520-np.rint((y-530)*.85).astype(int)
    donor = photo[sy,sx]
    under = photo[518-(y-527)%112,586+(x-458)%108]
    bar = saturate((31-abs(x-528)-(y-535)*.14)/10)*saturate((638-y)/28)
    tint = np.array([.55,1.06,1.23])
    clone[y,x] = donor*bar[:,None]+saturate(under*tint)*(1-bar[:,None])
    edge = smooth(cv2.dilate(pec,np.ones((5,5),np.uint8)),1.15)/255
    body = photo+(clone-photo)*edge[:,:,None]
    # The iris occupies a separate recessed shell, remove its print beneath.
    socket = ((X-212)/33)**2+((Y-478)/30)**2
    body[socket<1] = np.array([.047,.088,.154])
    # Unused corner of the atlas holds a strip of the original mouth lining.
    body[215:251,110:230] = cv2.resize(photo[580:586,57:87],(120,36))*.39
    # Feather illumination and microdetail in the narrow wrap band so the
    # mirroring cannot create a specular seam when viewed along the back.
    t = saturate((Y-back)/np.maximum(1,belly-back))
    wrap=saturate((.058-np.minimum(t,1-t))/.058)*(X>=145)
    body += (smooth(body,3)-body)*wrap[:,:,None]
    # Decrease captured illumination along the ridge and restore chroma.
    body = saturate(body*(1.04-.085*(1-t)**3+.145*t**3)[:,:,None])
    body[:,:,1] *= 1-.072*saturate((Y-420)/270)
    body[:,:,2] *= 1+.09*saturate((Y-500)/180)
    L = body @ [.114,.587,.299]
    relief = (L-smooth(L,1.9))+.46*(L-smooth(L,5))
    dy,dx = np.gradient(smooth(relief,.84))
    normal = np.stack([np.ones_like(L),dy*2.3,-dx*2.3],2)
    normal[:,:,1:] *= (1-wrap[:,:,None])
    normal /= np.linalg.norm(normal,axis=2,keepdims=True)
    cavity = np.clip(1+np.minimum(0,relief)*1.22,.62,1)
    rough = np.clip(.45-.13*L+.036*(X<444)-.43*relief,.205,.59)
    orm = np.stack([.03+.078*L,rough,cavity],2)
    # Ray cores have a distinct opacity from the surrounding membrane.
    ridge = np.abs(lum-smooth(lum,3))
    web = np.clip(.80+ridge*1.55+.16*lum,.66,1)
    fin_color = photo.copy()
    fin_color[:,:,1] *= 1-.105*saturate((Y-465)/205)
    fins = np.dstack([fin_color,web])
    active = ((Y<=back+12)|(Y>=belly-12)|(X>1120)|(pec>0)) & pad
    fins[~cv2.dilate(active.astype('uint8'),np.ones((13,13),np.uint8)).astype(bool)] = 0
    # Project iris from the real rim, suppress the photographed catchlight.
    iris = cv2.resize(photo[453:503,186:238],(160,160),interpolation=cv2.INTER_CUBIC)
    r = np.hypot(*np.ogrid[-80:80,-80:80])
    iris[r<42] = .003
    iris = saturate(iris*1.33)
    maps = {}
    for name,img,q in [('skin',body,95),('detail',normal*.5+.5,90),('orm',orm,85),
                       ('fins',fins,93),('iris',iris,97)]:
        if name!='iris':
            img = img[184:920]
        maps[name] = cv2.imencode('.webp',np.uint8(saturate(img)*255+.5),
                                  [cv2.IMWRITE_WEBP_QUALITY,q])[1].tobytes()
    return maps


# Transverse stations: fraction from spine to abdomen vs half breadth.
# The cheek, epaxial muscle and pinched peduncle have different sections.
sections = [
    (28,  30, [0,.45,.78,.96,1,.98,.88,.64,0]),
    (100, 67, [0,.37,.65,.87,.98,1,.94,.71,0]),
    (222,100, [0,.35,.66,.88,.98,1,.93,.66,0]),
    (430,117, [0,.33,.62,.9,1,.99,.91,.66,0]),
    (604,111, [0,.31,.61,.87,.99,1,.93,.69,0]),
    (850, 82, [0,.29,.57,.85,1,.97,.82,.55,0]),
    (1050,39, [0,.24,.48,.78,1,.88,.65,.37,0]),
    (1156,22, [0,.21,.39,.68,1,.77,.52,.29,0]),
    (1240, 5, [0,.18,.35,.67,1,.74,.47,.25,0])]
levels = [0,.042,.142,.30,.48,.64,.82,.946,1]
half = np.array([np.interp(X,[s[0] for s in sections],[s[1]*s[2][i] for s in sections])
                 for i in range(len(levels))]).T

gill = line([(405,374),(433,399),(461,416),(509,449),(551,439),
             (601,429),(636,416),(665,388),(687,348),(698,263)])
pre = line([(427,276),(445,313),(478,327),(544,342),(601,335),
            (646,320),(660,277),(664,210)])
maxilla = line([(500,55),(525,82),(555,109),(586,132),(612,151),(624,147)])
def bump(v):
    return exp(-v*v)


def depth(x,y):
    i = round(x)
    f = (y-back[i])/max(1,belly[i]-back[i])
    # Round the last few millimetres at the midline. Both flanks have
    # horizontal tangents here, including in the forehead close-up.
    if f<=0 or f>=1:
        return 0.
    z = np.interp(f,levels,half[i])
    if f<levels[1]:
        z=half[i,1]*sqrt(f/levels[1])
    if f>levels[-2]:
        z=half[i,-2]*sqrt((1-f)/(1-levels[-2]))
    if x<490:
        # Recessed orbit, supraorbital ridge, nasal fossa, cheek and maxilla.
        d = sqrt(((x-212)/34)**2+((y-478)/31)**2)
        z += 6*bump((d-1.11)/.31)-10*bump(d/.82)
        z += 5*bump((x-213)/48)*bump((y-444)/12)-4*bump((x-141)/19)*bump((y-472)/10)
        z += 7*bump((x-259)/74)*bump((y-543)/59)
        z += 5*bump((x-maxilla[round(y)])/13)*bump((y-561)/55)
        for edge in [gill,pre]:
            z -= 4*bump((x-edge[round(y)]-3)/5)*bump((y-554)/104)
    return max(0,z)


def point(x,y,z):
    return ((x-718)*unit,-z*unit,(543-y)*unit)


bpy.ops.wm.read_factory_settings(use_empty=True)
bones=bpy.data.armatures.new('Peacock bass anatomy')
rig=bpy.data.objects.new(ID+' swim',bones)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
def joint(name,x,y,z=0,parent='Head'):
    b=bones.edit_bones.new(name)
    b.head=point(x,y,z)
    b.tail=point(x,y,z-35)
    if parent:
        b.parent=bones.edit_bones[parent]


spine=['Head','Back','Loin','Peduncle','Wrist','Caudal','FanTip']
centers=[310,550,763,953,1070,1160,1292]
for i,b in enumerate(spine):
    joint(b,centers[i],535,0,spine[i-1] if i else None)
joint('Jaw',171,609)
joint('Dorsal',434,316,0,'Back')
sides=[(1,'L'),(-1,'R')]
for sign,lr in sides:
    joint('Gill'+lr,277,522,sign*92)
    joint('Pectoral'+lr,451,600,sign*111)
    joint('Pectoral'+lr+'Tip',596,593,sign*149,'Pectoral'+lr)
    joint('Ventral'+lr,446,714,sign*23)
bpy.ops.object.mode_set(mode='OBJECT')


def travel(x):
    a=np.interp(x,[428,653,851,1010,1123,1232,1412],range(7))
    i=min(5,int(a))
    return {spine[i]:1-(a-i),spine[i+1]:a-i}


def mix(weights,bone,amount):
    return {**{b:v*(1-amount) for b,v in weights.items()},bone:amount}


class Surface:
    def __init__(self,kind):
        self.name=ID+' '+kind
        self.verts,self.faces,self.uv,self.weights=[],[],[],[]

    def vertex(self,x,y,z,w=None,uv=None):
        self.verts.append(point(x,y,z))
        self.uv.append(uv if uv else (x/W,1-(y-184)/736))
        self.weights.append(w or travel(x))

    def grid(self,columns,rows,vertex,flip=False):
        start=len(self.verts)
        for i,u in enumerate(columns):
            for j,v in enumerate(rows):
                vertex(u,v)
                if i and j:
                    k=start+i*len(rows)+j
                    f=(k-len(rows)-1,k-1,k,k-len(rows))
                    self.faces.append(f[::-1] if flip else f)

    def build(self):
        m=bpy.data.meshes.new(self.name)
        m.from_pydata(self.verts,[],self.faces)
        uv=m.uv_layers.new()
        for p in m.polygons:
            p.use_smooth=True
            for n in p.loop_indices:
                uv.data[n].uv=self.uv[m.loops[n].vertex_index]
        obj=bpy.data.objects.new(self.name,m)
        bpy.context.collection.objects.link(obj)
        obj.parent=rig
        obj.modifiers.new('Swim','ARMATURE').object=rig
        groups={n:obj.vertex_groups.new(name=n) for n in bones.bones.keys()}
        for i,ws in enumerate(self.weights):
            for n,a in ws.items():
                if a>0:
                    groups[n].add([i],float(a),'REPLACE')
        # Weld matching endpoints so normals round over the sagittal seam.
        import bmesh
        bm=bmesh.new()
        bm.from_mesh(m)
        bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-7)
        bm.to_mesh(m)
        bm.free()
        m.update()
        m.materials.append(bpy.data.materials.new(self.name))
        obj.select_set(True)


skin,eyes,glass,fins=[Surface(k) for k in ('Skin','Eye','Cornea','Fins')]
def wrapped(y,t):
    d=min(t,1-t)
    return y+(1-2*t)*(2+10*sqrt(d/.04)*exp(-d*18))


def trunk(x,t):
    # One continuous loop over both flanks. Redistribute the last few
    # projection texels over the crown instead of extending a single row.
    y=back[x]+(belly[x]-back[x])*t
    z=depth(x,y)
    if x>1150:
        z*=max(0,(1236-x)/86)
    v=wrapped(y,t)
    skin.vertex(x,y,side*z,uv=(x/W,1-(v-184)/736))


def lip(x,u,lower):
    # Rounded outer lip turning back into a recessed oral cavity. The
    # anterior ends close independently, the commissure blends into cheek.
    a,b=(jaw_line[x],belly[x]) if lower else (back[x],palate[x])
    t=u if lower else 1-u
    y=a+(b-a)*t
    close=np.clip((x-99)/82,0,1)
    close=close*close*(3-2*close)
    radius=line([(7,0),(17,27),(47,47),(94,65),(150,85),(181,89)],x)
    if not lower:
        radius*=min(1,sqrt(max(0,x-28)/15))
    z=radius*line([(0,0),(.05,.71),(.13,.94),(.29,1),(.55,.93),(.82,.67),(.96,.36),(1,0)],u)
    z=z*(1-close)+close*depth(x,y)
    weight=float(np.clip((181-x)/53,0,1)) if lower else 0
    w=mix({'Head':1},'Jaw',weight)
    body_t=(y-back[x])/max(1,belly[x]-back[x])
    join=np.clip((x-133)/48,0,1)
    v=y+(1-join)*(1-2*t)*min(3,(b-a)*.15)+join*(wrapped(y,float(saturate(body_t)))-y)
    skin.vertex(x,y,side*z,w,(x/W,1-(v-184)/736))


for side,lr in sides:
    xs=sorted(set(range(181,476,5))|set(range(476,1150,10))|set(range(1150,1237,4)))
    mid=(jaw_line[181]-back[181])/(belly[181]-back[181])
    lip_rows=[0,.012,.035,.06,.10,.15,.22,.31,.42,.55,.68,.8,.89,.95,.985,.997,1]
    rings=[mid*(1-u) for u in reversed(lip_rows)]+[mid+(1-mid)*u for u in lip_rows[1:]]
    skin.grid(xs,rings,trunk,side>0)
    for low in [False,True]:
        start=7 if low else 28
        skin.grid([start]+list(range(start+1,181,3))+[181],lip_rows,
                  lambda x,u:lip(x,u,low),low==(side>0))
    # Flexible web closes the rear of the mouth as the jaw opens.
    def throat(x,t):
        y=palate[x]*(1-t)+jaw_line[x]*t
        z=depth(x,y)*((x-101)/80)**.48
        w=mix({'Head':1},'Jaw',t*min(1,(181-x)/53))
        skin.vertex(x,y,side*z,w,((110+x-101)/W,1-(39+21*t)/736))
    skin.grid(range(101,182,4),[0,.25,.5,.75,1],throat,side>0)
    def lining(x,t):
        # V-shaped inner buccal wall. Both rims tuck into the jaw tissue.
        z=side*(x-85)*.86
        a=palate[x]-3
        b=jaw_line[x]+4
        w=mix({'Head':1},'Jaw',t*min(1,(181-x)/53))
        skin.vertex(x+8*sin(t*pi),a+(b-a)*t,z,w,((112+x-33)/W,1-(34+29*t)/736))
    skin.grid(range(85,138,4),[0,.12,.38,.68,.9,1],lining,side>0)
    for edge,start,end,span,relief in [(pre,432,660,41,6),(gill,419,690,61,10)]:
        def flap(y,u):
            x=edge[y]-span*(1-u)
            fade=sin(pi*(y-start)/(end-start))**.54
            raised=line([(0,-2),(.28,1),(.7,relief),(.92,relief*.88),(1,-3)],u)
            z=depth(x,y)+fade*(raised+2)-2
            w=mix({'Head':1},'Gill'+lr,.86*u*fade)
            skin.vertex(x,y,side*z,w)
        skin.grid(range(start,end+1,5),[0,.18,.4,.6,.8,.92,.975,1],flap,side<0)
    # The iris is recessed inside a separate transparent corneal cap.
    radius=(width-1)*.019
    socket=depth(212,478)+23
    def orbit(theta,f):
        # Bridge the cornea to the sloped cheek without burying the pupil.
        x=212+radius*f*cos(theta)
        y=478+radius*.95*f*sin(theta)
        a=np.clip((f-1)/.54,0,1)
        z=(socket-.35+.22*(x-212)+.4*(y-478))*(1-a)+(depth(x,y)-4)*a+3.6*sin(pi*a)
        skin.vertex(x,y,side*z,{'Head':1})
    skin.grid(np.linspace(0,2*pi,41),[.985,1,1.08,1.19,1.34,1.54,1.62],orbit,side<0)
    for surface in [eyes,glass]:
        def eye(theta,f):
            cx=radius*f*cos(theta)
            cy=radius*.95*f*sin(theta)
            z=socket+.22*cx+.4*cy+(10*(1-f*f)**.71 if surface==glass else -3*(1-f*f))
            surface.vertex(212+cx,478+cy,side*z,{'Head':1},(.5+cx/(2*radius),.5-cy/(2*radius)))
        surface.grid(np.linspace(0,2*pi,41),np.linspace(0,1,9),eye,side<0)


# Sample each lobe up to its first alpha gap, preserving the notch behind
# the soft dorsal, the anal fin and both leading edges of the tail.
def fan(kind,x,t):
    dorsal=kind=='dorsal'
    paired=kind in ('pectoral','ventral')
    if dorsal:
        a=top[x]
        b=back[x]+7 if x<1052 else a+np.argmax(~valid[a:,x])-1
        b=min(b,447) if x>1051 else b
    elif kind=='tail':
        a,b=top[x],bottom[x]
    elif kind=='pectoral':
        a,b=p_top[x],p_bot[x]
    else:
        b=bottom[x]
        a=b-(np.argmax(~valid[b::-1,x])-1) if x>=(565 if paired else 1036) else belly[x]-7
    y=a+t*(b-a)
    w=travel(x)
    if dorsal:
        free=1-t
        w=mix(w,'Dorsal',max(0,min(1,(back[x]-y+2)/36))*np.clip((790-x)/165,0,1))
        z=5*sin(pi*t)+3*sin((x+y*.78)*.036)*free
        thickness=2+9*t**6
    elif kind=='pectoral':
        u=(x-442)/296
        z=side*(102+96*u+19*sin(pi*u)+11*sin(pi*t))
        w=mix({'Pectoral'+lr:1},'Pectoral'+lr+'Tip',np.clip((u-.38)*2.55,0,1))
        thickness=2+12*(1-u)**5
    elif kind=='ventral':
        u=(x-426)/182
        z=side*(21+37*u+6*sin(t*pi))
        w={'Ventral'+lr:1}
        thickness=2+9*(1-u)**6
    elif kind=='tail':
        u=(x-1150)/279
        z=5*sin(t*pi)*sin(pi*u)
        thickness=1.8+14*(1-u)**4
    else:
        z=4*sin(t*pi)
        thickness=2+7*(1-t)**5
    # Photo ridges displace the web, with a fleshy, rounded attachment.
    ray=max(0,ray_map[round(y),x])
    z+=face*(thickness*(.48+.52*sin(pi*t)**.4)+ray*4)
    fins.vertex(x,y,z,w)


ray_lum=cv2.cvtColor(source[:,:,:3],cv2.COLOR_BGR2GRAY).astype(np.float32)/255
ray_map=ray_lum-smooth(ray_lum,3)
for kind,cols,n in [
    ('dorsal',sorted(set(range(399,1149,6))|{x for x in range(405,863)
      if (top[x]-top[x-1])*(top[x+1]-top[x])<=0 and abs(top[x]-top[x-1])>2}),14),
    ('tail',list(range(1150,1418,7))+[1419,1424,1427,1429],24),
    ('anal',range(862,1116,5),12),('ventral',range(426,609,5),10),
    ('pectoral',range(442,739,5),17)]:
    for side,lr in (sides if kind in ('ventral','pectoral') else sides[:1]):
        face=1
        fins.grid(cols,np.linspace(0,1,n),lambda x,t:fan(kind,x,t),True)


# Reinforce the serrated hard rays with tapered, round sections. Pick the
# tip on the traced contour near each registered ray, not at the guide.
def strut(start,end,radius,bone=None):
    def spoke(t,a):
        x,y,z=[p*(1-t)+q*t for p,q in zip(start,end)]
        r=radius*(1-t)**.69+.42
        w=bone(t) if bone else travel(x)
        fins.vertex(x+r*cos(a),y,z+r*sin(a),w)
    fins.grid(np.linspace(0,1,8),np.linspace(0,2*pi,7),spoke)


for base,guide in [(409,439),(429,481),(456,534),(482,590),(509,639),
                   (538,682),(578,720),(617,753),(650,779),(688,805),(730,830),(769,855)]:
    tip=guide-5+np.argmin(top[guide-5:guide+6])
    def spine_weight(t):
        x=base+(tip-base)*t
        return mix(travel(x),'Dorsal',min(1,t*3)*np.clip((790-x)/165,0,1))
    strut((base,back[base]+5,0),(tip,top[tip]+1,0),5,spine_weight)

for side,lr in sides:
    # Short muscular fan root, sunk into the flank along the anterior rim.
    strut((452,573,side*107),(464,638,side*115),13,lambda t:{'Pectoral'+lr:1})
    strut((445,716,side*20),(474,784,side*37),8,lambda t:{'Ventral'+lr:1})
    for y in [491,539,588]:
        strut((1153,y,side*14),(1226,y+(y-539)*.41,side*8),6)


def assemble(path,maps):
    # Keep the Blender skin and inverse bind matrices. Pack the aligned
    # material channels once, in glTF's core AO/Roughness/Metallic order.
    data=path.read_bytes()
    end=20+struct.unpack_from('<I',data,12)[0]
    doc=json.loads(data[20:end])
    views=doc['bufferViews']
    blob=data[end+8:]
    chunks=[blob[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']] for v in views]
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            for key,bits in [('TEXCOORD_0',16),('WEIGHTS_0',8)]:
                a=doc['accessors'][p['attributes'][key]]
                if a['componentType']!=5126:
                    continue
                i=a['bufferView']
                assert not a.get('byteOffset') and 'byteStride' not in views[i]
                f=np.frombuffer(chunks[i],'<f4').reshape(a['count'],-1)
                assert f.min()>=0 and f.max()<=1.00001
                q=np.rint(f*((1<<bits)-1)).astype(int)
                if bits==8:
                    q[np.arange(len(q)),q.argmax(1)]+=255-q.sum(1)
                chunks[i]=q.astype('<u2' if bits==16 else 'u1').tobytes()
                a.update(componentType=5123 if bits==16 else 5121,normalized=True)
    doc['images'],doc['textures']=[],[]
    for name,chunk in maps.items():
        doc['images'].append(dict(bufferView=len(chunks),name=name,mimeType='image/webp'))
        doc['textures'].append(dict(extensions=dict(EXT_texture_webp=dict(source=len(doc['textures'])))))
        chunks.append(chunk)
        views.append(dict(buffer=0))
    for key in ['extensionsRequired','extensionsUsed']:
        doc.setdefault(key,[]).append('EXT_texture_webp')
    def tex(name):
        return dict(index=list(maps).index(name))
    for mat in doc['materials']:
        part=mat['name'].split()[-1]
        p=mat['pbrMetallicRoughness']=dict(metallicFactor=0)
        mat['doubleSided']=part=='Fins'
        mat['extras']=dict(photoProjection=True)
        if part=='Skin':
            p.update(baseColorTexture=tex('skin'),metallicRoughnessTexture=tex('orm'),
                     metallicFactor=1,roughnessFactor=1)
            mat.update(normalTexture=dict(**tex('detail'),scale=.76),
                       occlusionTexture=dict(**tex('orm'),strength=.84))
        if part=='Fins':
            p.update(baseColorTexture=tex('fins'),roughnessFactor=.56)
            mat['alphaMode']='BLEND'
        if part=='Eye':
            p.update(baseColorTexture=tex('iris'),roughnessFactor=.195)
        if part=='Cornea':
            p.update(baseColorFactor=[.92,.965,1,.115],roughnessFactor=.062)
            mat['alphaMode']='BLEND'
    payload=bytearray()
    for v,chunk in zip(views,chunks):
        v.update(byteOffset=len(payload),byteLength=len(chunk))
        payload.extend(chunk)
        payload.extend(bytes(-len(payload)%4))
    doc['buffers'][0]['byteLength']=len(payload)
    meta=json.dumps(doc,separators=(',',':')).encode()
    meta+=b' '*(-len(meta)%4)
    header=struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(payload),len(meta),b'JSON')
    return header+meta+struct.pack('<I4s',len(payload),b'BIN\0')+payload


for mesh in (skin,eyes,glass,fins):
    mesh.build()
with TemporaryDirectory() as tmp:
    file=Path(tmp)/f'{ID}.glb'
    bpy.ops.export_scene.gltf(filepath=str(file),use_selection=True,export_format='GLB',
                              export_animations=False,export_skins=True,export_yup=True)
    packed=assemble(file,textures())
    assert len(packed)<=2_000_000, 'Inspect texture and topology budget'
    print('Photo GLB',len(packed))
    (ROOT/'aquarium-models'/file.name).write_bytes(packed)
